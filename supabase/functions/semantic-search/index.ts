import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { getCorsHeaders } from "../_shared/cors.ts";
import { requireUser } from "../_shared/auth-guard.ts";

// Provedor único: NVIDIA (chave NVIDIA_API_KEY, a mesma da Ella),
// modelo nvidia/nemotron-3.5-embed-1b com dimensions:768 — a coluna
// apostilas.embedding já é vector(768), então o schema não muda.
//
// ATENÇÃO (migração de modelo): vetores de modelos diferentes NÃO são
// comparáveis. Depois do deploy desta versão é preciso re-embeddar TODAS
// as apostilas (embed-apostilas com { "force": true }) antes de confiar
// nos resultados desta busca.
const NVIDIA_EMBED_URL = "https://integrate.api.nvidia.com/v1/embeddings";
const NVIDIA_EMBED_MODEL = "nvidia/nemotron-3.5-embed-1b";
const EMBED_DIMENSIONS = 768;

async function embedQueryNvidia(apiKey: string, text: string): Promise<number[] | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const resp = await fetch(NVIDIA_EMBED_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: NVIDIA_EMBED_MODEL,
        input: text,
        dimensions: EMBED_DIMENSIONS,
        // Busca usa "query"; a indexação (embed-apostilas) usa "passage"
        // com o mesmo modelo/dimensões.
        input_type: "query",
      }),
      signal: ctrl.signal,
    });
    if (!resp.ok) {
      console.error("nvidia-embed query", resp.status, (await resp.text().catch(() => "")).slice(0, 200));
      return null;
    }
    const data = await resp.json().catch(() => null);
    const vec = data?.data?.[0]?.embedding;
    if (!Array.isArray(vec) || vec.length !== EMBED_DIMENSIONS) {
      console.error("nvidia-embed query: vetor inesperado", Array.isArray(vec) ? vec.length : typeof vec);
      return null;
    }
    return vec;
  } catch (e) {
    console.error("nvidia-embed query erro", e);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: getCorsHeaders(req) });
  }

  const auth = await requireUser(req, getCorsHeaders(req));
  if (!auth.ok) return auth.response;

  try {
    const NVIDIA_API_KEY = Deno.env.get("NVIDIA_API_KEY");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    const { query } = await req.json();
    if (typeof query !== "string" || query.trim().length < 2 || query.trim().length > 1000) {
      return new Response(JSON.stringify({ error: "Query must contain between 2 and 1000 characters" }), {
        status: 400,
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }
    const normalizedQuery = query.trim();
    const authorization = req.headers.get("Authorization") || req.headers.get("authorization");

    // 1. Generate embedding for the query (NVIDIA, input_type query)
    const embedding = NVIDIA_API_KEY
      ? await embedQueryNvidia(NVIDIA_API_KEY, normalizedQuery)
      : null;

    if (!embedding) {
      throw new Error("Failed to generate embedding");
    }

    // 2. Search database using the caller JWT. The RPC reads auth.uid()
    // and applies the same content scope used by the rest of the app.
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authorization || "" } },
    });
    const { data: results, error } = await supabase.rpc("match_semantic_content", {
      query_embedding: embedding,
      match_threshold: 0.5,
      match_count: 5,
    });

    if (error) throw error;

    return new Response(JSON.stringify({ results }), {
      headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Semantic search error:", e);
    return new Response(JSON.stringify({ error: "Semantic search is temporarily unavailable" }), {
      status: 500,
      headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
    });
  }
});
