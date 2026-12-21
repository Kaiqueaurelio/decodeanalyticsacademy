// Servidor MCP da Decode Analytics Academy — implementação própria.
//
// Protocolo: MCP sobre HTTP (JSON-RPC 2.0): initialize, ping, tools/list e
// tools/call. Autenticação: Bearer token do Supabase Auth (OAuth do
// projeto); as consultas usam o token do usuário, então a RLS vale como no
// app. Definições das ferramentas: src/lib/mcp/tools (manter em sincronia).
const defineTool = (tool) => tool;
const defineTool2 = defineTool;
const defineTool3 = defineTool;
const defineTool4 = defineTool;
const defineTool5 = defineTool;
const defineTool6 = defineTool;
const defineTool7 = defineTool;
const defineTool8 = defineTool;
const defineMcp = (config) => config;
const auth = { oauth: { issuer: (config) => config } };
// src/lib/mcp/index.ts

// src/lib/mcp/tools/list-apostilas.ts
import { createClient } from "npm:@supabase/supabase-js@^2.102.1";
import { z } from "npm:zod@^4.4.3";
function sb(ctx) {
  return createClient(Deno.env.get("SUPABASE_URL"), (Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY")), {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
var list_apostilas_default = defineTool({
  name: "list_apostilas",
  title: "Listar apostilas",
  description: "Lista apostilas publicadas vis\xEDveis para o usu\xE1rio autenticado, opcionalmente filtradas por disciplina/categoria ou busca textual no t\xEDtulo.",
  inputSchema: {
    search: z.string().optional().describe("Filtro textual no t\xEDtulo."),
    category: z.string().optional().describe("Categoria/disciplina."),
    limit: z.number().int().min(1).max(50).optional().describe("M\xE1ximo de itens (padr\xE3o 20).")
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ search, category, limit }, ctx) => {
    if (!ctx.isAuthenticated()) return { content: [{ type: "text", text: "N\xE3o autenticado" }], isError: true };
    let q = sb(ctx).from("apostilas").select("id,title,category,course,semester,published,updated_at").eq("published", true).order("updated_at", { ascending: false }).limit(limit ?? 20);
    if (search) q = q.ilike("title", `%${search}%`);
    if (category) q = q.eq("category", category);
    const { data, error } = await q;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { items: data ?? [] }
    };
  }
});

// src/lib/mcp/tools/get-apostila.ts
import { createClient as createClient2 } from "npm:@supabase/supabase-js@^2.102.1";
import { z as z2 } from "npm:zod@^4.4.3";
function sb2(ctx) {
  return createClient2(Deno.env.get("SUPABASE_URL"), (Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY")), {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
var get_apostila_default = defineTool2({
  name: "get_apostila",
  title: "Ler apostila",
  description: "Retorna o conte\xFAdo completo (markdown/HTML) e metadados de uma apostila pelo id.",
  inputSchema: {
    id: z2.string().uuid().describe("UUID da apostila.")
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ id }, ctx) => {
    if (!ctx.isAuthenticated()) return { content: [{ type: "text", text: "N\xE3o autenticado" }], isError: true };
    const { data, error } = await sb2(ctx).from("apostilas").select("*").eq("id", id).maybeSingle();
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    if (!data) return { content: [{ type: "text", text: "Apostila n\xE3o encontrada" }], isError: true };
    return {
      content: [{ type: "text", text: `# ${data.title}

${data.content ?? ""}` }],
      structuredContent: { apostila: data }
    };
  }
});

// src/lib/mcp/tools/list-upcoming-exams.ts
import { createClient as createClient3 } from "npm:@supabase/supabase-js@^2.102.1";
import { z as z3 } from "npm:zod@^4.4.3";
function sb3(ctx) {
  return createClient3(Deno.env.get("SUPABASE_URL"), (Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY")), {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
var list_upcoming_exams_default = defineTool3({
  name: "list_upcoming_exams",
  title: "Pr\xF3ximas provas e eventos",
  description: "Lista os pr\xF3ximos eventos do calend\xE1rio acad\xEAmico (provas, entregas, avisos com data) a partir de hoje.",
  inputSchema: {
    days: z3.number().int().min(1).max(180).optional().describe("Janela em dias a partir de hoje (padr\xE3o 30).")
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ days }, ctx) => {
    if (!ctx.isAuthenticated()) return { content: [{ type: "text", text: "N\xE3o autenticado" }], isError: true };
    const today = (/* @__PURE__ */ new Date()).toISOString();
    const end = new Date(Date.now() + (days ?? 30) * 864e5).toISOString();
    const { data, error } = await sb3(ctx).from("calendar_events").select("id,title,subject,event_type,event_date,description").gte("event_date", today).lte("event_date", end).order("event_date", { ascending: true }).limit(50);
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { events: data ?? [] }
    };
  }
});

// src/lib/mcp/tools/list-announcements.ts
import { createClient as createClient4 } from "npm:@supabase/supabase-js@^2.102.1";
import { z as z4 } from "npm:zod@^4.4.3";
function sb4(ctx) {
  return createClient4(Deno.env.get("SUPABASE_URL"), (Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY")), {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
var list_announcements_default = defineTool4({
  name: "list_announcements",
  title: "Avisos recentes",
  description: "Lista os avisos/comunicados mais recentes da plataforma.",
  inputSchema: {
    limit: z4.number().int().min(1).max(30).optional()
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ limit }, ctx) => {
    if (!ctx.isAuthenticated()) return { content: [{ type: "text", text: "N\xE3o autenticado" }], isError: true };
    const { data, error } = await sb4(ctx).from("announcements").select("id,title,category,content,created_at").eq("published", true).order("created_at", { ascending: false }).limit(limit ?? 10);
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { items: data ?? [] }
    };
  }
});

// src/lib/mcp/tools/list-free-courses.ts
import { createClient as createClient5 } from "npm:@supabase/supabase-js@^2.102.1";
function sb5(ctx) {
  return createClient5(Deno.env.get("SUPABASE_URL"), (Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY")), {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
var list_free_courses_default = defineTool5({
  name: "list_free_courses",
  title: "Cursos gratuitos com horas complementares",
  description: "Lista cursos gratuitos ativos cadastrados pelo administrador (com link e carga hor\xE1ria).",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_input, ctx) => {
    if (!ctx.isAuthenticated()) return { content: [{ type: "text", text: "N\xE3o autenticado" }], isError: true };
    const { data, error } = await sb5(ctx).from("free_courses").select("id,title,provider,link_url,workload,area,description,certificate").eq("is_active", true).order("sort_order", { ascending: true }).limit(100);
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { items: data ?? [] }
    };
  }
});

// src/lib/mcp/tools/list-my-flashcards.ts
import { createClient as createClient6 } from "npm:@supabase/supabase-js@^2.102.1";
import { z as z5 } from "npm:zod@^4.4.3";
function sb6(ctx) {
  return createClient6(Deno.env.get("SUPABASE_URL"), (Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY")), {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
var list_my_flashcards_default = defineTool6({
  name: "list_my_flashcards",
  title: "Meus flashcards",
  description: "Lista os flashcards do usu\xE1rio autenticado, opcionalmente filtrando por disciplina.",
  inputSchema: {
    apostila_id: z5.string().uuid().optional(),
    limit: z5.number().int().min(1).max(100).optional()
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ apostila_id, limit }, ctx) => {
    if (!ctx.isAuthenticated()) return { content: [{ type: "text", text: "N\xE3o autenticado" }], isError: true };
    let q = sb6(ctx).from("flashcards").select("id,front,back,apostila_id,difficulty,next_review,created_at").eq("user_id", ctx.getUserId()).order("created_at", { ascending: false }).limit(limit ?? 30);
    if (apostila_id) q = q.eq("apostila_id", apostila_id);
    const { data, error } = await q;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { items: data ?? [] }
    };
  }
});

// src/lib/mcp/tools/create-flashcard.ts
import { createClient as createClient7 } from "npm:@supabase/supabase-js@^2.102.1";
import { z as z6 } from "npm:zod@^4.4.3";
function sb7(ctx) {
  return createClient7(Deno.env.get("SUPABASE_URL"), (Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY")), {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
var create_flashcard_default = defineTool7({
  name: "create_flashcard",
  title: "Criar flashcard",
  description: "Cria um novo flashcard (frente/verso) para o usu\xE1rio autenticado.",
  inputSchema: {
    front: z6.string().trim().min(1),
    back: z6.string().trim().min(1),
    apostila_id: z6.string().uuid().optional()
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  handler: async ({ front, back, apostila_id }, ctx) => {
    if (!ctx.isAuthenticated()) return { content: [{ type: "text", text: "N\xE3o autenticado" }], isError: true };
    const { data, error } = await sb7(ctx).from("flashcards").insert({ user_id: ctx.getUserId(), front, back, apostila_id: apostila_id ?? null }).select().maybeSingle();
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: `Flashcard criado (${data?.id}).` }],
      structuredContent: { flashcard: data }
    };
  }
});

// src/lib/mcp/tools/my-progress.ts
import { createClient as createClient8 } from "npm:@supabase/supabase-js@^2.102.1";
function sb8(ctx) {
  return createClient8(Deno.env.get("SUPABASE_URL"), (Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY")), {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
var my_progress_default = defineTool8({
  name: "my_progress",
  title: "Meu progresso",
  description: "Retorna o resumo de gamifica\xE7\xE3o do usu\xE1rio: XP, n\xEDvel, streak e apostilas conclu\xEDdas.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_input, ctx) => {
    if (!ctx.isAuthenticated()) return { content: [{ type: "text", text: "N\xE3o autenticado" }], isError: true };
    const client = sb8(ctx);
    const uid = ctx.getUserId();
    const [xp, streak, completions] = await Promise.all([
      client.from("user_xp").select("*").eq("user_id", uid).maybeSingle(),
      client.from("study_streaks").select("*").eq("user_id", uid).maybeSingle(),
      client.from("apostila_completions").select("apostila_id", { count: "exact", head: true }).eq("user_id", uid)
    ]);
    const summary = {
      xp: xp.data ?? null,
      streak: streak.data ?? null,
      completed_apostilas: completions.count ?? 0
    };
    return {
      content: [{ type: "text", text: JSON.stringify(summary, null, 2) }],
      structuredContent: summary
    };
  }
});

// src/lib/mcp/index.ts
var projectRef = "wxkkpjpqyrygglbuogsd";
var mcp_default = defineMcp({
  name: "decode-analytics-mcp",
  title: "Decode Analytics Academy",
  version: "0.1.0",
  instructions: "Ferramentas do Decode Analytics Academy: consulte apostilas publicadas, pr\xF3ximas provas, avisos, cursos gratuitos, seus flashcards e progresso. Use `list_apostilas` para descobrir conte\xFAdo, `get_apostila` para ler o material completo, e `create_flashcard` para salvar cards de estudo. Todas as a\xE7\xF5es s\xE3o executadas como o usu\xE1rio autenticado (RLS aplicado).",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated"
  }),
  tools: [
    list_apostilas_default,
    get_apostila_default,
    list_upcoming_exams_default,
    list_announcements_default,
    list_free_courses_default,
    list_my_flashcards_default,
    create_flashcard_default,
    my_progress_default
  ]
});

// ---- Servidor JSON-RPC próprio ----
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_PUBLISHABLE_KEY =
  Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY");

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...extraHeaders },
  });
}
const rpcError = (id, code, message, status = 200) =>
  jsonResponse({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, status);

function toolJsonSchema(tool) {
  const properties = {};
  const required = [];
  for (const [key, schema] of Object.entries(tool.inputSchema ?? {})) {
    try {
      properties[key] = z.toJSONSchema(schema);
    } catch {
      properties[key] = {};
    }
    if (!schema.isOptional?.()) required.push(key);
  }
  return { type: "object", properties, ...(required.length ? { required } : {}) };
}

async function authenticate(req) {
  const header = req.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  const client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return null;
  return {
    isAuthenticated: () => true,
    getToken: () => token,
    getUserId: () => data.user.id,
  };
}

export async function handleMcpRequest(req) {
  const url = new URL(req.url);
  if (url.pathname.includes(".well-known/oauth-protected-resource")) {
    return jsonResponse({
      resource: `${SUPABASE_URL}/functions/v1/mcp`,
      authorization_servers: [`${SUPABASE_URL}/auth/v1`],
      bearer_methods_supported: ["header"],
    });
  }
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers":
          "authorization, content-type, mcp-protocol-version, mcp-session-id",
      },
    });
  }
  if (req.method !== "POST") {
    return rpcError(null, -32600, "Método não suportado; use POST JSON-RPC", 405);
  }
  const ctx = await authenticate(req);
  if (!ctx) {
    return jsonResponse(
      { jsonrpc: "2.0", id: null, error: { code: -32001, message: "Não autenticado" } },
      401,
      {
        "WWW-Authenticate":
          `Bearer resource_metadata="${SUPABASE_URL}/functions/v1/mcp/.well-known/oauth-protected-resource"`,
      },
    );
  }
  let body;
  try {
    body = await req.json();
  } catch {
    return rpcError(null, -32700, "JSON inválido", 400);
  }
  const id = body.id ?? null;
  const method = typeof body.method === "string" ? body.method : "";
  const params = body.params ?? {};
  if (method.startsWith("notifications/")) return new Response(null, { status: 202 });
  switch (method) {
    case "initialize":
      return jsonResponse({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: typeof params.protocolVersion === "string"
            ? params.protocolVersion
            : "2025-03-26",
          capabilities: { tools: {} },
          serverInfo: {
            name: mcp_default.name,
            title: mcp_default.title,
            version: mcp_default.version,
          },
          instructions: mcp_default.instructions,
        },
      });
    case "ping":
      return jsonResponse({ jsonrpc: "2.0", id, result: {} });
    case "tools/list":
      return jsonResponse({
        jsonrpc: "2.0",
        id,
        result: {
          tools: mcp_default.tools.map((tool) => ({
            name: tool.name,
            title: tool.title,
            description: tool.description,
            inputSchema: toolJsonSchema(tool),
            annotations: tool.annotations,
          })),
        },
      });
    case "tools/call": {
      const tool = mcp_default.tools.find((t) => t.name === params.name);
      if (!tool) return rpcError(id, -32602, `Ferramenta desconhecida: ${params.name}`);
      const args = params.arguments ?? {};
      // Validação de entrada com os mesmos schemas zod das ferramentas.
      for (const [key, schema] of Object.entries(tool.inputSchema ?? {})) {
        const parsed = schema.safeParse(args[key]);
        if (!parsed.success) {
          return jsonResponse({
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: `Parâmetro inválido: ${key}` }],
              isError: true,
            },
          });
        }
        if (parsed.data !== undefined) args[key] = parsed.data;
      }
      try {
        const result = await tool.handler(args, ctx);
        return jsonResponse({ jsonrpc: "2.0", id, result });
      } catch (err) {
        return jsonResponse({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: err instanceof Error ? err.message : "Erro interno" }],
            isError: true,
          },
        });
      }
    }
    case "prompts/list":
      return jsonResponse({ jsonrpc: "2.0", id, result: { prompts: [] } });
    case "resources/list":
      return jsonResponse({ jsonrpc: "2.0", id, result: { resources: [] } });
    default:
      return rpcError(id, -32601, `Método desconhecido: ${method}`);
  }
}

if (typeof Deno !== "undefined" && Deno.serve) {
  Deno.serve(handleMcpRequest);
}
