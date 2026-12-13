import { getCorsHeaders } from "../_shared/cors.ts";
// Extracts calendar events (provas, trabalhos, atividades) from a PDF/image/text using NVIDIA (principal), Google or Lovable
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { aiChatTool, hasAiProvider, type AiContentPart } from "../_shared/ai-provider.ts";


const EVENTS_SCHEMA = {
  type: "object",
  properties: {
    events: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          event_date: { type: "string", description: "YYYY-MM-DD" },
          event_time: { type: "string", description: "HH:MM ou vazio" },
          event_type: { type: "string", enum: ["prova", "trabalho", "atividade", "seminario", "entrega", "aula"] },
          subject: { type: "string" },
        },
        required: ["title", "event_date", "event_type"],
      },
    },
  },
  required: ["events"],
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: getCorsHeaders(req) });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!hasAiProvider()) throw new Error("Nenhum provedor de IA configurado");
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error("Supabase env missing");

    // Validate auth + admin role
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }
    const { data: roleRow } = await supabase
      .from("user_roles").select("role").eq("user_id", userData.user.id).eq("role", "admin").maybeSingle();
    if (!roleRow) {
      return new Response(JSON.stringify({ error: "Admin only" }), {
        status: 403, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    const { pdfBase64, pdfUrl, imageBase64, imageMime, imageUrl, rawText, defaultSubject } = await req.json();
    if (!pdfBase64 && !pdfUrl && !imageBase64 && !imageUrl && !rawText) {
      return new Response(JSON.stringify({ error: "pdfBase64, pdfUrl, imageBase64, imageUrl or rawText required" }), {
        status: 400, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    const today = new Date().toISOString().slice(0, 10);
    const sysPrompt = `Você analisa cronogramas/planos de ensino acadêmicos (em PDF, imagem ou TEXTO BRUTO digitado/colado) e extrai TODOS os eventos avaliativos (provas, trabalhos, atividades, seminários, entregas).
Hoje é ${today}. Retorne datas no formato YYYY-MM-DD. Se houver hora, inclua em HH:MM. Se a data tiver só dia/mês, assuma o ano corrente ou próximo coerente. Se houver várias datas, retorne todas. Não invente datas. event_type deve ser um de: prova, trabalho, atividade, seminario, entrega, aula. Se a disciplina não estiver clara em cada item, use o defaultSubject fornecido. Aceite texto desorganizado/livre — interprete e estruture mesmo que mal formatado.`;

    const introText = `Extraia todos os eventos com data deste cronograma. defaultSubject="${defaultSubject ?? ""}".`;

    const userContent: AiContentPart[] = [{ type: "text", text: introText }];
    if (rawText) {
      userContent.push({ type: "text", text: `Texto bruto do cronograma:\n\n${rawText}` });
    } else if (pdfBase64) {
      userContent.push({ type: "image_url", image_url: { url: `data:application/pdf;base64,${pdfBase64}` } });
    } else if (imageBase64) {
      const mime = imageMime || "image/png";
      userContent.push({ type: "image_url", image_url: { url: `data:${mime};base64,${imageBase64}` } });
    } else {
      userContent.push({ type: "image_url", image_url: { url: pdfUrl || imageUrl } });
    }

    const result = await aiChatTool(
      [
        { role: "system", content: sysPrompt },
        { role: "user", content: userContent },
      ],
      {
        type: "function",
        function: {
          name: "save_events",
          description: "Salva os eventos extraídos do cronograma",
          parameters: { ...EVENTS_SCHEMA, additionalProperties: false },
        },
      },
      { temperature: 0.2, timeoutMs: 120000 },
    );
    const events = Array.isArray(result?.args?.events) ? result.args.events : null;
    const providerUsed = result?.provider ?? "none";

    return new Response(JSON.stringify({ events: events ?? [], provider: providerUsed }), {
      headers: { ...getCorsHeaders(req), "Content-Type": "application/json", "X-AI-Provider": providerUsed },
    });
  } catch (e) {
    console.error("extract-calendar-events", e);
    return new Response(JSON.stringify({ error: "Não foi possível processar os eventos do calendário." }), {
      status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
    });
  }
});
