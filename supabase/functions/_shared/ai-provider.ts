/**
 * Decode Analytics Academy - Provedor de IA compartilhado
 *
 * Ordem de provedores (mesma da ella-chat):
 *   1. NVIDIA (chave própria NVIDIA_API_KEY) — principal
 *   2. Google AI Studio (GOOGLE_AI_API_KEY) — se existir
 *   3. Lovable AI Gateway (LOVABLE_API_KEY) — reserva, se existir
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

function textOf(content: string | AiContentPart[]): string {
  return typeof content === "string"
    ? content
    : content.filter((p) => p.type === "text").map((p) => (p as { text: string }).text).join("\n\n");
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
  /** Timeout por tentativa de provedor/modelo. Padrão 60s. */
  timeoutMs?: number;
}

export type AiProviderName = "nvidia" | "google-direct" | "lovable-ai";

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
const NVIDIA_MODELS = ["z-ai/glm-5.3-flash", "nvidia/nemotron-3.5-lightning-30b-a3b"];
const GOOGLE_MODEL = "gemini-2.5-flash";
const LOVABLE_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const LOVABLE_MODEL = "google/gemini-3-flash-preview";

function nvidiaKey(): string | undefined {
  return Deno.env.get("NVIDIA_API_KEY") || undefined;
}
function googleKey(): string | undefined {
  return Deno.env.get("GOOGLE_AI_API_KEY") || undefined;
}
function lovableKey(): string | undefined {
  return Deno.env.get("LOVABLE_API_KEY") || undefined;
}

/** true se ao menos um provedor de IA está configurado no servidor. */
export function hasAiProvider(): boolean {
  return !!(nvidiaKey() || googleKey() || lovableKey());
}

function maxTokensOf(opts?: AiChatOptions): number {
  return Math.max(2048, opts?.maxTokens ?? 4096);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

interface OpenAiChoice {
  message?: {
    content?: string | null;
    tool_calls?: Array<{ function?: { name?: string; arguments?: string } }>;
  };
}

/** Chamada OpenAI-compatible (NVIDIA ou Lovable). Retorna a choice ou null. */
async function callOpenAiCompatible(
  url: string,
  key: string,
  model: string,
  messages: AiMessage[],
  opts: AiChatOptions | undefined,
  tool?: AiTool,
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
  }, opts?.timeoutMs ?? 60000);
  if (!resp.ok) {
    console.error(`ai-provider ${url} ${model} status ${resp.status}:`, (await resp.text()).slice(0, 300));
    return null;
  }
  const data = await resp.json().catch(() => null);
  return data?.choices?.[0] ?? null;
}

/** Partes no formato Gemini: texto vira {text}, data-URI vira inlineData. URL remota não é suportada (parte omitida). */
function googleParts(content: string | AiContentPart[]): Array<Record<string, unknown>> {
  if (typeof content === "string") return [{ text: content }];
  const parts: Array<Record<string, unknown>> = [];
  for (const part of content) {
    if (part.type === "text") parts.push({ text: part.text });
    else {
      const m = part.image_url.url.match(/^data:([^;]+);base64,(.*)$/s);
      if (m) parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
    }
  }
  return parts;
}

