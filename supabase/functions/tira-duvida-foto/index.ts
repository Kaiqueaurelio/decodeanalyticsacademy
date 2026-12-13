import { getCorsHeaders } from "../_shared/cors.ts";
// Receives a photo of an exercise, returns concept + hint + related apostila.
// Provedor único: NVIDIA (chave NVIDIA_API_KEY, a mesma da Ella).
// Visão: nvidia/nemotron-3.5-super-vl-120b-a12b, reserva
// nvidia/nemotron-3-nano-omni-30b-a3b-reasoning (ambos testados na conta).
// São modelos de raciocínio: max_tokens >= 4096, senão o content vem null.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";


const DAILY_LIMIT = 10;

const NVIDIA_CHAT_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const NVIDIA_VISION_MODELS = [
  "nvidia/nemotron-3.5-super-vl-120b-a12b",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
];
const NVIDIA_EMBED_URL = "https://integrate.api.nvidia.com/v1/embeddings";
const NVIDIA_EMBED_MODEL = "nvidia/nemotron-3.5-embed-1b";
// A coluna apostilas.embedding é vector(768); dimensions:768 mantém o schema.
const EMBED_DIMENSIONS = 768;

const TOOL_SCHEMA = {
  type: "object",
  properties: {
    topic: { type: "string", description: "Tópico/disciplina principal em 2-6 palavras" },
    concept: { type: "string", description: "Explicação clara do conceito (3-5 parágrafos curtos, em markdown)" },
    hint: { type: "string", description: "Dica de raciocínio SEM dar a resposta final (1-2 parágrafos)" },
    search_query: { type: "string", description: "Query de busca semântica para encontrar a apostila relacionada" },
  },
  required: ["topic", "concept", "hint", "search_query"],
};

const SYSTEM_PROMPT = `Você é um tutor acadêmico de Computação. O aluno enviou a foto de um exercício e precisa de ajuda PARA ENTENDER o tema, não receber a resposta pronta. Responda SEMPRE em português, de forma didática e amigável.`;
const USER_PROMPT = "Analise o exercício na imagem. Identifique o conceito principal envolvido, dê uma dica do caminho de raciocínio (sem resolver) e gere uma consulta curta para buscar material de apoio.";
// Reserva caso o modelo responda texto em vez de tool call.
const JSON_FALLBACK_PROMPT = 'Responda chamando a ferramenta tira_duvida. Se não for possível, responda somente com JSON válido no formato {"topic":"...","concept":"...","hint":"...","search_query":"..."}, sem texto fora do JSON.';

type VisionArgs = { topic: string; concept: string; hint: string; search_query: string };

function dataUrlToBase64(dataUrl: string): { mimeType: string; data: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return { mimeType: "image/jpeg", data: dataUrl };
  return { mimeType: match[1], data: match[2] };
}

