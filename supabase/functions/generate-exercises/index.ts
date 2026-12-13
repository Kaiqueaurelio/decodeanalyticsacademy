import { getCorsHeaders } from "../_shared/cors.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireUser } from "../_shared/auth-guard.ts";
import { aiChatTool, hasAiProvider } from "../_shared/ai-provider.ts";


serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: getCorsHeaders(req) });
  }

  const auth = await requireUser(req, getCorsHeaders(req), { requireAdmin: true });
  if (!auth.ok) return auth.response;

  try {
    const { content, title, mcCount, essayCount } = await req.json();

    if (!content || typeof content !== "string" || content.trim().length < 20) {
      return new Response(
        JSON.stringify({ error: "Conteudo insuficiente para gerar exercicios." }),
        { status: 400, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    if (!hasAiProvider()) {
      return new Response(
        JSON.stringify({ error: "Nenhum provedor de IA configurado." }),
        { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    const mc = Math.min(Math.max(mcCount ?? 8, 0), 30);
    const essay = Math.min(Math.max(essayCount ?? 2, 0), 10);
    const total = mc + essay;

    if (total < 1) {
      return new Response(
        JSON.stringify({ error: "Selecione pelo menos 1 exercicio." }),
        { status: 400, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    const truncatedContent = content.slice(0, 30000);

    let systemPrompt = `Voce e um professor universitario brasileiro especialista em criar questoes de avaliacao de alta qualidade.

REGRAS OBRIGATORIAS:
- Gere EXATAMENTE ${total} exercicios baseados estritamente no conteudo fornecido.
- Toda questao deve testar entendimento real do conteudo (nao perguntas triviais ou genericas).
- Toda explicacao deve ser DETALHADA (minimo 2 frases) e justificar a resposta correta usando o conteudo.
- Evite alternativas obvias ou pegadinhas baratas. Distratores devem ser plausiveis.
- Linguagem clara, em portugues do Brasil.`;

    if (mc > 0) {
      systemPrompt += `\n- ${mc} exercicio(s) de MULTIPLA ESCOLHA com 4 alternativas (A, B, C, D), sendo apenas uma correta. type="multiple_choice".`;
    }
    if (essay > 0) {
      systemPrompt += `\n- ${essay} exercicio(s) DISSERTATIVO(S) (perguntas abertas). type="essay", options vazio, e o campo explanation deve conter uma resposta modelo COMPLETA (4-6 frases) que servira de gabarito.`;
    }
    if (mc > 0 && essay > 0) {
      systemPrompt += `\n\nORDEM: gere primeiro as ${mc} de multipla escolha, depois as ${essay} dissertativas.`;
    }

    const userPrompt = `Titulo: ${title || "Sem titulo"}\n\nConteudo da apostila:\n${truncatedContent}\n\nGere ${total} exercicios (${mc} multipla escolha + ${essay} dissertativas) baseados rigorosamente no conteudo acima.`;

    // Provedor compartilhado: NVIDIA principal, fallback Google → Lovable
    // (ordem interna do helper; a preferência preferGoogle não se aplica mais).
    // maxTokens usa o teto generoso que era do caminho Google (total*1200,
    // até 32000) para não truncar explicações detalhadas; o helper garante
    // o mínimo de 2048. Se vier vazio/truncado, repete uma vez com 32000,
    // como o retry que existia no caminho Google.
    const tool = {
      type: "function" as const,
      function: {
        name: "return_exercises",
        description: `Return the generated exercises (${mc} multiple choice + ${essay} essay)`,
        parameters: {
          type: "object",
          properties: {
            exercises: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  type: { type: "string", enum: ["multiple_choice", "essay"] },
                  question: { type: "string" },
                  options: { type: "array", items: { type: "string" } },
                  correct_answer: { type: "string" },
                  explanation: { type: "string" },
                },
                required: ["type", "question", "explanation"],
                additionalProperties: false,
              },
            },
          },
          required: ["exercises"],
          additionalProperties: false,
        },
      },
    };
    const aiMessages = [
      { role: "system" as const, content: systemPrompt },
      { role: "user" as const, content: userPrompt },
    ];
    const maxTokens = Math.min(32000, Math.max(4000, total * 1200));
    let result = await aiChatTool(aiMessages, tool, {
      temperature: 0.5, maxTokens, timeoutMs: 90000,
    });
    const resultExercises = result?.args?.exercises;
    if ((!Array.isArray(resultExercises) || resultExercises.length === 0) && maxTokens < 32000) {
      console.log("generate-exercises: retry com 32000 tokens");
      const retry = await aiChatTool(aiMessages, tool, {
        temperature: 0.5, maxTokens: 32000, timeoutMs: 90000,
      });
      if (retry) result = retry;
    }
    const parsed = (result?.args ?? null) as { exercises?: any[] } | null;
    const providerUsed = result?.provider ?? "none";

    if (!parsed?.exercises || !Array.isArray(parsed.exercises)) {
      return new Response(JSON.stringify({ error: "A IA nao conseguiu gerar exercicios estruturados." }), {
        status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    const exercises = (parsed.exercises || []).filter((ex: any) => ex.question && ex.type).map((ex: any) => ({
      type: ex.type || "multiple_choice",
      question: ex.question,
      options: ex.type === "essay" ? [] : (ex.options || []),
      correct_answer: ex.type === "essay" ? "dissertativa" : (ex.correct_answer || "A"),
      explanation: ex.explanation || "",
    }));

    return new Response(JSON.stringify({ exercises, provider: providerUsed }), {
      headers: { ...getCorsHeaders(req), "Content-Type": "application/json", "X-AI-Provider": providerUsed },
    });
  } catch (e) {
    console.error("generate-exercises error:", e);
    return new Response(
      JSON.stringify({ error: "Não foi possível gerar os exercícios." }),
      { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
    );
  }
});
