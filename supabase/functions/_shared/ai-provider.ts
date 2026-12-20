/**
 * Decode Analytics Academy - Provedor de IA compartilhado
 *
 * Provedor único: NVIDIA (chave própria NVIDIA_API_KEY), dois modelos.
 * As reservas Google/Lovable foram removidas em 15/12/2026 (chaves antigas
 * não devem continuar vivas no servidor).
 *
 * Modelos NVIDIA testados em produção: z-ai/glm-5.3-flash (principal) e
 * nvidia/nemotron-3.5-lightning-30b-a3b (fallback). Sempre max_tokens >= 2048:
 * com valores baixos o modelo pode gastar tudo "pensando" e devolver vazio.
 */

export type AiContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export interface AiMessage {
  role: "system" | "user" | "assistant";
  content: string | AiContentPart[];
}

export interface AiTool {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters: Record<string, unknown>;
  };
}

export interface AiChatOptions {
  temperature?: number;
  /** Nunca abaixo de 2048 (ver cabeçalho). Padrão 4096. */
  maxTokens?: number;
  /** Timeout por tentativa de modelo. Padrão 30s (stream: 25s até headers). */
  timeoutMs?: number;
}

export type AiProviderName = "nvidia";

export interface AiTextResult {
  text: string;
  provider: AiProviderName;
}

export interface AiToolResult {
  /** Argumentos já parseados da tool call (ou do JSON em texto, como reserva). */
  args: Record<string, unknown>;
  provider: AiProviderName;
}

const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const NVIDIA_MODELS = ["nvidia/nemotron-3.5-lightning-30b-a3b", "z-ai/glm-5.3-flash"];

function nvidiaKey(): string | undefined {
  return Deno.env.get("NVIDIA_API_KEY") || undefined;
}

/** true se a chave NVIDIA está configurada no servidor. */
export function hasAiProvider(): boolean {
  return !!nvidiaKey();
}

function maxTokensOf(opts?: AiChatOptions): number {
  return Math.max(2048, opts?.maxTokens ?? 4096);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalCtrl?: AbortController,
): Promise<Response> {
  const ctrl = externalCtrl ?? new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    // Limpa nos headers: corpo em streaming não é cortado pelo timer.
    clearTimeout(timer);
  }
}

/**
 * Hedge entre os dois modelos NVIDIA: se o principal não respondeu em 7s,
 * o segundo parte em paralelo e vence quem entregar resultado utilizável
 * primeiro (o perdedor é abortado). Antes era serial com timeout de
 * 30–60s por modelo — um modelo lento custava 35–60s+ antes do fallback.
 */
const HEDGE_MS = 2_500;

async function hedgedModels<T>(
  attempt: (model: string, ctrl: AbortController) => Promise<T | null>,
): Promise<T | null> {
  type Entry = { ctrl: AbortController; promise: Promise<T | null> };
  const entries: Entry[] = [];
  const pending = new Map<Promise<T | null>, Entry>();
  let nextIdx = 0;
  const launch = () => {
    if (nextIdx >= NVIDIA_MODELS.length) return false;
    const ctrl = new AbortController();
    const promise = attempt(NVIDIA_MODELS[nextIdx++], ctrl).catch(() => null);
    const entry = { ctrl, promise };
    entries.push(entry);
    pending.set(promise, entry);
    return true;
  };
  launch();
  while (pending.size > 0) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const hedge = new Promise<"hedge">((resolve) => { timer = setTimeout(() => resolve("hedge"), HEDGE_MS); });
    const settled = Promise.race(
      [...pending.keys()].map((promise) => promise.then((value) => ({ promise, value }))),
    );
    const outcome = await Promise.race([settled, hedge]);
    clearTimeout(timer);
    if (outcome === "hedge") {
      if (launch()) continue;
      const { promise, value } = await settled;
      pending.delete(promise);
      if (value !== null) return value;
      continue;
    }
    pending.delete(outcome.promise);
    if (outcome.value !== null) {
      for (const entry of entries) if (entry.promise !== outcome.promise) entry.ctrl.abort();
      return outcome.value;
    }
    if (pending.size === 0) launch();
  }
  return null;
}

interface OpenAiChoice {
  message?: {
    content?: string | null;
    tool_calls?: Array<{ function?: { name?: string; arguments?: string } }>;
  };
}