function base64ToBytes(base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function saveImageWithServiceRole(admin: any, userId: string, imageDataUrl: string, imageName?: string) {
  try {
    const { mimeType, data } = dataUrlToBase64(imageDataUrl);
    if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
      return { imagePath: null, imageUrl: "inline" };
    }
    if (data.length > Math.ceil(8 * 1024 * 1024 * 4 / 3) + 4) {
      return { imagePath: null, imageUrl: "inline" };
    }
    const ext = mimeType.includes("png") ? "png" : "jpg";
    const safeName = (imageName || `duvida.${ext}`).replace(/[^a-z0-9_.-]/gi, "-").slice(-80);
    const path = `${userId}/${Date.now()}-${safeName.endsWith(`.${ext}`) ? safeName : `${safeName}.${ext}`}`;
    const { error } = await admin.storage.from("tira-duvida").upload(path, base64ToBytes(data), {
      contentType: mimeType,
      upsert: false,
    });
    if (error) {
      console.warn("storage save skipped", error.message);
      return { imagePath: null, imageUrl: "inline" };
    }
    return { imagePath: path, imageUrl: path };
  } catch (error) {
    console.warn("storage save failed", error);
    return { imagePath: null, imageUrl: "inline" };
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Extrai o objeto estruturado de tool call ou de JSON em texto. */
function parseVisionArgs(message: any): VisionArgs | null {
  let raw: any = null;
  const argStr = message?.tool_calls?.[0]?.function?.arguments;
  if (typeof argStr === "string" && argStr.trim()) {
    try { raw = JSON.parse(argStr); } catch { /* tenta o content abaixo */ }
  }
  if (!raw && typeof message?.content === "string" && message.content.trim()) {
    const cleaned = message.content.replace(/```(?:json)?/gi, "").trim();
    try {
      raw = JSON.parse(cleaned);
    } catch {
      const start = cleaned.indexOf("{");
      const end = cleaned.lastIndexOf("}");
      if (start >= 0 && end > start) {
        try { raw = JSON.parse(cleaned.slice(start, end + 1)); } catch { /* sem JSON utilizável */ }
      }
    }
  }
  if (!raw || typeof raw !== "object") return null;
  const topic = typeof raw.topic === "string" ? raw.topic.trim() : "";
  const concept = typeof raw.concept === "string" ? raw.concept.trim() : "";
  const hint = typeof raw.hint === "string" ? raw.hint.trim() : "";
  const searchQuery = typeof raw.search_query === "string" ? raw.search_query.trim() : "";
  if (!topic || !concept || !hint) return null;
  return { topic, concept, hint, search_query: searchQuery || topic };
}

async function visionNvidiaModel(apiKey: string, model: string, imageDataUrl: string): Promise<VisionArgs> {
  const res = await fetchWithTimeout(NVIDIA_CHAT_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            { type: "text", text: USER_PROMPT },
            { type: "text", text: JSON_FALLBACK_PROMPT },
            { type: "image_url", image_url: { url: imageDataUrl } },
          ],
        },
      ],
      tools: [{
        type: "function",
        function: {
          name: "tira_duvida",
          description: "Retorna a explicação didática estruturada",
          parameters: { ...TOOL_SCHEMA, additionalProperties: false },
        },
      }],
      tool_choice: { type: "function", function: { name: "tira_duvida" } },
      temperature: 0.5,
      // Modelo de raciocínio: abaixo de 4096 o content pode vir null.
      max_tokens: 4096,
    }),
  }, 60000);
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    const err: any = new Error(`nvidia-vision-${res.status}`);
    err.status = res.status;
    err.body = txt.slice(0, 300);
    throw err;
  }
  const json = await res.json().catch(() => null);
  const args = parseVisionArgs(json?.choices?.[0]?.message);
  if (!args) {
    const err: any = new Error("nvidia-vision: resposta sem estrutura utilizável");
    err.status = 502;
    throw err;
  }
  return args;
}

/** Visão NVIDIA: modelo principal, depois o reserva. Lança o último erro. */
async function visionNvidia(apiKey: string, imageDataUrl: string): Promise<VisionArgs> {
  let lastError: any = null;
  for (const model of NVIDIA_VISION_MODELS) {
    try {
      return await visionNvidiaModel(apiKey, model, imageDataUrl);
    } catch (e: any) {
      console.warn("nvidia vision falhou", model, e?.status, e?.body?.slice?.(0, 200));
      lastError = e;
    }
  }
  throw lastError ?? new Error("nvidia-vision: sem resposta");
}

/**
 * Embedding da consulta (input_type "query"; a indexação usa "passage").
 * Vetores de modelos diferentes não são comparáveis: depois do deploy desta
 * migração é preciso re-embeddar todas as apostilas (embed-apostilas com
 * force) para a apostila relacionada voltar a casar com a consulta.
 */
async function embedNvidia(apiKey: string, text: string): Promise<number[] | null> {
  try {
    const res = await fetchWithTimeout(NVIDIA_EMBED_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: NVIDIA_EMBED_MODEL,
        input: text,
        dimensions: EMBED_DIMENSIONS,
        input_type: "query",
      }),
    }, 30000);
    if (!res.ok) {
      console.warn("nvidia-embed falhou", res.status, (await res.text().catch(() => "")).slice(0, 200));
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
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: getCorsHeaders(req) });

  try {
    const NVIDIA_API_KEY = Deno.env.get("NVIDIA_API_KEY");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } });

    const userClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } });

    const body = await req.json();
    const imageDataUrl: string | undefined = body.image;
    const providedImagePath: string | undefined = body.image_path;
    const providedImageUrl: string | undefined = body.image_url;
    const imageName: string | undefined = body.image_name;
    if (!imageDataUrl) {
      return new Response(JSON.stringify({ error: "Imagem ausente" }), { status: 400, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    // Daily limit
    const { data: countToday } = await admin.rpc("count_tira_duvidas_today", { _user_id: user.id });
    if ((countToday ?? 0) >= DAILY_LIMIT) {
      return new Response(JSON.stringify({ error: `Limite diário de ${DAILY_LIMIT} dúvidas atingido. Tente novamente amanhã.` }), {
        status: 429, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    if (!NVIDIA_API_KEY) {
      return new Response(JSON.stringify({ error: "Nenhum provedor de IA configurado." }), { status: 200, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } });
    }

    // Step 1: Vision (NVIDIA)
    const provider = "nvidia";
    let args: VisionArgs;
    try {
      args = await visionNvidia(NVIDIA_API_KEY, imageDataUrl);
    } catch (e: any) {
      const status = e?.status;
      console.error("nvidia vision fatal", status, e?.body?.slice?.(0, 300));
      // Mesmo formato de erro de antes: HTTP 200 com { error } amigável,
      // que é o que o TiraDuvidaDialog sabe mostrar.
      const friendly =
        status === 422
          ? "Não consegui ler essa imagem. Envie uma foto maior e mais nítida do exercício."
          : status === 429
            ? "Muitas requisições. Tente novamente em instantes."
            : status === 402
              ? "Créditos de IA esgotados. Avise o administrador."
              : "Falha na análise da imagem. Tente novamente em instantes.";
      return new Response(JSON.stringify({ error: friendly }), { status: 200, headers: { ...getCorsHeaders(req), "Content-Type": "application/json", "X-AI-Provider": provider } });
    }

    const { topic, concept, hint, search_query } = args;

    // Step 2: Embed search query (NVIDIA, input_type query) e buscar a
    // apostila relacionada. Diagnóstico 13/12/2026: related vinha sempre
    // vazio mesmo com 54/56 apostilas reindexadas. A RPC match_apostila
    // NÃO tem threshold (LIMIT 1, published + embedding not null), então
    // vazio = erro da RPC engolido (o código antigo ignorava `error`) ou
    // embedding da consulta nulo — nunca "nada parecido o bastante".
    // Causas prováveis do erro: EXECUTE revogado de authenticated numa
    // migration de redução de SECURITY DEFINER (service_role pode não ter
    // grant) e/ou o tipo extensions.vector não aceitar o array JSON no
    // PostgREST (o tipo gerado declara _embedding: string).
    // Correção: logar o erro, tentar o formato string do pgvector e, se
    // a RPC continuar falhando, calcular o cosseno aqui com service role.
    // Piso de similaridade honesto: abaixo dele, nenhuma apostila é
    // linkada (a RPC sozinha linkaria a "menos pior" sempre).
    const MIN_SIMILARITY = 0.2;
    let relatedApostila: { id: string; title: string; category: string; similarity: number } | null = null;
    try {
      const vec = await embedNvidia(NVIDIA_API_KEY, `${topic}\n${search_query}`);
      if (!vec) {
        console.warn("related: embedding da consulta falhou, sem apostila relacionada");
      } else {
        let best: { id: string; title: string; category: string; similarity: number } | null = null;

        const rpcArray = await admin.rpc("match_apostila", { _embedding: vec as any });
        if (rpcArray.error) {
          console.warn("match_apostila (array) erro", rpcArray.error.code, rpcArray.error.message);
          const rpcString = await admin.rpc("match_apostila", { _embedding: `[${vec.join(",")}]` as any });
          if (rpcString.error) {
            console.warn("match_apostila (string) erro", rpcString.error.code, rpcString.error.message);
          } else if (rpcString.data?.length) {
            best = rpcString.data[0] as any;
          }
        } else if (rpcArray.data?.length) {
          best = rpcArray.data[0] as any;
        }

        if (!best) {
          // Fallback sem RPC: cosseno local sobre as publicadas com
          // embedding (service role lê a coluna; embedding volta como
          // string "[...]" do PostgREST).
          const { data: rows, error: rowsErr } = await admin
            .from("apostilas")
            .select("id, title, category, embedding")
            .eq("published", true)
            .not("embedding", "is", null)
            .limit(200);
          if (rowsErr) {
            console.warn("related fallback: leitura de embeddings falhou", rowsErr.code, rowsErr.message);
          } else {
            const queryNorm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
            for (const row of rows ?? []) {
              let emb: number[] | null = null;
              try {
                emb = typeof row.embedding === "string" ? JSON.parse(row.embedding) : row.embedding;
              } catch { /* vetor ilegível: pula */ }
              if (!Array.isArray(emb) || emb.length !== vec.length) continue;
              let dot = 0, norm = 0;
              for (let i = 0; i < vec.length; i++) { dot += vec[i] * emb[i]; norm += emb[i] * emb[i]; }
              const similarity = dot / (queryNorm * (Math.sqrt(norm) || 1));
              if (!best || similarity > best.similarity) {
                best = { id: row.id, title: row.title, category: row.category, similarity };
              }
            }
            console.log("related fallback: candidatas", rows?.length ?? 0, "melhor similaridade", best?.similarity ?? null);
          }
        }

        if (best && Number(best.similarity) >= MIN_SIMILARITY) {
          relatedApostila = { ...best, similarity: Number(best.similarity) };
        } else if (best) {
          console.log("related: melhor similaridade abaixo do piso", best.similarity, "<", MIN_SIMILARITY);
        }
      }
    } catch (e) {
      console.error("embed/match err", e);
    }

    const savedImage = providedImagePath || providedImageUrl
      ? { imagePath: providedImagePath ?? null, imageUrl: providedImageUrl ?? providedImagePath ?? "inline" }
      : await saveImageWithServiceRole(admin, user.id, imageDataUrl, imageName);

    const fullAnswer = `**Tema:** ${topic}\n\n## Conceito\n${concept}\n\n## Dica de resolução\n${hint}`;

    // Step 3: Save with service role after authenticating the user.
    const { data: saved, error: saveErr } = await admin.from("tira_duvidas").insert({
      user_id: user.id,
      image_url: savedImage.imageUrl,
      image_path: savedImage.imagePath,
      concept,
      hint,
      full_answer: fullAnswer,
      related_apostila_id: relatedApostila?.id ?? null,
      related_apostila_title: relatedApostila?.title ?? null,
      similarity: relatedApostila?.similarity ?? null,
    }).select().single();

    if (saveErr) console.error("save err", saveErr);

    return new Response(JSON.stringify({
      id: saved?.id,
      topic,
      concept,
      hint,
      full_answer: fullAnswer,
      related_apostila: relatedApostila,
      remaining_today: DAILY_LIMIT - (countToday ?? 0) - 1,
      provider,
    }), { headers: { ...getCorsHeaders(req), "Content-Type": "application/json", "X-AI-Provider": provider } });
  } catch (e) {
    console.error("fatal", e);
    return new Response(JSON.stringify({ error: "Não foi possível processar a dúvida com a imagem." }), {
      status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
    });
  }
});
