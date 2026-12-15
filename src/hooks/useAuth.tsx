import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getDeviceFingerprint } from '@/lib/device-fingerprint';
import type { Session, User } from '@supabase/supabase-js';
import { safeRefreshSession, setCurrentSession } from '@/lib/auth-session';
import { toast } from 'sonner';
import { recordAuthEvent } from '@/lib/auth-log';
import { SECURITY_COPY } from '@/lib/security-copy';

const ROLE_CACHE_KEY = 'decode_role_cache';
const LAST_SESSION_MARKER = 'decode_last_session_user';
const ROLE_CHECK_TIMEOUT_MS = 8_000;

type RoleCache = { userId: string; isAdmin: boolean };
export type AuthStatus = 'loading' | 'hydrating' | 'authenticated' | 'unauthenticated';

type AuthCtx = {
  user: User | null;
  session: Session | null;
  isAdmin: boolean;
  isBlocked: boolean;
  loading: boolean;
  status: AuthStatus;
  isSessionHydrated: boolean;
  roleChecked: boolean;
  isRefreshingToken: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<Session | null>;
};

const AuthContext = createContext<AuthCtx | undefined>(undefined);

function readRoleCache(): RoleCache | null {
  try {
    const raw = localStorage.getItem(ROLE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.userId === 'string' && typeof parsed.isAdmin === 'boolean') {
      return parsed;
    }
  } catch { /* best-effort local persistence */ }
  return null;
}

