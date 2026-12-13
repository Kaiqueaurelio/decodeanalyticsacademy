import { getCorsHeaders } from "../_shared/cors.ts";
// Edge function: chat de IA em streaming SSE no formato OpenAI-compatible
// (delta.content), via provedor compartilhado (NVIDIA → Google → Lovable).
// O nome "gemini-direct" é histórico; a NVIDIA é tentada primeiro.

import { aiChatStream, hasAiProvider } from "../_shared/ai-provider.ts";
import { requireUser } from "../_shared/auth-guard.ts";

interface Msg {
  role: "system" | "user" | "assistant";
  content: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: getCorsHeaders(req) });
  }

  const auth = await requireUser(req, getCorsHeaders(req), { requireAdmin: true });
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const messages: Msg[] = Array.isArray(body.messages) ? body.messages : [];
    const systemPrompt: string | undefined = body.systemPrompt;
    // Aceitos por compatibilidade com clientes antigos, mas não selecionam
    // mais o modelo: quem decide provedor/modelo é o ai-provider (NVIDIA primeiro).
    const googleModel: string | undefined = body.googleModel;
    const lovableModel: string | undefined = body.lovableModel;
    void googleModel;
    void lovableModel;

    if (messages.length === 0) {
      return new Response(JSON.stringify({ error: "messages é obrigatório" }), {
        status: 400,
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    const finalMessages: Msg[] = systemPrompt
      ? [{ role: "system", content: systemPrompt }, ...messages.filter((m) => m.role !== "system")]
      : messages;

    if (!hasAiProvider()) {
      return new Response(JSON.stringify({ error: "Nenhum provedor de IA configurado" }), {
        status: 500,
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    const result = await aiChatStream(finalMessages, { temperature: 0.7 });
    if (!result) {
      // Todos os provedores falharam. Mantém o formato anterior (200 + JSON
      // de erro com fallback), mas o helper não expõe o status do provedor.
      const msg = "Erro no provedor de IA. Tente novamente em instantes.";
      return new Response(
        JSON.stringify({ error: msg, fallback: true, upstream_status: 502 }),
        { status: 200, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } },
      );
    }

    return new Response(result.response.body, {
      headers: {
        ...getCorsHeaders(req),
        "Content-Type": "text/event-stream",
        "X-AI-Provider": result.provider,
      },
    });
  } catch (e) {
    console.error("gemini-direct error", e);
    return new Response(
      JSON.stringify({ error: "Não foi possível processar a solicitação de IA." }),
      { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } },
    );
  }
});
