// Voz da Ella com a chave NVIDIA (mesma chave do ella-chat).
// Texto -> fala via modelo Magpie Multilingual. Se a NVIDIA não responder,
// devolve erro claro e o frontend cai para a leitura reserva.
import { getCorsHeaders } from "../_shared/cors.ts";
import { requireUser } from "../_shared/auth-guard.ts";

const MODELS = ["nvidia/magpie-tts-multilingual", "magpie-tts-multilingual"];
const VOICE = "Magpie-Multilingual.PT-BR.Aria";

Deno.serve(async (req) => {
  const cors = getCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Método não suportado" }), {
      status: 405, headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  const auth = await requireUser(req, cors);
  if (!auth.ok) return auth.response;

  const key = Deno.env.get("NVIDIA_API_KEY");
  if (!key) {
    return new Response(JSON.stringify({ error: "Voz NVIDIA ainda não configurada no servidor." }), {
      status: 503, headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  let text = "";
  try {
    const body = await req.json();
    text = String(body?.text ?? "").trim().slice(0, 900);
  } catch { /* corpo inválido cai no erro abaixo */ }
  if (!text) {
    return new Response(JSON.stringify({ error: "Texto vazio" }), {
      status: 400, headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  for (const model of MODELS) {
    try {
      const res = await fetch("https://integrate.api.nvidia.com/v1/audio/speech", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model, input: text, voice: VOICE, response_format: "mp3" }),
      });
      if (res.ok) {
        const audio = await res.arrayBuffer();
        return new Response(audio, {
          headers: { ...cors, "Content-Type": res.headers.get("content-type") || "audio/mpeg" },
        });
      }
      console.error("ella-voice NVIDIA", model, res.status);
    } catch (e) {
      console.error("ella-voice NVIDIA erro", model, e instanceof Error ? e.message : "desconhecido");
    }
  }

  return new Response(JSON.stringify({ error: "A voz NVIDIA não respondeu agora." }), {
    status: 502, headers: { ...cors, "Content-Type": "application/json" },
  });
});