function writeRoleCache(userId: string | null, isAdmin: boolean) {
  try {
    if (!userId) {
      localStorage.removeItem(ROLE_CACHE_KEY);
      return;
    }
    localStorage.setItem(ROLE_CACHE_KEY, JSON.stringify({ userId, isAdmin }));
  } catch { /* best-effort local persistence */ }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [isSessionHydrated, setIsSessionHydrated] = useState(false);
  const [roleChecked, setRoleChecked] = useState(false);
  const [isRefreshingToken, setIsRefreshingToken] = useState(false);

  const mountedRef = useRef(true);
  const bootstrappedRef = useRef(false);
  const lastRoleUserIdRef = useRef<string | null>(null);
  const referralTriedFor = useRef<string | null>(null);

  // Indicação: registra quem convidou assim que há sessão, em qualquer tela.
  useEffect(() => {
    if (!user || referralTriedFor.current === user.id) return;
    let pending: string | null = null;
    try { pending = window.localStorage.getItem('decode-ref-code'); } catch { /* sem storage */ }
    if (!pending) return;
    referralTriedFor.current = user.id;
    (async () => {
      const { error } = await (supabase.rpc as unknown as (
        fn: string, args?: Record<string, unknown>,
      ) => Promise<{ data: unknown; error: unknown }>)('register_referral', { p_code: pending, p_device_hash: await getDeviceFingerprint() });
      if (!error) {
        try { window.localStorage.removeItem('decode-ref-code'); } catch { /* ok */ }
      } else {
        referralTriedFor.current = null;
      }
    })();
  }, [user]);

  const loading = status === 'loading' || status === 'hydrating';

  const logAuthFlow = (event: string, extra: Record<string, unknown> = {}) => {
    // Sempre grava no buffer (usado pelo painel de diagnóstico do admin).
    recordAuthEvent(event, extra);
    if (!import.meta.env.DEV) return;
    console.log('[AUTH FLOW]', {
      event,
      timestamp: Date.now(),
      ...extra,
    });
  };

  const checkRoles = async (userId: string, attempt = 0): Promise<boolean> => {
    try {
      const [adminRes, adminRoleRes, profileRes] = await Promise.race([
        Promise.all([
        supabase.from('user_roles').select('role').eq('user_id', userId).eq('role', 'admin').maybeSingle(),
        // has_role é a fonte de verdade no banco e não depende da política de
        // leitura da tabela user_roles. Mantemos a consulta direta como
        // compatibilidade, mas não deixamos uma falha dela rebaixar um admin.
        supabase.rpc('has_role', { _user_id: userId, _role: 'admin' }),
        supabase.from('profiles').select('is_blocked, email').eq('user_id', userId).maybeSingle(),
        ]),
        new Promise<never>((_, reject) => {
          window.setTimeout(() => reject(new Error('role_check_timeout')), ROLE_CHECK_TIMEOUT_MS);
        }),
      ]);
      // O acesso administrativo é definido exclusivamente por user_roles.
      // account_type é um dado de perfil e não pode autorizar privilégios.
      if ((adminRes.error || adminRoleRes.error || profileRes.error) && attempt < 1) {
        return await new Promise<boolean>((resolve) => {
          setTimeout(() => resolve(checkRoles(userId, attempt + 1)), 500);
        });
      }

      if (!mountedRef.current) return false;

      const adminValue = adminRoleRes.data === true || Boolean(adminRes.data);

      const blockedValue = Boolean((profileRes.data as { is_blocked?: boolean } | null)?.is_blocked);




      setIsAdmin(adminValue);
      setIsBlocked(blockedValue);
      setRoleChecked(true);
      writeRoleCache(userId, adminValue);

      logAuthFlow('role_resolved', {
        userId,
        isAdmin: adminValue,
        isBlocked: blockedValue,
      });

      return adminValue;
    } catch (error) {
      if (!mountedRef.current) return false;
      // Timeout transitório merece uma nova tentativa antes de concluir
      // que o usuário não é admin.
      if (attempt < 1) {
        return await new Promise<boolean>((resolve) => {
          setTimeout(() => resolve(checkRoles(userId, attempt + 1)), 500);
        });
      }
      setRoleChecked(true);
      logAuthFlow('role_resolution_error', {
        userId,
        message: error instanceof Error ? error.message : 'unknown error',
      });
      return false;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    logAuthFlow('provider_init');
    setStatus('hydrating');

    // CORREÇÃO: Removido o removeItem do session_cache que causava logout no PC
    // try {
    //   localStorage.removeItem('decode_session_cache');
    // } catch { /* best-effort local persistence */ }

    const applySession = (nextSession: Session | null, source: 'bootstrap' | 'listener' | 'storage_sync', authEvent?: string) => {
      if (!mountedRef.current) return;

      const nextUser = nextSession?.user ?? null;
      const nextStatus: AuthStatus = nextUser
        ? 'authenticated'
        : bootstrappedRef.current
          ? 'unauthenticated'
          : 'hydrating';

      setCurrentSession(nextSession);
      setSession(nextSession);
      setUser(nextUser);
      setStatus(nextStatus);
      // BUGFIX: quando source === 'bootstrap', bootstrappedRef.current já foi setado
      // para true ANTES de chamar applySession. Forçamos true aqui para garantir
      // que o status 'authenticated' libere o ProtectedRoute sem travar no loading.
      setIsSessionHydrated(true);

      if (nextUser) {
        // Nunca usamos o cache local como autorização. LocalStorage é controlável
        // pelo cliente e uma role antiga não pode liberar uma rota administrativa.
        // A fonte de verdade é o checkRoles() no servidor.
        //
        // O mesmo usuário chega duas vezes na abertura (listener + bootstrap).
        // Na segunda chegada não podemos zerar isAdmin nem marcar roleChecked:
        // isso fazia o ProtectedRoute expulsar o admin de um link direto
        // /admin para o dashboard antes de o checkRoles() terminar.
        const sameUserAlreadyChecking =
          lastRoleUserIdRef.current === nextUser.id && authEvent !== 'SIGNED_IN';
        if (!sameUserAlreadyChecking) {
          setIsAdmin(false);
          setIsBlocked(false);
          setRoleChecked(false);
          lastRoleUserIdRef.current = nextUser.id;
          queueMicrotask(() => {
            void checkRoles(nextUser.id);
          });
        }
      } else {
        lastRoleUserIdRef.current = null;
        setIsAdmin(false);
        setIsBlocked(false);
        setRoleChecked(true);
        writeRoleCache(null, false);
      }

      logAuthFlow('state_change', {
        source,
        authEvent: authEvent ?? null,
        status: nextStatus,
        hasSession: Boolean(nextSession),
        userId: nextUser?.id ?? null,
      });
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((authEvent, nextSession) => {
      applySession(nextSession, 'listener', authEvent);
    });

    void supabase.auth.getSession()
      .then(async ({ data, error }) => {
        if (!mountedRef.current) return;
        bootstrappedRef.current = true;

        if (error) {
          setCurrentSession(null);
          setSession(null);
          setUser(null);
          setStatus('unauthenticated');
          setRoleChecked(true);
          setIsSessionHydrated(true);
          logAuthFlow('bootstrap_error', { message: error.message });
          return;
        }

        // Boot refresh: se a sessão guardada está expirada ou prestes a expirar
        // (<5min), tenta renovar imediatamente usando o refresh_token persistido.
        // Isso mantém o usuário logado mesmo após dias/semanas sem abrir o app,
        // contanto que o refresh_token ainda esteja dentro da janela do servidor.
        let boot = data.session ?? null;
        const hadPreviousSession = (() => {
          try { return Boolean(localStorage.getItem(LAST_SESSION_MARKER)); } catch { return false; }
        })();
        if (boot?.refresh_token) {
          const expiresAt = boot.expires_at ? boot.expires_at * 1000 : 0;
          const msLeft = expiresAt - Date.now();
          if (msLeft < 5 * 60 * 1000) {
            setIsRefreshingToken(true);
            try {
              const refreshed = await safeRefreshSession(boot.refresh_token);
              if (refreshed) boot = refreshed;
            } catch (err) {
              logAuthFlow('bootstrap_refresh_error', {
                message: err instanceof Error ? err.message : 'unknown',
              });
              boot = null;
              try { localStorage.removeItem(LAST_SESSION_MARKER); } catch { /* best-effort local persistence */ }
              if (hadPreviousSession) {
                toast.error(SECURITY_COPY.sessionRefreshTitle, {
                  description: SECURITY_COPY.sessionRefreshDescription,
                });
              }
            } finally {
              setIsRefreshingToken(false);
            }
          }
        }

        if (boot?.user) {
          try { localStorage.setItem(LAST_SESSION_MARKER, boot.user.id); } catch { /* best-effort local persistence */ }
          if (hadPreviousSession) {
            // Sessão restaurada silenciosamente após fechar/reabrir o navegador.
            setTimeout(() => {
              toast.success('Sessão restaurada', {
                description: 'Você continua conectado — bem-vindo(a) de volta.',
                duration: 2500,
              });
            }, 400);
          }
        }

        applySession(boot, 'bootstrap', 'INITIAL_SESSION');
      })
      .catch((error) => {
        if (!mountedRef.current) return;
        bootstrappedRef.current = true;
        setCurrentSession(null);
        setSession(null);
        setUser(null);
        setStatus('unauthenticated');
        setRoleChecked(true);
        setIsSessionHydrated(true);
        logAuthFlow('bootstrap_exception', {
          message: error instanceof Error ? error.message : 'unknown error',
        });
      });

    // Cross-tab sync: quando outra aba faz login/logout, o supabase-js grava
    // no localStorage. Reagimos aqui para refletir imediatamente nesta aba
    // sem precisar de F5.
    const onStorage = (e: StorageEvent) => {
      if (!e.key || !e.key.startsWith('sb-') || !e.key.endsWith('-auth-token')) return;
      supabase.auth.getSession().then(({ data }) => {
        if (!mountedRef.current) return;
        applySession(data.session ?? null, 'storage_sync', 'TOKEN_REFRESHED');
      }).catch(() => { /* best-effort session cleanup */ });
    };
    window.addEventListener('storage', onStorage);


    return () => {
      mountedRef.current = false;
      subscription.unsubscribe();
      window.removeEventListener('storage', onStorage);
      logAuthFlow('provider_cleanup');
    };
  }, []);

  // Keepalive: renova o token proativamente para manter o usuário logado
  // mesmo após dias sem abrir o app. Dispara no retorno de visibilidade,
  // foco da janela e a cada 10 min. Só refresca se o token está perto de expirar.
  useEffect(() => {
    if (!session?.refresh_token) return;

    const maybeRefresh = async () => {
      try {
        const expiresAt = session.expires_at ? session.expires_at * 1000 : 0;
        const msLeft = expiresAt - Date.now();
        if (msLeft > 10 * 60 * 1000) return;
        setIsRefreshingToken(true);
        const refreshed = await safeRefreshSession(session.refresh_token);
        if (!refreshed) throw new Error('refresh_returned_null');
      } catch (err) {
        logAuthFlow('keepalive_refresh_error', {
          message: err instanceof Error ? err.message : 'unknown',
        });
        // Sessão permanente: nunca deslogar sozinho. Se a renovação falhar
        // (rede, servidor), mantém a sessão e tenta de novo no próximo ciclo.
        // Só sai quem clicar em Sair.
        console.warn('[AUTH FLOW] Keepalive refresh failed; session kept.');
      } finally {
        setIsRefreshingToken(false);
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') void maybeRefresh();
    };
    const onFocus = () => void maybeRefresh();

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    const heartbeat = window.setInterval(() => void maybeRefresh(), 10 * 60 * 1000);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      window.clearInterval(heartbeat);
    };
  }, [session?.refresh_token, session?.expires_at]);

  const signIn = async (email: string, password: string) => {
    logAuthFlow('sign_in_attempt', { email });
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error && data?.user) {
      try { localStorage.setItem(LAST_SESSION_MARKER, data.user.id); localStorage.setItem('decode_stay_logged_in', 'true'); } catch { /* best-effort local persistence */ }
    }
    logAuthFlow(error ? 'sign_in_error' : 'sign_in_success', {
      email,
      message: error?.message ?? null,
    });
    return { error: error as Error | null };
  };

  const signUp = async (email: string, password: string) => {
    logAuthFlow('sign_up_attempt', { email });
    const { error } = await supabase.auth.signUp({ email, password });
    logAuthFlow(error ? 'sign_up_error' : 'sign_up_success', {
      email,
      message: error?.message ?? null,
    });
    return { error: error as Error | null };
  };

  const signOut = async () => {
    logAuthFlow('explicit_sign_out_start');
    writeRoleCache(null, false);
    try { localStorage.removeItem(LAST_SESSION_MARKER); } catch { /* best-effort local persistence */ }
    lastRoleUserIdRef.current = null;
    await supabase.auth.signOut();
    logAuthFlow('explicit_sign_out_done');
  };

  const refreshSession = async () => {
    logAuthFlow('refresh_requested', {
      currentStatus: status,
      hasSession: Boolean(session),
    });
    setIsRefreshingToken(true);
    try {
      return await safeRefreshSession();
    } finally {
      setIsRefreshingToken(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        isAdmin,
        isBlocked,
        loading,
        status,
        isSessionHydrated,
        roleChecked,
        isRefreshingToken,
        signIn,
        signUp,
        signOut,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
