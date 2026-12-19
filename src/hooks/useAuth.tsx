import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getDeviceFingerprint } from '@/lib/device-fingerprint';
import type { Session, User } from '@supabase/supabase-js';
import { safeRefreshSession, setCurrentSession } from '@/lib/auth-session';
import { toast } from 'sonner';
import { recordAuthEvent } from '@/lib/auth-log';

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
  // Sessão só termina com saída manual: só o signOut() explícito (nesta aba)
  // autoriza limpar o estado. Evento nulo do supabase-js (refresh que falhou,
  // outra aba rotacionando token, rede) dispara recuperação, não expulsão.
  const explicitSignOutRef = useRef(false);
  const hadAuthenticatedUserRef = useRef<string | null>(null);
  const lastAccessTokenRef = useRef<string | null>(null);
  // Papel só é "resolvido" com resposta definitiva do servidor para este
  // usuário. Falha transitória nunca vira isAdmin=false + roleChecked=true
  // (era isso que expulsava o admin p/ /dashboard e sumia com o botão
  // "Entrar na Administração" até recarregar a página).
  const roleResolvedForRef = useRef<string | null>(null);
  const roleCheckInFlightRef = useRef<{ userId: string; promise: Promise<boolean> } | null>(null);
  const roleRetryTimerRef = useRef<number | null>(null);
  const recoveryInFlightRef = useRef<Promise<void> | null>(null);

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

  const checkRoles = (userId: string): Promise<boolean> => {
    const inFlight = roleCheckInFlightRef.current;
    if (inFlight?.userId === userId) return inFlight.promise;

    const promise = (async (): Promise<boolean> => {
      for (let attempt = 0; attempt < 3; attempt++) {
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
          if (!mountedRef.current || lastRoleUserIdRef.current !== userId) return false;

          // Positivo de qualquer fonte é definitivo. Negativo só é definitivo
          // se as DUAS fontes responderam sem erro: erro de rede/RLS/429 numa
          // delas é transitório e não pode rebaixar um admin já resolvido.
          const adminValue = adminRoleRes.data === true || Boolean(adminRes.data);
          const negativeDefinitive = !adminRes.error && !adminRoleRes.error && !adminValue;
          if (!adminValue && !negativeDefinitive) {
            throw new Error(adminRoleRes.error?.message || adminRes.error?.message || 'role_check_inconclusive');
          }

          setIsAdmin(adminValue);
          if (!profileRes.error) {
            setIsBlocked(Boolean((profileRes.data as { is_blocked?: boolean } | null)?.is_blocked));
          }
          roleResolvedForRef.current = userId;
          setRoleChecked(true);
          writeRoleCache(userId, adminValue);
          logAuthFlow('role_resolved', { userId, isAdmin: adminValue, attempt });
          return adminValue;
        } catch (error) {
          if (!mountedRef.current || lastRoleUserIdRef.current !== userId) return false;
          logAuthFlow('role_resolution_retry', {
            userId,
            attempt,
            message: error instanceof Error ? error.message : 'unknown error',
          });
          if (attempt < 2) {
            await new Promise((resolve) => window.setTimeout(resolve, attempt === 0 ? 500 : 1_500));
          }
        }
      }
      // Transitório persistente: mantém isAdmin/roleChecked como estavam
      // (admin já resolvido continua admin; não resolvido continua
      // "carregando" no guard, sem expulsar) e tenta de novo sozinho.
      if (mountedRef.current && lastRoleUserIdRef.current === userId) {
        if (roleRetryTimerRef.current) window.clearTimeout(roleRetryTimerRef.current);
        roleRetryTimerRef.current = window.setTimeout(() => { void checkRoles(userId); }, 10_000);
      }
      return false;
    })();

    roleCheckInFlightRef.current = { userId, promise };
    void promise.finally(() => {
      if (roleCheckInFlightRef.current?.promise === promise) roleCheckInFlightRef.current = null;
    });
    return promise;
  };

  useEffect(() => {
    mountedRef.current = true;
    logAuthFlow('provider_init');
    setStatus('hydrating');

    // CORREÇÃO: Removido o removeItem do session_cache que causava logout no PC
    // try {
    //   localStorage.removeItem('decode_session_cache');
    // } catch { /* best-effort local persistence */ }

    const clearSessionState = (reason: string) => {
      lastRoleUserIdRef.current = null;
      hadAuthenticatedUserRef.current = null;
      lastAccessTokenRef.current = null;
      roleResolvedForRef.current = null;
      if (roleRetryTimerRef.current) window.clearTimeout(roleRetryTimerRef.current);
      setCurrentSession(null);
      setSession(null);
      setUser(null);
      setIsAdmin(false);
      setIsBlocked(false);
      setRoleChecked(true);
      setStatus('unauthenticated');
      setIsSessionHydrated(true);
      writeRoleCache(null, false);
      logAuthFlow('session_cleared', { reason });
    };

    const hasStoredAuthToken = () => {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key?.startsWith('sb-') && key.endsWith('-auth-token') && localStorage.getItem(key)) return true;
        }
      } catch { /* sem storage */ }
      return false;
    };

    // Sessão nula sem saída manual não expulsa ninguém: tenta recuperar do
    // storage/refresh. Só aceita o fim da sessão se o token sumiu do storage
    // (logout manual em outra aba, ou refresh_token revogado e removido pelo
    // supabase-js) — aí não há mais o que recuperar.
    const recoverSession = (): Promise<void> => {
      if (recoveryInFlightRef.current) return recoveryInFlightRef.current;
      const promise = (async () => {
        try {
          const { data } = await supabase.auth.getSession();
          if (data.session?.user) { applySession(data.session, 'storage_sync', 'TOKEN_REFRESHED'); return; }
          const refreshed = await safeRefreshSession().catch(() => null);
          if (refreshed?.user) { applySession(refreshed, 'storage_sync', 'TOKEN_REFRESHED'); return; }
        } catch { /* segue para a decisão abaixo */ }
        if (!mountedRef.current || explicitSignOutRef.current) return;
        if (!hasStoredAuthToken() || !hadAuthenticatedUserRef.current) {
          // Sem token guardado, ou sem usuário conhecido nesta aba: settle
          // em unauthenticated em vez de travar no loading para sempre.
          clearSessionState('recovery_failed');
        } else {
          // Mantém usuário/papel na tela; keepalive e próxima chamada com
          // token fresco tentam de novo. Sair continua sendo manual.
          logAuthFlow('session_kept_after_failed_recovery', { userId: hadAuthenticatedUserRef.current });
        }
      })();
      recoveryInFlightRef.current = promise;
      void promise.finally(() => {
        if (recoveryInFlightRef.current === promise) recoveryInFlightRef.current = null;
      });
      return promise;
    };

    const applySession = (nextSession: Session | null, source: 'bootstrap' | 'listener' | 'storage_sync', authEvent?: string) => {
      if (!mountedRef.current) return;
      const nextUser = nextSession?.user ?? null;

      if (!nextUser) {
        if (explicitSignOutRef.current || (!hadAuthenticatedUserRef.current && !hasStoredAuthToken())) {
          // Nunca logou nesta aba (ou saiu manualmente): estado limpo.
          if (bootstrappedRef.current || explicitSignOutRef.current || source !== 'listener') {
            clearSessionState(explicitSignOutRef.current ? 'explicit_sign_out' : 'no_session');
          } else {
            setIsSessionHydrated(true);
          }
        } else {
          logAuthFlow('null_session_ignored_recovering', { source, authEvent: authEvent ?? null });
          void recoverSession();
        }
        return;
      }

      explicitSignOutRef.current = false;
      hadAuthenticatedUserRef.current = nextUser.id;
      const sameUser = lastRoleUserIdRef.current === nextUser.id;
      const sameToken = lastAccessTokenRef.current === nextSession.access_token;

      setCurrentSession(nextSession);
      // Eventos duplicados (INITIAL_SESSION + bootstrap + storage_sync +
      // SIGNED_IN reemitido no foco/outra aba) com o mesmo token não podem
      // trocar a identidade de user/session: era isso que recarregava o
      // painel e re-disparava os efeitos dependentes de `user`.
      if (!sameUser || !sameToken) {
        lastAccessTokenRef.current = nextSession.access_token;
        setSession(nextSession);
        setUser(nextUser);
      }
      setStatus('authenticated');
      setIsSessionHydrated(true);

      // Nunca usamos o cache local como autorização. A fonte de verdade é o
      // checkRoles() no servidor. Mas SIGNED_IN do MESMO usuário (foco da
      // aba, outra aba, refresh) não zera papel resolvido — zerar aqui, com
      // uma falha transitória no recheck, expulsava o admin de /admin.
      if (!sameUser) {
        setIsAdmin(false);
        setIsBlocked(false);
        setRoleChecked(false);
        roleResolvedForRef.current = null;
        lastRoleUserIdRef.current = nextUser.id;
        queueMicrotask(() => { void checkRoles(nextUser.id); });
      } else if (roleResolvedForRef.current !== nextUser.id) {
        queueMicrotask(() => { void checkRoles(nextUser.id); });
      }

      logAuthFlow('state_change', {
        source,
        authEvent: authEvent ?? null,
        status: 'authenticated',
        hasSession: true,
        userId: nextUser.id,
        deduped: sameUser && sameToken,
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
          logAuthFlow('bootstrap_error', { message: error.message });
          // Se o listener já entregou uma sessão, um erro transitório do
          // getSession não pode derrubá-la (reload direto em /admin).
          if (!hadAuthenticatedUserRef.current) void recoverSession();
          setIsSessionHydrated(true);
          return;
        }

        // Boot refresh: sessão expirada/prestes a expirar (<5min) renova já.
        // Sem passar refresh_token explícito (outra aba pode ter rotacionado)
        // e, se a renovação falhar, a sessão guardada é MANTIDA — o
        // keepalive/auto-refresh tenta de novo; ninguém é deslogado sozinho.
        let boot = data.session ?? null;
        const hadPreviousSession = (() => {
          try { return Boolean(localStorage.getItem(LAST_SESSION_MARKER)); } catch { return false; }
        })();
        if (boot?.refresh_token) {
          const expiresAt = boot.expires_at ? boot.expires_at * 1000 : 0;
          if (expiresAt - Date.now() < 5 * 60 * 1000) {
            setIsRefreshingToken(true);
            try {
              const refreshed = await safeRefreshSession();
              if (refreshed) boot = refreshed;
            } catch (err) {
              logAuthFlow('bootstrap_refresh_error_kept_session', {
                message: err instanceof Error ? err.message : 'unknown',
              });
            } finally {
              setIsRefreshingToken(false);
            }
          }
        }

        if (boot?.user) {
          try { localStorage.setItem(LAST_SESSION_MARKER, boot.user.id); } catch { /* best-effort local persistence */ }
          if (hadPreviousSession && !hadAuthenticatedUserRef.current) {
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
        logAuthFlow('bootstrap_exception', {
          message: error instanceof Error ? error.message : 'unknown error',
        });
        if (!hadAuthenticatedUserRef.current) void recoverSession();
        setIsSessionHydrated(true);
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
      if (roleRetryTimerRef.current) window.clearTimeout(roleRetryTimerRef.current);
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

    let retryTimer: number | null = null;
    const maybeRefresh = async () => {
      try {
        const expiresAt = session.expires_at ? session.expires_at * 1000 : 0;
        const msLeft = expiresAt - Date.now();
        if (msLeft > 10 * 60 * 1000) return;
        setIsRefreshingToken(true);
        // Sem refresh_token explícito: o guardado no estado pode já ter sido
        // rotacionado por outra aba; reusá-lo dispara reuse detection e
        // revoga a sessão inteira. O supabase-js lê o mais recente do storage.
        const refreshed = await safeRefreshSession();
        if (!refreshed) throw new Error('refresh_returned_null');
      } catch (err) {
        if (retryTimer) window.clearTimeout(retryTimer);
        retryTimer = window.setTimeout(() => void maybeRefresh(), 60_000);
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
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [session?.refresh_token, session?.expires_at]);

  const signIn = async (email: string, password: string) => {
    logAuthFlow('sign_in_attempt', { email });
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error && data?.user) {
      explicitSignOutRef.current = false;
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
    // Única via que autoriza limpar a sessão (ver applySession).
    explicitSignOutRef.current = true;
    writeRoleCache(null, false);
    try { localStorage.removeItem(LAST_SESSION_MARKER); } catch { /* best-effort local persistence */ }
    lastRoleUserIdRef.current = null;
    roleResolvedForRef.current = null;
    if (roleRetryTimerRef.current) window.clearTimeout(roleRetryTimerRef.current);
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