/** Chamada OpenAI-compatible (NVIDIA). Retorna a choice ou null. */
async function callOpenAiCompatible(
  url: string,
  key: string,
  model: string,
  messages: AiMessage[],
  opts: AiChatOptions | undefined,
  tool?: AiTool,
  ctrl?: AbortController,
): Promise<OpenAiChoice | null> {
  const body: Record<string, unknown> = {
    model,
    messages,
    max_tokens: maxTokensOf(opts),
  };
  if (opts?.temperature !== undefined) body.temperature = opts.temperature;
  if (tool) {
    body.tools = [tool];
    body.tool_choice = { type: "function", function: { name: tool.function.name } };
  }
  const resp = await fetchWithTimeout(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }, opts?.timeoutMs ?? 30000, ctrl);
  if (!resp.ok) {
    console.error(`ai-provider ${url} ${model} status ${resp.status}:`, (await resp.text()).slice(0, 300));
    return null;
  }
  const data = await resp.json().catch(() => null);
  return data?.choices?.[0] ?? null;
}

/** Extrai JSON de um texto (reserva quando o modelo responde texto em vez de tool call). */
export function parseJsonFromText(text: string): Record<string, unknown> | null {
  if (!text) return null;
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  try {
    const parsed = JSON.parse(cleaned);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(cleaned.slice(start, end + 1));
        return parsed && typeof parsed === "object" ? parsed : null;
      } catch { /* segue */ }
    }
    return null;
  }
}

/**
 * Chat de texto simples. Tenta os 2 modelos NVIDIA.
 * Retorna null se nenhum provedor responder com texto.
 */
export async function aiChatText(
  messages: AiMessage[],
  opts?: AiChatOptions,
): Promise<AiTextResult | null> {
  const nv = nvidiaKey();
  if (!nv) return null;
  const text = await hedgedModels(async (model, ctrl) => {
    try {
      const choice = await callOpenAiCompatible(NVIDIA_URL, nv, model, messages, opts, undefined, ctrl);
      return choice?.message?.content?.trim() || null;
    } catch (e) {
      console.error(`ai-provider nvidia ${model} erro:`, e);
      return null;
    }
  });
  return text ? { text, provider: "nvidia" } : null;
}

/**
 * Chat com tool call forçada (retorno estruturado). Tenta os 2 modelos
 * NVIDIA. Se o modelo responder JSON em texto em vez de tool
 * call, o JSON é aproveitado. Retorna null se nada utilizável vier.
 */
export async function aiChatTool(
  messages: AiMessage[],
  tool: AiTool,
  opts?: AiChatOptions,
): Promise<AiToolResult | null> {
  const fromChoice = (choice: OpenAiChoice | null): Record<string, unknown> | null => {
    const argStr = choice?.message?.tool_calls?.[0]?.function?.arguments;
    if (argStr) {
      try {
        const parsed = JSON.parse(argStr);
        if (parsed && typeof parsed === "object") return parsed;
      } catch { /* tenta texto abaixo */ }
    }
    return parseJsonFromText(choice?.message?.content ?? "");
  };

  const nv = nvidiaKey();
  if (!nv) return null;
  const args = await hedgedModels(async (model, ctrl) => {
    try {
      return fromChoice(await callOpenAiCompatible(NVIDIA_URL, nv, model, messages, opts, tool, ctrl));
    } catch (e) {
      console.error(`ai-provider nvidia ${model} erro:`, e);
      return null;
    }
  });
  return args ? { args, provider: "nvidia" } : null;
}

/**
 * Chat em streaming SSE no formato OpenAI (delta.content), via NVIDIA.
 * Retorna a Response do modelo que aceitou, ou null se ambos falharem.
 * Quem chama devolve `response.body` com Content-Type text/event-stream.
 */
export async function aiChatStream(
  messages: AiMessage[],
  opts?: AiChatOptions,
): Promise<{ response: Response; provider: AiProviderName } | null> {
  const openAiStream = async (
    url: string,
    key: string,
    model: string,
    ctrl?: AbortController,
  ): Promise<Response | null> => {
    const resp = await fetchWithTimeout(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        max_tokens: maxTokensOf(opts),
        ...(opts?.temperature !== undefined ? { temperature: opts.temperature } : {}),
      }),
    }, opts?.timeoutMs ?? 25000, ctrl);
    if (!resp.ok || !resp.body) {
      console.error(`ai-provider stream ${url} ${model} status ${resp.status}`);
      await resp.body?.cancel().catch(() => {});
      return null;
    }
    return resp;
  };

  const nv = nvidiaKey();
  if (!nv) return null;
  const response = await hedgedModels(async (model, ctrl) => {
    try {
      return await openAiStream(NVIDIA_URL, nv, model, ctrl);
    } catch (e) {
      console.error(`ai-provider stream nvidia ${model} erro:`, e);
      return null;
    }
  });
  return response ? { response, provider: "nvidia" } : null;
}
