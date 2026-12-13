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

async function embedNvidia(apiKey: string, text: string): Promise<number[] | null> {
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
      console.warn("nvidia-embed", res.status, (await res.text().catch(() => "")).slice(0, 200));
      return null;
    }
    const json = await res.json().catch(() => null);
    const vec = json?.data?.[0]?.embedding;
    if (!Array.isArray(vec) || vec.length !== EMBED_DIMENSIONS) {
      console.warn("nvidia-embed: vetor inesperado", Array.isArray(vec) ? vec.length : typeof vec);
      return null;
    }
    return vec;
  } catch (e) {
    console.warn("nvidia-embed erro", e);
    return null;
  } finally {
    clearTimeout(timer);
  }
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

    let query = admin.from("apostilas").select("id, title, category, content").eq("published", true);
    if (!force) query = query.is("embedding", null);
    const { data: apostilas, error } = await query.limit(100);
    if (error) throw error;

    let processed = 0;
    let failed = 0;

    for (const a of apostilas ?? []) {
      try {
        const text = `${a.title}\n${a.category}\n${(a.content ?? "").slice(0, 6000)}`;
        const vector = await embedNvidia(NVIDIA_API_KEY, text);
        if (!vector) { failed++; continue; }

        const { error: upErr } = await admin.from("apostilas").update({ embedding: vector as any }).eq("id", a.id);
        if (upErr) { console.error("update fail", upErr); failed++; continue; }
        processed++;
      } catch (e) {
        console.error("loop err", e);
        failed++;
      }
    }

    const providerUsed = processed > 0 ? "nvidia" : "none";
    return new Response(JSON.stringify({
      processed,
      failed,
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
