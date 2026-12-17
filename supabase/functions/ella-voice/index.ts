// Voz da Ella (NVIDIA Magpie TTS).
// O Magpie hospedado da NVIDIA e servido via Riva gRPC
// (grpc.nvcf.nvidia.com:443), nao pelo endpoint REST integrate.api.nvidia.com.
// Edge Function (Deno) nao fala esse gRPC de forma confiavel, entao esta
// funcao responde honestamente 501 e o frontend usa a voz do aparelho,
// sem fallback escondido para servico de terceiros.
// Caminho futuro: funcao Node na Vercel com cliente gRPC do Riva,
// voz Magpie-Multilingual.PT-BR.Isabela e a mesma chave NVIDIA do app.
import { getCorsHeaders } from "../_shared/cors.ts";
import { requireUser } from "../_shared/auth-guard.ts";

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
  return new Response(
    JSON.stringify({ error: "Voz NVIDIA ainda não disponível neste servidor." }),
    { status: 501, headers: { ...cors, "Content-Type": "application/json" } },
  );
});
