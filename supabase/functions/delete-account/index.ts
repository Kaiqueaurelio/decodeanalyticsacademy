import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { getCorsHeaders } from "../_shared/cors.ts";
import { requireUser } from "../_shared/auth-guard.ts";

// Exclusão da própria conta, na ordem certa:
// 1. valida JWT e confirmação EXCLUIR (alvo vem do token, nunca do corpo);
// 2. RPC delete_own_account() como o próprio usuário (auth.uid() existe),
//    que bloqueia o único admin e apaga os dados sem FK para auth.users;
// 3. auditoria sem dado pessoal; 4. auth.admin.deleteUser uma única vez
//    (cascata apaga o restante ligado a auth.users).
Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  const json = (body: Record<string, unknown>, status: number) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const auth = await requireUser(req, corsHeaders);
  if (!auth.ok) return auth.response;

  let confirmation = "";
  try {
    const body = await req.json();
    confirmation = String(body?.confirmation ?? "");
  } catch { /* cai na confirmação abaixo */ }
  if (confirmation !== "EXCLUIR") return json({ error: "Confirmation required" }, 400);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "Account deletion unavailable" }, 503);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  const { error: rpcError } = await userClient.rpc("delete_own_account");
  if (rpcError) {
    if (String(rpcError.message || "").includes("last administrator")) {
      return json({ error: "Você é o único administrador; promova outro admin antes de excluir sua conta." }, 403);
    }
    console.error("delete_own_account failed", rpcError.code ?? "unknown");
    return json({ error: "Não foi possível excluir a conta. Tente novamente." }, 500);
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  await supabaseAdmin.from("audit_logs").insert({
    user_id: null,
    event_type: "delete_account",
    resource_id: null,
    metadata: { initiated_via: "self_service" },
  });

  const { error: deleteAuthError } = await supabaseAdmin.auth.admin.deleteUser(auth.userId);
  if (deleteAuthError) {
    console.error("auth deleteUser failed", deleteAuthError.code ?? "unknown");
    return json({ error: "Não foi possível concluir a exclusão. Tente novamente." }, 500);
  }
  return json({ success: true }, 200);
});
