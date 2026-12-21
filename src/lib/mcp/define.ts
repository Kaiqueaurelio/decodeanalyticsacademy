// Definições próprias do servidor MCP da Academy (sem biblioteca externa).
// As ferramentas em ./tools usam estes tipos; a Edge Function
// supabase/functions/mcp implementa o protocolo JSON-RPC do MCP e executa
// as mesmas consultas com o token do usuário (RLS aplicado).
import type { z } from "zod";

export interface ToolContext {
  isAuthenticated(): boolean;
  getToken(): string;
  getUserId(): string;
}

export interface ToolResult {
  content: Array<{ type: "text"; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export interface McpTool<I = Record<string, unknown>> {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, z.ZodTypeAny>;
  annotations?: Record<string, boolean>;
  handler: (input: I, ctx: ToolContext) => Promise<ToolResult>;
}

export function defineTool<I>(tool: McpTool<I>): McpTool<I> {
  return tool;
}

export const auth = {
  oauth: {
    issuer: (config: { issuer: string; acceptedAudiences: string }) => config,
  },
};

export interface McpServerConfig {
  name: string;
  title: string;
  version: string;
  instructions: string;
  auth: { issuer: string; acceptedAudiences: string };
  tools: McpTool<never>[];
}

export function defineMcp(config: McpServerConfig): McpServerConfig {
  return config;
}
