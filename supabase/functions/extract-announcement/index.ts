import { getCorsHeaders } from "../_shared/cors.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { aiChatText, hasAiProvider, parseJsonFromText } from "../_shared/ai-provider.ts";


const systemPrompt = `Voce e um assistente que extrai informacoes de paginas web para criar avisos em um mural academico universitario.

A partir do conteudo markdown fornecido, extraia as informacoes e retorne um JSON com:

1. "title": Titulo curto e claro (maximo 80 caracteres). Sem emojis.
2. "content": Descricao LIMPA em texto puro (sem markdown, sem ![imagens], sem links, sem ** ou ##). 
   - Resuma o conteudo em 2-4 paragrafos claros e objetivos.
   - Foque no que e relevante para estudantes universitarios de tecnologia.
   - Inclua: o que e, para quem e, principais beneficios ou topicos abordados.
   - Maximo de 600 palavras.
3. "category": Uma dessas opcoes EXATAS: "cursos", "empregos", "eventos", "tecnologia", "geral"
   - "cursos" para cursos, treinamentos, certificacoes
   - "empregos" para vagas, estagios, oportunidades de trabalho
   - "eventos" para hackathons, meetups, conferencias, workshops
   - "tecnologia" para noticias, artigos, lancamentos tech
   - "geral" para tudo que nao se encaixa acima
4. "image_url": URL da imagem principal (og:image, logo, ou imagem de destaque). Null se nao encontrar.

REGRAS:
- NUNCA inclua sintaxe markdown no content (nada de #, **, [], ![], etc)
- NUNCA inclua URLs no content
- O texto deve ser fluido, natural e pronto para exibicao
- Responda SOMENTE com JSON valido, sem explicacoes`;

import { requireUser } from "../_shared/auth-guard.ts";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: getCorsHeaders(req) });
  }

  const auth = await requireUser(req, getCorsHeaders(req), { requireAdmin: true });
  if (!auth.ok) return auth.response;

  try {
    const { markdown, metadata, url } = await req.json();

    if (!markdown && !metadata) {
      return new Response(
        JSON.stringify({ error: "Bad Request" }),
        { status: 400, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    if (!hasAiProvider()) {
      return new Response(
        JSON.stringify({ error: "AI not configured" }),
        { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    const truncatedMarkdown = (markdown || "").substring(0, 15000);
    const metaInfo = metadata
      ? `\nMetadados:\n- Titulo: ${metadata.title || "N/A"}\n- Descricao: ${metadata.description || "N/A"}\n- og:image: ${metadata.ogImage || metadata.image || "N/A"}\n- URL: ${url || "N/A"}`
      : "";

    const userPrompt = `Extraia as informacoes do seguinte conteudo:\n${metaInfo}\n\nConteudo da pagina:\n${truncatedMarkdown}`;

    // ===== IA via provedor compartilhado (NVIDIA → Google → Lovable) =====
    const aiResult = await aiChatText(
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      { temperature: 0.2 },
    );
    const parsed: any | null = aiResult ? parseJsonFromText(aiResult.text) : null;
    const providerUsed = aiResult?.provider ?? "nvidia";

    if (!parsed) {
      return new Response(
        JSON.stringify({ error: "AI extraction failed" }),
        { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    // Clean any residual markdown from content
    const cleanContent = (parsed.content || "")
      .replace(/!\[.*?\]\(.*?\)/g, "")
      .replace(/\[([^\]]+)\]\(.*?\)/g, "$1")
      .replace(/#{1,6}\s*/g, "")
      .replace(/\*{1,2}([^*]+)\*{1,2}/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/^[-*]\s+/gm, "• ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    const validCategories = ["cursos", "empregos", "eventos", "tecnologia", "geral"];
    const category = validCategories.includes(parsed.category) ? parsed.category : "geral";

    return new Response(
      JSON.stringify({
        title: (parsed.title || "").substring(0, 100),
        content: cleanContent,
        category,
        image_url: parsed.image_url || null,
        provider: providerUsed,
      }),
      { headers: { ...getCorsHeaders(req), "Content-Type": "application/json", "X-AI-Provider": providerUsed } }
    );
  } catch (error) {
    console.error("Error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
    );
  }
});
