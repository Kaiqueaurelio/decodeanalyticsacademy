import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/integrations/supabase/client";
import { ensureFreshAccessToken } from "@/lib/auth-session";

const FUNCTIONS_BASE = `${SUPABASE_URL}/functions/v1`;

export interface StreamAction {
  name?: string;
  result?: { navigate?: string; ok?: boolean };
}

export interface StreamHandlers {
  /** Chamado a cada pedaço de texto gerado. */
  onDelta?: (text: string) => void;
  /** Chamado quando uma ferramenta interna é acionada. */
  onTool?: (name: string) => void;
  /** Chamado no fim, com as ações executadas. */
  onDone?: (actions: StreamAction[]) => void;
  /** Chamado quando uma ação administrativa exige confirmação explícita. */
  onConfirmationRequired?: (payload: { tool: string; args: Record<string, unknown>; confirmation_token: string }) => void;
}

export interface StreamResult {
  error: string | null;
}

/**
 * Consome uma edge function que responde em SSE (`text/event-stream`),
 * entregando o texto token a token. Se o servidor responder JSON comum
 * (fallback), o campo `reply` é entregue de uma vez.
 */
export interface StreamTimeouts {
  /** Sem nenhum trecho de texto neste prazo, aborta com erro honesto. */
  firstDeltaMs?: number;
  /** Sem trecho novo neste prazo durante a resposta, aborta. */
  idleMs?: number;
}

export async function streamFunction(
  name: string,
  body: unknown,
  handlers: StreamHandlers = {},
  signal?: AbortSignal,
  timeouts: StreamTimeouts = {},
): Promise<StreamResult> {
  // Timeout no cliente: sem ele, uma função lenta deixava a Ella em
  // "Pensando…" por 30-60s sem saída nem explicação.
  const ctrl = new AbortController();
  let timedOut = false;
  let lastDeltaAt = Date.now();
  let sawDelta = false;
  const onExternalAbort = () => ctrl.abort();
  signal?.addEventListener("abort", onExternalAbort);
  const firstDeltaMs = timeouts.firstDeltaMs ?? 60_000;
  const idleMs = timeouts.idleMs ?? 45_000;
  const startedAt = Date.now();
  const watchdog = setInterval(() => {
    const limit = sawDelta ? idleMs : firstDeltaMs;
    // Teto total: heartbeat prova vida, mas não segura para sempre.
    if (Date.now() - startedAt > 150_000 || Date.now() - lastDeltaAt > limit) {
      timedOut = true;
      ctrl.abort();
    }
  }, 1000);
  try {
    const doFetch = async (forceRefresh: boolean) => {
      const accessToken = await ensureFreshAccessToken(forceRefresh);
      return fetch(`${FUNCTIONS_BASE}/${name}`, {
        method: "POST",
        signal: ctrl.signal,
        headers: {
          "Content-Type": "application/json",
          apikey: SUPABASE_PUBLISHABLE_KEY,
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify(body),
      });
    };

    let res = await doFetch(false);
    if (res.status === 401) {
      await res.text().catch(() => "");
      res = await doFetch(true);
    }

    const contentType = res.headers.get("content-type") ?? "";

    if (!res.ok || !contentType.includes("text/event-stream")) {
      const text = await res.text();
      let parsed: { error?: string; reply?: unknown; actions?: StreamAction[]; confirmation_required?: { tool: string; args: Record<string, unknown>; confirmation_token: string } } | null = null;
      try { parsed = text ? JSON.parse(text) : null; } catch { /* texto puro */ }

      if (!res.ok) {
        return { error: parsed?.error || text.slice(0, 200) || `HTTP ${res.status}` };
      }
      // Resposta JSON (modo não-streaming)
      if (parsed?.confirmation_required) handlers.onConfirmationRequired?.(parsed.confirmation_required);
      if (parsed?.reply) { sawDelta = true; lastDeltaAt = Date.now(); handlers.onDelta?.(String(parsed.reply)); }
      handlers.onDone?.(parsed?.actions ?? []);
      return { error: null };
    }

    if (!res.body) return { error: "Resposta vazia do servidor." };

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let doneCalled = false;
    let errorMsg: string | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let nl: number;
      while ((nl = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;

        let evt: { type?: string; text?: string; name?: string; actions?: StreamAction[]; error?: unknown; confirmation_required?: { tool: string; args: Record<string, unknown>; confirmation_token: string }; payload?: { tool: string; args: Record<string, unknown>; confirmation_token: string } };
        try { evt = JSON.parse(payload); } catch { continue; }

        // Qualquer evento do servidor (heartbeat, ferramenta) prova que
        // ele está trabalhando: renova o prazo em vez de desistir cedo.
        if (evt.type === "heartbeat" || evt.type === "tool") lastDeltaAt = Date.now();
        if (evt.type === "delta" && typeof evt.text === "string") {
          sawDelta = true;
          lastDeltaAt = Date.now();
          handlers.onDelta?.(evt.text);
        }
        else if (evt.type === "tool" && evt.name) handlers.onTool?.(String(evt.name));
        else if (evt.type === "confirmation_required") handlers.onConfirmationRequired?.(evt.confirmation_required ?? evt.payload);
        else if (evt.type === "done") { doneCalled = true; handlers.onDone?.(evt.actions ?? []); }
        else if (evt.type === "error") errorMsg = String(evt.error ?? "Erro no assistente.");
      }
    }

    if (!doneCalled && !errorMsg) handlers.onDone?.([]);
    return { error: errorMsg };
  } catch (e) {
    if (timedOut) {
      return {
        error: sawDelta
          ? "A resposta demorou demais e foi interrompida. Tente perguntar de novo."
          : "A Ella demorou demais para responder agora. Tente de novo em alguns instantes.",
      };
    }
    if (e instanceof Error && e.name === "AbortError") return { error: null };
    return { error: e instanceof Error ? e.message : "Erro de rede" };
  } finally {
    clearInterval(watchdog);
    signal?.removeEventListener("abort", onExternalAbort);
  }
}