/** Chamada Google (generateContent). System vira systemInstruction. */
async function callGoogle(
  key: string,
  messages: AiMessage[],
  opts: AiChatOptions | undefined,
  tool?: AiTool,
): Promise<{ text: string; args: Record<string, unknown> | null } | null> {
  const system = messages.filter((m) => m.role === "system").map((m) => textOf(m.content)).join("\n\n");
  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: googleParts(m.content),
    }));
  if (contents.some((c) => c.parts.length === 0)) return null;
  const body: Record<string, unknown> = {
    contents,
    generationConfig: {
      maxOutputTokens: maxTokensOf(opts),
      ...(opts?.temperature !== undefined ? { temperature: opts.temperature } : {}),
    },
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  if (tool) {
    body.tools = [{
      functionDeclarations: [{
        name: tool.function.name,
        description: tool.function.description ?? "",
        parameters: tool.function.parameters,
      }],
    }];
    body.toolConfig = {
      functionCallingConfig: { mode: "ANY", allowedFunctionNames: [tool.function.name] },
    };
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GOOGLE_MODEL}:generateContent?key=${encodeURIComponent(key)}`;
  const resp = await fetchWithTimeout(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }, opts?.timeoutMs ?? 60000);
  if (!resp.ok) {
    console.error(`ai-provider google status ${resp.status}:`, (await resp.text()).slice(0, 300));
    return null;
  }
  const data = await resp.json().catch(() => null);
  const parts = data?.candidates?.[0]?.content?.parts ?? [];
  const text = parts.map((p: { text?: string }) => p.text ?? "").join("");
  const call = parts.find((p: { functionCall?: unknown }) => p.functionCall)?.functionCall;
  return { text, args: (call?.args as Record<string, unknown>) ?? null };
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
 * Chat de texto simples. Tenta NVIDIA (2 modelos) → Google → Lovable.
 * Retorna null se nenhum provedor responder com texto.
 */
export async function aiChatText(
  messages: AiMessage[],
  opts?: AiChatOptions,
): Promise<AiTextResult | null> {
  const nv = nvidiaKey();
  if (nv) {
    for (const model of NVIDIA_MODELS) {
      try {
        const choice = await callOpenAiCompatible(NVIDIA_URL, nv, model, messages, opts);
        const text = choice?.message?.content?.trim();
        if (text) return { text, provider: "nvidia" };
      } catch (e) {
        console.error(`ai-provider nvidia ${model} erro:`, e);
      }
    }
  }
  const gk = googleKey();
  if (gk) {
    try {
      const r = await callGoogle(gk, messages, opts);
      if (r?.text?.trim()) return { text: r.text.trim(), provider: "google-direct" };
    } catch (e) {
      console.error("ai-provider google erro:", e);
    }
  }
  const lk = lovableKey();
  if (lk) {
    try {
      const choice = await callOpenAiCompatible(LOVABLE_URL, lk, LOVABLE_MODEL, messages, opts);
      const text = choice?.message?.content?.trim();
      if (text) return { text, provider: "lovable-ai" };
    } catch (e) {
      console.error("ai-provider lovable erro:", e);
    }
  }
  return null;
}

/**
 * Chat com tool call forçada (retorno estruturado). Tenta NVIDIA (2 modelos)
 * → Google → Lovable. Se o modelo responder JSON em texto em vez de tool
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
  if (nv) {
    for (const model of NVIDIA_MODELS) {
      try {
        const args = fromChoice(await callOpenAiCompatible(NVIDIA_URL, nv, model, messages, opts, tool));
        if (args) return { args, provider: "nvidia" };
      } catch (e) {
        console.error(`ai-provider nvidia ${model} erro:`, e);
      }
    }
  }
  const gk = googleKey();
  if (gk) {
    try {
      const r = await callGoogle(gk, messages, opts, tool);
      const args = r?.args ?? parseJsonFromText(r?.text ?? "");
      if (args) return { args, provider: "google-direct" };
    } catch (e) {
      console.error("ai-provider google erro:", e);
    }
  }
  const lk = lovableKey();
  if (lk) {
    try {
      const args = fromChoice(await callOpenAiCompatible(LOVABLE_URL, lk, LOVABLE_MODEL, messages, opts, tool));
      if (args) return { args, provider: "lovable-ai" };
    } catch (e) {
      console.error("ai-provider lovable erro:", e);
    }
  }
  return null;
}

/**
 * Chat em streaming SSE no formato OpenAI (delta.content).
 * NVIDIA/Lovable já falam esse formato; o Google é convertido.
 * Retorna a Response do provedor que aceitou, ou null se todos falharem.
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
    }, opts?.timeoutMs ?? 30000);
    if (!resp.ok || !resp.body) {
      console.error(`ai-provider stream ${url} ${model} status ${resp.status}`);
      await resp.body?.cancel().catch(() => {});
      return null;
    }
    return resp;
  };

  const nv = nvidiaKey();
  if (nv) {
    for (const model of NVIDIA_MODELS) {
      try {
        const response = await openAiStream(NVIDIA_URL, nv, model);
        if (response) return { response, provider: "nvidia" };
      } catch (e) {
        console.error(`ai-provider stream nvidia ${model} erro:`, e);
      }
    }
  }

  const gk = googleKey();
  if (gk) {
    try {
      const system = messages.filter((m) => m.role === "system").map((m) => textOf(m.content)).join("\n\n");
      const contents = messages
        .filter((m) => m.role !== "system")
        .map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: googleParts(m.content),
        }));
      const body: Record<string, unknown> = {
        contents,
        generationConfig: { maxOutputTokens: maxTokensOf(opts) },
      };
      if (system) body.systemInstruction = { parts: [{ text: system }] };
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${GOOGLE_MODEL}:streamGenerateContent?alt=sse&key=${encodeURIComponent(gk)}`;
      const resp = await fetchWithTimeout(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }, opts?.timeoutMs ?? 30000);
      if (resp.ok && resp.body) {
        return { response: new Response(googleSseToOpenAi(resp.body)), provider: "google-direct" };
      }
      console.error(`ai-provider stream google status ${resp.status}`);
      await resp.body?.cancel().catch(() => {});
    } catch (e) {
      console.error("ai-provider stream google erro:", e);
    }
  }

  const lk = lovableKey();
  if (lk) {
    try {
      const response = await openAiStream(LOVABLE_URL, lk, LOVABLE_MODEL);
      if (response) return { response, provider: "lovable-ai" };
    } catch (e) {
      console.error("ai-provider stream lovable erro:", e);
    }
  }
  return null;
}

/** Converte o SSE do Gemini (candidates[].content.parts[].text) para SSE OpenAI. */
function googleSseToOpenAi(body: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  return new ReadableStream({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
        return;
      }
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const json = JSON.parse(payload);
          const text = (json?.candidates?.[0]?.content?.parts ?? [])
            .map((p: { text?: string }) => p.text ?? "")
            .join("");
          if (text) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`),
            );
          }
        } catch { /* linha parcial/keepalive */ }
      }
    },
    cancel() {
      return reader.cancel();
    },
  });
}
