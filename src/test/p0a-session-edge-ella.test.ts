import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = (path: string) => readFileSync(path, 'utf8');

describe('P0-A sessão/papel admin estável', () => {
  const auth = source('src/hooks/useAuth.tsx');

  it('falha transitória de papel não rebaixa admin nem marca roleChecked', () => {
    // Negativo só é definitivo com as duas fontes respondendo sem erro.
    expect(auth).toContain('const negativeDefinitive = !adminRes.error && !adminRoleRes.error && !adminValue;');
    expect(auth).toContain('roleRetryTimerRef.current = window.setTimeout(() => { void checkRoles(userId); }, 10_000);');
  });

  it('SIGNED_IN do mesmo usuário não zera papel resolvido', () => {
    expect(auth).not.toContain("authEvent !== 'SIGNED_IN'");
    expect(auth).toContain('roleResolvedForRef.current !== nextUser.id');
  });

  it('sessão só termina com saída manual; evento nulo tenta recuperar', () => {
    expect(auth).toContain('explicitSignOutRef.current = true;');
    expect(auth).toContain('null_session_ignored_recovering');
    expect(auth).toContain('bootstrap_refresh_error_kept_session');
    expect(auth).not.toContain('boot = null;');
  });

  it('refresh nunca reusa refresh_token explícito (reuse detection entre abas)', () => {
    expect(auth).not.toContain('safeRefreshSession(boot.refresh_token)');
    expect(auth).not.toContain('safeRefreshSession(session.refresh_token)');
  });

  it('eventos duplicados com mesmo token não trocam identidade de user/session', () => {
    expect(auth).toContain('const sameToken = lastAccessTokenRef.current === nextSession.access_token;');
    expect(auth).toContain('if (!sameUser || !sameToken)');
  });
});

describe('P0-A simulado e sincronizar dados (401)', () => {
  it('McpSyncButton virou Atualizar dados honesto, sem prometer MCP', () => {
    const sync = source('src/components/dashboard/McpSyncButton.tsx');
    expect(sync).toContain('Atualizar dados');
    expect(sync).toContain('invalidateQueries');
    expect(sync).not.toContain('/functions/v1/mcp');
    expect(sync).not.toContain("method: 'sync/student-data'");
  });

  it('config: mcp com OAuth próprio sem verify_jwt; simulado/ella com JWT', () => {
    const config = source('supabase/config.toml');
    expect(config).toMatch(/\[functions\.mcp\]\nverify_jwt = false/);
    expect(config).toMatch(/\[functions\.generate-weekly-simulado\]\nverify_jwt = true/);
    expect(config).toMatch(/\[functions\.ella-chat\]\nverify_jwt = true/);
  });

  it('simulado usa CORS compartilhado, JWT explícito e pool respondível', () => {
    const fn = source('supabase/functions/generate-weekly-simulado/index.ts');
    expect(fn).toContain('import { getCorsHeaders } from "../_shared/cors.ts";');
    expect(fn).toContain('userClient.auth.getUser(token)');
    expect(fn).toContain('/^[A-E]$/');
    expect(fn).toContain('ex.options.length >= 2');
    // Erro de consulta não vira mais o 400 enganoso de "sem exercícios".
    expect(fn).toContain('[weekly-simulado] pool error');
  });

  it('cliente do simulado monta sem gabarito e corrige via RPC', () => {
    const page = source('src/pages/SimuladoPage.tsx');
    expect(page).toContain(".select('id, question, options, apostila_id, type, question_type')");
    expect(page).toContain("supabase.rpc('check_exercise_answer'");
    expect(page).not.toContain("supabase.functions.invoke('generate-weekly-simulado'");
  });
});

describe('P0-A Ella latência (só NVIDIA)', () => {
  it('ella-chat faz hedge curto entre modelos em vez de 30s serial', () => {
    const ella = source('supabase/functions/ella-chat/index.ts');
    expect(ella).toContain('MODEL_HEDGE_MS = 2_500');
    expect(ella).toContain('model.includes("glm") ? 8_000 : MODEL_HEADER_TIMEOUT_MS');
    // Nemotron primeiro sempre; GLM é só reserva com teto curto.
    expect(ella.indexOf('nvidia/nemotron-3.5-lightning-30b-a3b'))
      .toBeLessThan(ella.indexOf('z-ai/glm-5.3-flash'));
    expect(ella).not.toContain('generativelanguage.googleapis.com');
  });

  it('ai-provider compartilhado também faz hedge e timeout menor', () => {
    const provider = source('supabase/functions/_shared/ai-provider.ts');
    expect(provider).toContain('HEDGE_MS = 2_500');
    expect(provider.indexOf('nvidia/nemotron-3.5-lightning-30b-a3b'))
      .toBeLessThan(provider.indexOf('z-ai/glm-5.3-flash'));
    expect(provider).toContain('opts?.timeoutMs ?? 30000');
    expect(provider).not.toContain('opts?.timeoutMs ?? 60000');
  });
});
