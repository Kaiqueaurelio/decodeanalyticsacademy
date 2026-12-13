import { getCorsHeaders } from "../_shared/cors.ts";
// Edge function: chat didático restrito ao conteúdo da apostila
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { aiChatStream, hasAiProvider } from "../_shared/ai-provider.ts";


interface Msg {
  role: "user" | "assistant";
  content: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: getCorsHeaders(req) });
  }

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    if (!hasAiProvider()) throw new Error("Nenhum provedor de IA configurado");

    // Auth check
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const apostilaId: string = body.apostilaId;
    const rawMessages: unknown[] = Array.isArray(body.messages) ? body.messages.slice(-30) : [];
    // Só aceitamos papéis de conversa (user/assistant) com texto; instruções de sistema são do servidor.
    const messages: Msg[] = rawMessages
      .filter((m): m is { role: string; content: string } =>
        !!m && typeof m === "object" &&
        ((m as { role?: unknown }).role === "user" || (m as { role?: unknown }).role === "assistant") &&
        typeof (m as { content?: unknown }).content === "string")
      .map((m) => ({ role: m.role as Msg["role"], content: m.content.slice(0, 8000) }));

    if (!apostilaId || messages.length === 0) {
      return new Response(JSON.stringify({ error: "apostilaId e messages são obrigatórios" }), {
        status: 400,
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    // Carrega a apostila (RLS garante que o aluno só pega publicadas)
    const { data: apostila, error: apErr } = await supabase
      .from("apostilas")
      .select("title, category, content")
      .eq("id", apostilaId)
      .maybeSingle();

    if (apErr || !apostila) {
      return new Response(JSON.stringify({ error: "Apostila não encontrada" }), {
        status: 404,
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    // Trunca conteúdo para caber no contexto (~120k chars é seguro)
    const apostilaContent = (apostila.content || "").slice(0, 120000);

    const systemPrompt = `Você é um tutor didático da Decode Analytics Academy ajudando um aluno a estudar a apostila "${apostila.title}" (${apostila.category}).

REGRAS RIGOROSAS:
1. Você SÓ pode usar fatos, definições, exemplos e dados que estão no CONTEÚDO DA APOSTILA abaixo.
2. Você PODE explicar de forma diferente, dar analogias, reformular, simplificar e propor exercícios — desde que o conteúdo factual venha da apostila.
3. Se o aluno perguntar algo que NÃO está na apostila, responda exatamente: "Isso não está coberto nesta apostila. Sugiro consultar outro material ou perguntar ao professor." e depois indique tópicos relacionados que ESTÃO na apostila.
4. NÃO invente fatos, datas, autores, fórmulas, números ou citações que não estejam no conteúdo abaixo.
5. Sempre responda em português brasileiro, de forma clara, didática e amigável.
6. Use markdown (negrito, listas, código) para deixar as respostas legíveis.
7. Quando útil, cite o trecho/seção da apostila que embasa sua resposta.

==== CONTEÚDO DA APOSTILA ====
${apostilaContent}
==== FIM DO CONTEÚDO ====`;

    // Provedor compartilhado: NVIDIA principal, fallback Google → Lovable
    // (ordem interna do helper; a preferência preferGoogle não se aplica mais).
    // O helper já devolve SSE no formato OpenAI (delta.content), inclusive
    // convertendo o stream do Google.
    const result = await aiChatStream(
      [{ role: "system", content: systemPrompt }, ...messages],
      { temperature: 0.6, maxTokens: 4096, timeoutMs: 60000 },
    );

    if (!result) {
      console.error("apostila-chat: nenhum provedor de IA respondeu");
      // Devolve 200 com fallback flag para o cliente exibir mensagem amigável sem quebrar
      // (mesmo formato do caminho de erro anterior; o helper não expõe o status upstream,
      // então não dá para diferenciar 402/429/503 como antes).
      return new Response(
        JSON.stringify({ error: "Erro no provedor de IA. Tente novamente em instantes.", fallback: true }),
        { status: 200, headers: { ...getCorsHeaders(req), "Content-Type": "application/json", "X-AI-Provider": "none" } },
      );
    }

    return new Response(result.response.body, {
      headers: { ...getCorsHeaders(req), "Content-Type": "text/event-stream", "X-AI-Provider": result.provider },
    });
  } catch (e) {
    console.error("apostila-chat error", e);
    return new Response(
      JSON.stringify({ error: "Erro inesperado ao processar a conversa." }),
      { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } },
    );
  }
});
