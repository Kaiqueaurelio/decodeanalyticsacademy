import { getCorsHeaders } from "../_shared/cors.ts";
// Generates embeddings for apostilas missing them. Admin-only.
// Provedor único: NVIDIA (chave NVIDIA_API_KEY, a mesma da Ella),
// modelo nvidia/nemotron-3.5-embed-1b com dimensions:768 — a coluna
// apostilas.embedding já é vector(768), então o schema não muda.
//
// ATENÇÃO (migração de modelo): vetores de modelos diferentes NÃO são
// comparáveis. Depois do deploy desta versão é preciso re-embeddar TODAS
// as apostilas chamando esta função com { "force": true } (repetir até
// processed cobrir o total; cada chamada processa até 100), senão a busca
// semântica e a apostila relacionada do tira-dúvida misturam vetores do
// modelo antigo com consultas do modelo novo e o resultado degrada.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";


const NVIDIA_EMBED_URL = "https://integrate.api.nvidia.com/v1/embeddings";
const NVIDIA_EMBED_MODEL = "nvidia/nemotron-3.5-embed-1b";
const EMBED_DIMENSIONS = 768;

type EmbedResult = { vec: number[] | null; status: number; safety: boolean; reason: string };

async function embedNvidiaOnce(apiKey: string, text: string): Promise<EmbedResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch(NVIDIA_EMBED_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: NVIDIA_EMBED_MODEL,
        input: text,
        dimensions: EMBED_DIMENSIONS,
        // Indexação usa "passage"; a busca (semantic-search e
        // tira-duvida-foto) usa "query" com o mesmo modelo/dimensões.
        input_type: "passage",
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      const body = (await res.text().catch(() => "")).slice(0, 300);
      console.warn("nvidia-embed", res.status, body.slice(0, 200));
      const safety = res.status === 422 && /safety|screening/i.test(body);
      return { vec: null, status: res.status, safety, reason: `nvidia-embed ${res.status}${safety ? " safety screening" : ""}: ${body.slice(0, 160)}` };
    }
    const json = await res.json().catch(() => null);
    const vec = json?.data?.[0]?.embedding;
    if (!Array.isArray(vec) || vec.length !== EMBED_DIMENSIONS) {
      console.warn("nvidia-embed: vetor inesperado", Array.isArray(vec) ? vec.length : typeof vec);
      return { vec: null, status: res.status, safety: false, reason: "vetor inesperado da NVIDIA" };
    }
    return { vec, status: res.status, safety: false, reason: "" };
  } catch (e) {
    console.warn("nvidia-embed erro", e);
    return { vec: null, status: 0, safety: false, reason: `erro de rede/timeout: ${e instanceof Error ? e.message : String(e)}` };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Causa confirmada nos logs de produção 13/12/2026 (54 ok / 2 falhas):
 * "nvidia-embed 422 input rejected by content safety screening" — o
 * corpo completo de 2 apostilas é rejeitado pela triagem da NVIDIA.
 * Retry com o mesmo texto não resolve. Estratégia:
 * - falha transitória (rede/5xx/429): tenta de novo com espera curta;
 * - 422 safety: cai direto para texto reduzido e seguro (título +
 *   categoria + assunto + só as seções Resumo de estudo/Glossário);
 * - se ainda der 422: só título + categoria;
 * - só é falha definitiva se nem isso passar.
 */
function extractSafeSections(content: string): string {
  const wanted = ["resumo de estudo", "glossário", "glossario"];
  const parts: string[] = [];
  const lines = content.split("\n");
  let capturing = false;
  for (const line of lines) {
    const heading = line.match(/^#{1,3}\s+(.+?)\s*$/);
    if (heading) {
      capturing = wanted.some((w) => heading[1].toLowerCase().includes(w));
    }
    if (capturing) parts.push(line);
  }
  return parts.join("\n").trim().slice(0, 3000);
}

async function embedNvidia(
  apiKey: string,
  text: string,
  reducedText: string,
  minimalText: string,
): Promise<{ vec: number[] | null; reason: string }> {
  const clean = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFD]/g, " ").trim();
  const full = clean(text);
  const reduced = clean(reducedText);
  const minimal = clean(minimalText);
  let lastReason = "sem tentativa";

  // Texto completo, com um retry só para falha transitória.
  for (let i = 0; i < 2; i++) {
    if (!full) break;
    if (i > 0) await new Promise((r) => setTimeout(r, 1500));
    const r = await embedNvidiaOnce(apiKey, full);
    if (r.vec) return { vec: r.vec, reason: "" };
    lastReason = r.reason;
    if (r.safety) break; // mesmo texto, mesmo 422: vai para o reduzido
  }

  // Reduzido seguro, depois mínimo. Sem repetir texto idêntico.
  for (const candidate of [reduced, minimal]) {
    if (!candidate || candidate === full) continue;
    const r = await embedNvidiaOnce(apiKey, candidate);
    if (r.vec) return { vec: r.vec, reason: "" };
    lastReason = r.reason;
  }
  return { vec: null, reason: lastReason };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: getCorsHeaders(req) });

  try {
    const NVIDIA_API_KEY = Deno.env.get("NVIDIA_API_KEY");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } });

    const userClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } });

    const { data: isAdmin } = await userClient.rpc("has_role", { _user_id: user.id, _role: "admin" });
    if (!isAdmin) return new Response(JSON.stringify({ error: "Admin only" }), { status: 403, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } });

    if (!NVIDIA_API_KEY) {
      return new Response(JSON.stringify({ error: "Provedor NVIDIA não configurado (NVIDIA_API_KEY ausente)" }), { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);
    const { force } = await req.json().catch(() => ({ force: false }));

    let query = admin.from("apostilas").select("id, title, category, subject, content").eq("published", true);
    if (!force) query = query.is("embedding", null);
    const { data: apostilas, error } = await query.limit(100);
    if (error) throw error;

    let processed = 0;
    let failed = 0;
    const failedItems: { id: string; title: string; reason: string }[] = [];

    for (const a of apostilas ?? []) {
      try {
        let content = a.content ?? "";
        // Conteúdo real pode viver só em apostila_pages; sem isso a
        // apostila entrava no índice só com título+categoria.
        if (content.trim().length < 500) {
          const { data: pages } = await admin
            .from("apostila_pages")
            .select("title, content")
            .eq("apostila_id", a.id)
            .order("position", { ascending: true })
            .limit(20);
          const pagesText = (pages ?? [])
            .map((p: any) => `${p.title ?? ""}\n${p.content ?? ""}`)
            .join("\n")
            .trim();
          if (pagesText.length > content.trim().length) content = pagesText;
        }
        const header = [a.title, a.category, a.subject].filter(Boolean).join("\n");
        const text = `${header}\n${content.slice(0, 6000)}`;
        const safeSections = extractSafeSections(content);
        const reducedText = safeSections ? `${header}\n${safeSections}` : header;
        const minimalText = [a.title, a.category].filter(Boolean).join("\n");
        const { vec: vector, reason } = await embedNvidia(NVIDIA_API_KEY, text, reducedText, minimalText);
        if (!vector) {
          failed++;
          console.error("embed falhou definitivamente", { id: a.id, title: a.title, reason });
          failedItems.push({ id: a.id, title: a.title, reason: `embedding NVIDIA falhou: ${reason}` });
          continue;
        }

        const { error: upErr } = await admin.from("apostilas").update({ embedding: vector as any }).eq("id", a.id);
        if (upErr) {
          console.error("update fail", { id: a.id, title: a.title, error: upErr.message });
          failed++;
          failedItems.push({ id: a.id, title: a.title, reason: `update falhou: ${upErr.message}` });
          continue;
        }
        processed++;
      } catch (e: any) {
        console.error("loop err", { id: a.id, title: a.title, error: String(e?.message ?? e) });
        failed++;
        failedItems.push({ id: a.id, title: a.title, reason: String(e?.message ?? e) });
      }
    }

    const providerUsed = processed > 0 ? "nvidia" : "none";
    return new Response(JSON.stringify({
      processed,
      failed,
      failed_items: failedItems,
      total: apostilas?.length ?? 0,
      provider: providerUsed,
      model: NVIDIA_EMBED_MODEL,
      dimensions: EMBED_DIMENSIONS,
    }), {
      headers: { ...getCorsHeaders(req), "Content-Type": "application/json", "X-AI-Provider": providerUsed },
    });
  } catch (e) {
    console.error("fatal", e);
    return new Response(JSON.stringify({ error: "Não foi possível processar a apostila." }), {
      status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
    });
  }
});
