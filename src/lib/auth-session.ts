/**
 * Cache em memória do access_token / sessão atual.
 *
 * Por que existe: o supabase-js JÁ faz auto-refresh em background. Quando vários
 * componentes chamam `supabase.auth.getSession()` ao mesmo tempo (header, chat,
 * upload, biometric toggle, edge invoke), o LockManager interno acaba serializando
 * tudo e — em alguns navegadores desktop — dispara uma cascata de refresh que
 * estoura o rate limit (`429`). Isso fazia o app "logar e cair" repetidamente.
 *
 * Solução: o `useAuth` registra UM listener `onAuthStateChange` e publica aqui
 * a sessão mais recente. Quem precisar do token (edge functions, fetch direto)
 * lê deste cache — sem nunca tocar em `getSession()` de novo.
 */
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

let current: Session | null = null;
let refreshPromise: Promise<Session | null> | null = null;

export function setCurrentSession(sess: Session | null) {
  current = sess;
}

export function getCurrentSession(): Session | null {
  return current;
}

export function getCurrentAccessToken(): string | null {
  return current?.access_token ?? null;
}

/**
 * Token pronto para chamar uma Edge Function (verify_jwt=true).
 *
 * O cache pode guardar um access_token já expirado quando o auto-refresh do
 * supabase-js atrasou (aba suspensa, rede caída, outra aba rotacionou o
 * refresh_token). Enviar esse token é 401 garantido no gateway — era assim
 * que "Sincronizar dados" e o simulado falhavam mesmo com o usuário logado.
 * Se o token expira em menos de 60s (ou `force`), renova uma vez antes.
 * Nunca passa um refresh_token explícito: o supabase-js lê o mais recente do
 * storage; reusar um token já rotacionado por outra aba pode revogar a
 * família inteira de refresh tokens (reuse detection) e derrubar a sessão.
 */
export async function ensureFreshAccessToken(force = false): Promise<string | null> {
  const expiresAtMs = current?.expires_at ? current.expires_at * 1000 : 0;
  const needsRefresh = force || !current?.access_token || expiresAtMs - Date.now() < 60_000;
  if (!needsRefresh) return current?.access_token ?? null;
  try {
    const refreshed = await safeRefreshSession();
    if (refreshed?.access_token) return refreshed.access_token;
  } catch { /* mantém o token atual: quem chama decide pelo status HTTP */ }
  if (!current?.access_token) {
    const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
    if (data.session) setCurrentSession(data.session);
  }
  return current?.access_token ?? null;
}

export async function safeRefreshSession(refreshToken?: string | null): Promise<Session | null> {
  if (refreshPromise) {
    console.log('[AUTH FLOW]', { event: 'refresh_join', timestamp: Date.now(), hasSession: Boolean(current) });
    return refreshPromise;
  }

  console.log('[AUTH FLOW]', {
    event: 'refresh_start',
    timestamp: Date.now(),
    hasRefreshToken: Boolean(refreshToken),
    hasSession: Boolean(current),
  });

  refreshPromise = (async () => {
    const { data, error } = refreshToken
      ? await supabase.auth.refreshSession({ refresh_token: refreshToken })
      : await supabase.auth.refreshSession();

    if (error) {
      console.log('[AUTH FLOW]', {
        event: 'refresh_error',
        timestamp: Date.now(),
        message: error.message,
      });
      throw error;
    }

    const nextSession = data.session ?? null;
    setCurrentSession(nextSession);
    console.log('[AUTH FLOW]', {
      event: 'refresh_success',
      timestamp: Date.now(),
      hasSession: Boolean(nextSession),
      userId: nextSession?.user?.id ?? null,
    });
    return nextSession;
  })().finally(() => {
    console.log('[AUTH FLOW]', { event: 'refresh_settled', timestamp: Date.now(), hasSession: Boolean(current) });
    refreshPromise = null;
  });

  return refreshPromise;
}
