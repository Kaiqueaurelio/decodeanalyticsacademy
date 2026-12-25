import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '@/integrations/supabase/client';
import { buildRaEmail, isEmailIdentifier, isSpecialIdentifier, isValidEmail, isValidRa, normalizeIdentifier, normalizeRa } from '@/lib/login-identifiers';
import { Button } from '@/components/ui/button';
import { AsyncButton } from '@/components/ui/async-button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ArrowLeft, BookOpen, BarChart3, Shield, AlertTriangle, Lock, Mail, KeyRound } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import logoDark from '@/assets/owl-icon-144.webp';
import { motion, AnimatePresence, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import { motionTokens, type AsyncStatus } from '@/lib/motion';
import { SECURITY_COPY } from '@/lib/security-copy';
import { LoginSlingshot } from '@/components/login/LoginSlingshot';
import { LoginErrorDominoes } from '@/components/login/LoginErrorDominoes';
import { AuthRequestTimeout, fetchAuthResponse } from '@/lib/auth-request';
import { normalizePostLoginDestination } from '@/lib/auth-navigation';
import { isNativeApp, signInWithGoogleNative } from '@/lib/native-app';

export default function LoginPage() {
  // Indicação: guarda o código do link de convite para registrar após o cadastro
  useEffect(() => {
    try {
      const ref = new URLSearchParams(window.location.search).get('ref');
      if (ref) window.localStorage.setItem('decode-ref-code', ref.toUpperCase());
    } catch { /* sem localStorage, segue */ }
  }, []);

  const { signUp, user, loading: authLoading, status, isSessionHydrated } = useAuth();
  const navigate = useNavigate();
  const savedIdentifier = localStorage.getItem('decode_remember_identifier')
    || localStorage.getItem('decode_remember_email')
    || localStorage.getItem('decode_remember_ra')
    || '';
  /** Identificador único: pode ser RA ou e-mail. */
  const [identifier, setIdentifier] = useState(savedIdentifier);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [isForgotRa, setIsForgotRa] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [email, setEmail] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [isReset, setIsReset] = useState(false);

  const looksLikeEmail = isEmailIdentifier;
  const callRaAuth = async (payload: Record<string, unknown>) => {
    // Usa exatamente o mesmo backend do client oficial (evita apontar para um projeto vazio).
    const functionsUrl = `${SUPABASE_URL}/functions/v1/ra-auth`;
    const publishableKey = SUPABASE_PUBLISHABLE_KEY;

    try {
      // 401 e 429 são respostas normais da tela de login. Fazer a requisição
      // diretamente evita que o SDK as registre como erro de runtime da página.
      const { response, body } = await fetchAuthResponse(functionsUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: publishableKey,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        return {
          data: null,
          message: typeof body.error === 'string' ? body.error : SECURITY_COPY.loginErrorDescription,
          code: typeof body.code === 'string' ? body.code : undefined,
          status: response.status,
        };
      }

      return { data: body, message: null as string | null, code: undefined, status: response.status };
    } catch (error) {
      if (error instanceof AuthRequestTimeout) {
        // An uncertain response must not trigger another credential attempt.
        return { data: null, message: error.message, code: 'network_error', status: 408 };
      }
      return {
        data: null,
        message: 'Não foi possível conectar ao serviço de autenticação por RA. Tente novamente em instantes.',
        code: 'network_error',
        status: 0,
      };
    }
  };

  const usingEmail = looksLikeEmail(identifier);
  const [loading, setLoading] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<AsyncStatus>('idle');
  const submitStatusResetRef = useRef<number | null>(null);
  const MAX_LOGIN_ATTEMPTS = 5;
  const [loginAttempts, setLoginAttempts] = useState(0);
  const [isLocked, setIsLocked] = useState(false);
  const [lockoutTimeLeft, setLockoutTimeLeft] = useState(0);

  const [shaking, setShaking] = useState(false);
  const [showLockModal, setShowLockModal] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [awaitingSession, setAwaitingSession] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const runawayDockRef = useRef<HTMLDivElement>(null);
  const runawayButtonRef = useRef<HTMLButtonElement>(null);
  const runawayX = useMotionValue(0);
  const runawayY = useMotionValue(0);
  const runawaySpringX = useSpring(runawayX, { stiffness: 420, damping: 24, mass: 0.55 });
  const runawaySpringY = useSpring(runawayY, { stiffness: 420, damping: 24, mass: 0.55 });
  const TERMS_VERSION = '4.18.1';
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  const authSettling = authLoading || !isSessionHydrated || status === 'loading' || status === 'hydrating';

  const scheduleSubmitStatusReset = (ms: number = motionTokens.duration.success) => {
    if (submitStatusResetRef.current !== null) window.clearTimeout(submitStatusResetRef.current);
    submitStatusResetRef.current = window.setTimeout(() => {
      setSubmitStatus('idle');
      submitStatusResetRef.current = null;
    }, ms);
  };

  const showTransientError = () => {
    setSubmitStatus('error');
    // Dominó do erro dura ~1,55s (1,1s + atrasos); resetar antes cortava a queda no meio.
    scheduleSubmitStatusReset(1600);
  };

  const showTransientSuccess = () => {
    setSubmitStatus('success');
    // Estilingue do sucesso dura ~0,7s; resetar antes cortava o lançamento.
    scheduleSubmitStatusReset(900);
  };

  useEffect(() => {
    return () => {
      if (submitStatusResetRef.current !== null) window.clearTimeout(submitStatusResetRef.current);
    };
  }, []);

  useEffect(() => {
    if (status === 'authenticated') return;

    const params = new URLSearchParams(window.location.search);
    const rawNext = params.get('next');
    if (!rawNext) return;

    const safeNext = normalizePostLoginDestination(rawNext);
    const canonicalLoginUrl = safeNext
      ? `/login?next=${encodeURIComponent(safeNext)}`
      : '/login';
    const currentUrl = `${window.location.pathname}${window.location.search}`;

    if (currentUrl !== canonicalLoginUrl) {
      navigate(canonicalLoginUrl, { replace: true });
    }
  }, [navigate, status]);

  useEffect(() => {
    // Não esperar roleChecked: se a checagem de papel falhar de forma
    // transitória, ela fica pendente com retry e o aluno autenticado
    // ficava preso na tela de login. O destino aqui é sempre área do
    // aluno; a porta da Administração aparece quando o papel resolve.
    if (authSettling || status !== 'authenticated' || !user) return;

    const completeNavigation = () => {
      const params = new URLSearchParams(window.location.search);
      const nextParam = params.get('next');
      const safeNext = normalizePostLoginDestination(nextParam);
      if (safeNext) {
        navigate(safeNext, { replace: true });
        return;
      }
      const lastRoute = localStorage.getItem('decode_last_route');
      const validLastRoute = lastRoute
        && lastRoute.startsWith('/')
        && !lastRoute.startsWith('//')
        && lastRoute !== '/'
        && lastRoute !== '/login'
        && !lastRoute.startsWith('/admin');
      navigate(validLastRoute ? lastRoute : '/dashboard', { replace: true });
    };

    if (submitStatus !== 'success') {
      completeNavigation();
      return;
    }

    const timeout = window.setTimeout(completeNavigation, 850);
    return () => window.clearTimeout(timeout);
  }, [authSettling, status, user, navigate, submitStatus]);

  useEffect(() => {
    if (!awaitingSession || authSettling) return;
    if (status === 'unauthenticated' && !user) setAwaitingSession(false);
  }, [awaitingSession, authSettling, status, user]);

  useEffect(() => {
    if (!awaitingSession) return;
    const timeout = window.setTimeout(() => {
      if (status !== 'authenticated' || !user) {
        setAwaitingSession(false);
        setLoading(false);
        toast.error('A sessão não foi confirmada. Tente entrar novamente.', { duration: 5000 });
      }
    }, 12000);
    return () => window.clearTimeout(timeout);
  }, [awaitingSession, status, user]);

  const triggerShake = () => {
    setShaking(true);
    setTimeout(() => setShaking(false), 500);
  };

  const persistSuccessfulLogin = (id: string) => {
    setLoginAttempts(0);
    if (rememberMe) localStorage.setItem('decode_remember_identifier', id);
    else localStorage.removeItem('decode_remember_identifier');
    localStorage.removeItem('decode_remember_password');
    localStorage.removeItem('decode_remember_email');
    localStorage.removeItem('decode_remember_ra');
    localStorage.removeItem('decode_auth_method');
    setSubmitStatus('success');
    toast.success('Login realizado.');
    setAwaitingSession(true);
  };

  const registerLoginFailure = (usedPseudoEmail: boolean, serverMessage?: string | null) => {
    setSubmitStatus('error');
    showTransientError();
    setAwaitingSession(false);
    const newAttempts = loginAttempts + 1;
    setLoginAttempts(newAttempts);
    triggerShake();
    if (newAttempts >= MAX_LOGIN_ATTEMPTS) {
      setIsLocked(true);
      const lockDuration = 300; // 5 minutos
      setLockoutTimeLeft(lockDuration);
      
      // Persistir falha no log de auditoria e telemetria
      void callRaAuth({ mode: 'log_failure', ra: identifier, reason: 'max_attempts_reached' });
      void supabase.from('system_telemetry').insert({
        event_type: 'login_lockout',
        payload: { identifier: identifier.substring(0, 3) + '...', reason: 'max_attempts_reached' },
        user_id: null
      });


      
      toast.error('Muitas tentativas inválidas. Conta bloqueada temporariamente.');
      
      // Iniciar timer de desbloqueio visual
      const timer = setInterval(() => {
        setLockoutTimeLeft(prev => {
          if (prev <= 1) {
            clearInterval(timer);
            setIsLocked(false);
            setLoginAttempts(0);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      const fallbackMessage = usedPseudoEmail
        ? `RA não encontrado ou senha incorreta. Tentativa ${newAttempts} de ${MAX_LOGIN_ATTEMPTS}.`
        : `RA/e-mail ou senha incorretos. Tentativa ${newAttempts} de ${MAX_LOGIN_ATTEMPTS}.`;
      
      // Se a falha for credencial inválida ou 401, mostramos a mensagem de tentativa.
      // Se for outro erro, apenas mostramos a mensagem sem sugerir erro de senha.
      const safeServerMessage = serverMessage && serverMessage !== SECURITY_COPY.loginErrorDescription
        ? serverMessage
        : fallbackMessage;
        
      toast.error(safeServerMessage, {
        icon: <AlertTriangle className="h-4 w-4 text-[#8fd0e8]" />,
        duration: 5000,
      });
    }
  };

  const registerNetworkFailure = (message: string) => {
    setSubmitStatus('error');
    showTransientError();
    setAwaitingSession(false);
    triggerShake();
    
    toast.error(message, {
      icon: <AlertTriangle className="h-4 w-4 text-[#8fd0e8]" />,
      duration: 6000,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitStatus('loading');
    if (!agreedToTerms) {
      showTransientError();
      toast.error('Você precisa aceitar os Termos de Uso e a Política de Privacidade.');
      return;
    }
    if (isLocked) {
      setSubmitStatus('disabled');
      setShowLockModal(true);
      return;
    }

    const id = normalizeIdentifier(identifier);
    if (!id) { 
      showTransientError(); 
      toast.error('Informe seu RA ou e-mail.'); 
      return; 
    }
    
    if (!password) {
      showTransientError();
      toast.error('Informe sua senha.');
      return;
    }
    if (isSignUp && password !== confirmPassword) {
      showTransientError();
      toast.error('A confirmação de senha não confere.');
      return;
    }

    const isEmail = looksLikeEmail(id);
    const isSpecial = isSpecialIdentifier(id);

    if (isEmail && !isValidEmail(id)) {
      showTransientError();
      toast.error('Informe um e-mail válido, como aluno@exemplo.com.');
      return;
    }
    if (!isEmail && !isValidRa(id) && !isSpecial) {
      showTransientError();
      toast.error('Use um e-mail válido ou seu RA. Se o erro persistir, procure a secretaria para validar seu vínculo.', { duration: 6000 });
      return;
    }

    setLoading(true);
    const normalizedRa = normalizeRa(id);
    const effectiveEmail = isEmail ? id.toLowerCase() : isSpecial ? id.toLowerCase() : buildRaEmail(normalizedRa);
    
    // Identificador para o processamento da Edge Function:
    // Para administradores conhecidos e emails, usamos o email normalizado.
    // Para RAs padrão, usamos o formato numérico/alfanumérico limpo.
    const identifierForAuth = (isSpecial || isEmail) ? id.toLowerCase().trim() : normalizedRa;

    if (isSignUp) {
      if (!isEmail) {
        const { data, message, code } = await callRaAuth({ mode: 'signup', ra: normalizedRa, password });
        setLoading(false);
        if (!data?.created) {
          showTransientError();
          toast.error(code === 'already_registered' ? 'Este RA já está cadastrado. Faça login.' : (message || 'Não foi possível criar sua conta agora.'));
          if (code === 'already_registered') setIsSignUp(false);
          return;
        }
        if (data?.session?.access_token) {
          const { error: setErr } = await supabase.auth.setSession({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
          if (!setErr) {
            showTransientSuccess();
            toast.success('Conta criada e acesso liberado.');
            navigate('/dashboard');
            return;
          }
        }
        showTransientSuccess();
        toast.success('Conta criada. Faça login com seu RA.');
        setIsSignUp(false);
        return;
      }

      const { error } = await signUp(effectiveEmail, password);
      setLoading(false);
      if (error) {
        showTransientError();
        toast.error(error.message);
      } else {
        showTransientSuccess();
        toast.success('Conta criada. Verifique seu e-mail para ativar.');
        setUnverifiedEmail(true);
        setIsSignUp(false);
      }
      return;
    }

    // Todos os logins tentam primeiro a Edge Function, que aplica o rate limit
    // persistente e resolve o e-mail sem expor o mapeamento ao cliente.
    let authResult = await callRaAuth({ mode: 'signin', ra: identifierForAuth.trim(), password });

    // Se a função estiver temporariamente inacessível ou rejeitar um RA que já
    // existe no Auth, tentamos o mesmo login diretamente no projeto ativo.
    // A senha continua sendo validada pelo Supabase; HTTP 429 nunca faz fallback.
    // HTTP 429 nunca usa fallback: o bloqueio persistente deve ser respeitado.
    const canUseDirectAuthFallback =
      !authResult.data?.session &&
      authResult.status !== 429 &&
      (authResult.status === 503 ||
        authResult.status === 408 ||
        authResult.status === 0);

    if (canUseDirectAuthFallback) {
      const fallbackEmail = isEmail
        ? id.toLowerCase()
        : normalizedRa === 'G802144'
          ? 'decoanalytics@outlook.com.br'
          : effectiveEmail;
      const { data: fallbackData, error: fallbackError } = await supabase.auth.signInWithPassword({
        email: fallbackEmail,
        password,
      });
      if (!fallbackError && fallbackData.session) {
        authResult = {
          data: { session: fallbackData.session },
          message: null,
          code: undefined,
          status: 200,
        };
      } else if (fallbackError && /failed to fetch|network|load failed/i.test(fallbackError.message)) {
        authResult = {
          data: null,
          message: 'Não foi possível conectar ao serviço de autenticação. Verifique sua conexão e tente novamente.',
          code: 'network_error',
          status: 0,
        };
      } else if (fallbackError) {
        authResult = {
          data: null,
          message: SECURITY_COPY.loginErrorDescription,
          code: 'invalid_credentials',
          status: 401,
        };
      }
    }

    const { data, message, code, status: authStatus } = authResult;
    if (!data?.session) {
      setLoading(false);
      setAwaitingSession(false);
      if (authStatus === 429) {
        setIsLocked(true);
        setShowLockModal(true);
        toast.error(message || 'Muitas tentativas. Tente novamente mais tarde.');
        return;
      }
      if (code === 'email_not_confirmed') {
        setUnverifiedEmail(true);
        setEmail(effectiveEmail);
        toast.error('Verifique seu e-mail antes de acessar.');
        return;
      }
      if (code === 'network_error' || authStatus === 0) {
        registerNetworkFailure(message || 'Não foi possível conectar ao serviço de autenticação. Tente novamente.');
        return;
      }
      registerLoginFailure(isEmail ? false : true, message);
      return;
    }
    const { error: sessionError } = await supabase.auth.setSession({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
    if (sessionError) {
      setLoading(false);
      setAwaitingSession(false);
      toast.error('Não foi possível confirmar sua sessão. Tente novamente.');
      return;
    }
    try {
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      if (currentUser) await supabase.from('compliance_logs').insert({ user_id: currentUser.id, terms_version: TERMS_VERSION, privacy_version: TERMS_VERSION });
    } catch (err) { console.error('Falha ao logar compliance:', err); }
    setLoading(false);
    persistSuccessfulLogin(identifierForAuth);
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitStatus('loading');
    const id = normalizeIdentifier(email);
    if (!id) { showTransientError(); toast.error('Digite seu RA ou e-mail'); return; }
    const isEmail = looksLikeEmail(id);
    if (isEmail && !isValidEmail(id)) { showTransientError(); toast.error('Informe um e-mail válido.'); return; }
    if (!isEmail && !isValidRa(id)) { showTransientError(); toast.error('Use um e-mail válido ou seu RA.'); return; }

    setLoading(true);
    const finish = () => {
      showTransientSuccess();
      toast.success('Se o cadastro existir, enviamos o e-mail de recuperação.');
      setIsReset(false);
      setIsLocked(false);
      setLoginAttempts(0);
      setShowLockModal(false);
    };

    try {
      // Centraliza RA e e-mail na Edge Function para evitar chamadas duplicadas
      // ao endpoint de recuperação do Auth e aplicar o mesmo rate limit.
      const { data, message, status, code } = await callRaAuth({
        mode: 'reset',
        ra: isEmail ? id.toLowerCase() : normalizeRa(id),
        redirectTo: `${window.location.origin}/reset-password`,
      });
      setLoading(false);
      if (status === 429 || code === 'email_rate_limit_exceeded') {
        showTransientError();
        toast.error(message ?? 'O limite de e-mails foi atingido. Aguarde alguns minutos antes de tentar novamente.');
        return;
      }
      if (!data) {
        showTransientError();
        toast.error(message ?? 'Não consegui enviar a recuperação agora. Tente novamente.');
        return;
      }
      finish();
    } catch {
      setLoading(false);
      showTransientError();
      toast.error('Falha de rede ao enviar a recuperação. Verifique sua conexão.');
    }
  };

  const filledLoginFields = Number(Boolean(normalizeIdentifier(identifier))) + Number(Boolean(password));
  // Estilingue da senha: cada caractere puxa o elástico (no cadastro vale
  // o campo de senha mais preenchido). Nome/foto do cartão vêm da sessão
  // real após o sucesso; sem sessão, o cartão mostra a Academy.
  const slingshotPasswordLength = isSignUp
    ? Math.max(password.length, confirmPassword.length)
    : password.length;
  const profileMetadata = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const profileName = [profileMetadata.full_name, profileMetadata.name]
    .find((value): value is string => typeof value === 'string' && value.trim().length > 0);
  const profilePhotoCandidate = [profileMetadata.avatar_url, profileMetadata.picture]
    .find((value): value is string => typeof value === 'string' && value.startsWith('https://'));
  const profilePhotoUrl = profilePhotoCandidate;
  const loginHint = filledLoginFields === 0
    ? 'Preencha RA/e-mail e senha para entrar.'
    : filledLoginFields === 1
      ? 'Falta preencher um campo.'
      : 'Tudo preenchido. Toque em Entrar.';

  // “Catch the Button” adaptado: o botão foge do cursor/toque só enquanto
  // faltar RA/e-mail ou senha. Preencheu os dois, ele assenta no centro e
  // o cartão acende. Teclado/leitor de tela nunca são impedidos: o botão
  // continua focável, Enter envia e o aviso diz o que falta. Com
  // prefers-reduced-motion não há fuga.
  const runawayReducedMotion = useReducedMotion();
  const loginFieldsComplete = filledLoginFields === 2;
  const runawayStrength = !loginFieldsComplete && !runawayReducedMotion && !isLocked && !loading && submitStatus === 'idle' ? 1 : 0;
  const loginButtonStatus: AsyncStatus = isLocked
    ? 'disabled'
    : submitStatus === 'success'
      ? 'success'
      : awaitingSession
        ? 'loading'
        : submitStatus;

  const evadeFromPointer = (clientX: number, clientY: number, pointerType: string) => {
    if (runawayStrength === 0) return;
    const dock = runawayDockRef.current;
    const button = runawayButtonRef.current;
    if (!dock || !button) return;

    const dockRect = dock.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    const cursorX = clientX - dockRect.left;
    const cursorY = clientY - dockRect.top;
    const buttonCenterX = dockRect.width / 2 + runawayX.get();
    const buttonCenterY = dockRect.height / 2 + runawayY.get();
    const distanceX = cursorX - buttonCenterX;
    const distanceY = cursorY - buttonCenterY;
    const distance = Math.hypot(distanceX, distanceY) || 1;
    const triggerDistance = Math.max(108, buttonRect.width * 0.78);

    if (distance > triggerDistance) return;

    const now = performance.now();
    const angle = Math.atan2(distanceY, distanceX) + Math.PI + Math.sin(now / 75) * 0.32;
    // No toque a fuga é curta e sempre dentro do cartão; no mouse, maior.
    const maxPush = pointerType === 'touch' ? 64 : 118;
    const push = Math.min(maxPush, Math.max(40, triggerDistance - distance + 34)) * runawayStrength;
    const maxX = Math.max(0, (dockRect.width - buttonRect.width) / 2 - 10);
    const maxY = Math.max(0, (dockRect.height - buttonRect.height) / 2 - 8);
    const targetX = Math.max(-maxX, Math.min(maxX, Math.cos(angle) * push));
    const targetY = Math.max(-maxY, Math.min(maxY, Math.sin(angle) * push * 0.72));

    runawayX.set(targetX);
    runawayY.set(targetY);
  };

  const handleRunawayPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    evadeFromPointer(event.clientX, event.clientY, event.pointerType);
  };

  const handleRunawayPointerEnter = (event: React.PointerEvent<HTMLButtonElement>) => {
    evadeFromPointer(event.clientX, event.clientY, event.pointerType);
  };

  const resetRunawayOffset = () => {
    if (runawayStrength === 0) {
      runawayX.set(0);
      runawayY.set(0);
    }
  };

  // Foco por teclado/leitor de tela sempre assenta o botão no centro.
  const settleRunawayOnFocus = () => {
    runawayX.set(0);
    runawayY.set(0);
  };

  useEffect(() => {
    if (runawayStrength === 0) {
      runawayX.set(0);
      runawayY.set(0);
    }
  }, [runawayStrength, runawayX, runawayY]);

  // Login líquido: alternar Entrar/Criar conta desliza os painéis e leva o
  // foco ao título do formulário (teclado e leitor de tela acompanham a troca).
  const formTitleRef = useRef<HTMLHeadingElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const focusFormTitle = () => {
    window.requestAnimationFrame(() => {
      formTitleRef.current?.focus({ preventScroll: true });
    });
  };
  const toggleAuthMode = (nextIsSignUp: boolean) => {
    setIsSignUp(nextIsSignUp);
    setUnverifiedEmail(false);
    setLoginAttempts(0);
    focusFormTitle();
  };
  const backToLogin = () => {
    setIsReset(false);
    setIsForgotRa(false);
    focusFormTitle();
  };

  // Painel de boas-vindas: convida para o outro modo (Entrar ↔ Criar conta).
  // Em recuperação ele vira o caminho de volta, sem esconder o formulário.
  const welcome = isForgotRa
    ? {
        title: 'Encontrar meu RA',
        phrase: 'Seu Registro Acadêmico está no comprovante de matrícula. Se não encontrar, o suporte da Academy ajuda você a recuperar.',
        actionLabel: 'Voltar ao login',
        actionAriaLabel: 'Voltar para a tela de entrar',
        onAction: () => backToLogin(),
      }
    : isReset
      ? {
          title: 'Recuperar acesso',
          phrase: 'Informe seu RA ou e-mail ao lado e enviamos as instruções para você voltar a estudar.',
          actionLabel: 'Voltar ao login',
          actionAriaLabel: 'Voltar para a tela de entrar',
          onAction: () => backToLogin(),
        }
      : isSignUp
        ? {
            title: 'Bem-vindo de volta',
            phrase: 'Suas apostilas, seu progresso e seus simulados continuam aqui, do ponto onde você parou.',
            actionLabel: 'Entrar',
            actionAriaLabel: 'Alternar para entrar na sua conta',
            onAction: () => toggleAuthMode(false),
          }
        : {
            title: 'Olá, novo aluno',
            phrase: 'Crie sua conta e comece a estudar com apostilas, exercícios e simulados da Decode Analytics Academy.',
            actionLabel: 'Criar conta',
            actionAriaLabel: 'Alternar para criar uma conta',
            onAction: () => toggleAuthMode(true),
          };
  const welcomeKey = isForgotRa ? 'forgot-ra' : isReset ? 'reset' : isSignUp ? 'sign-up' : 'sign-in';

  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#081426] text-[#eef4fb] selection:bg-[#5fb6d9]/30">
      {submitStatus === 'error' && <LoginErrorDominoes />}
      <div role="status" aria-live="polite" className="sr-only">
        {submitStatus === 'success' ? 'Login realizado.' : submitStatus === 'error' ? 'Não foi possível entrar. Verifique os dados e tente novamente.' : ''}
      </div>
      {/* Formas abstratas sólidas na paleta azul-marinho da Academy */}
      <div aria-hidden="true" className="pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full bg-[#0d2142]" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 -right-32 h-[28rem] w-[28rem] rounded-full bg-[#0b1c38]" />
      <div aria-hidden="true" className="pointer-events-none absolute right-[12%] top-16 hidden h-24 w-24 rounded-full border-[14px] border-[#123058] lg:block" />

      <main className="relative mx-auto flex min-h-dvh w-full max-w-[1120px] flex-col px-4 py-4 sm:px-6 lg:px-8">
        <header className="flex items-center justify-between gap-3 border-b border-white/10 pb-4 text-[10px] font-medium uppercase tracking-[0.22em] text-white/45">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" onClick={() => navigate('/')} className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-white/70 transition hover:border-[#5fb6d9]/60 hover:text-[#8fd0e8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5fb6d9]/60 active:scale-[0.98]">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Voltar
            </button>
            <span className="hidden truncate sm:inline">DECODE ANALYTICS ACADEMY / ACESSO</span>
          </div>
          <span className="hidden shrink-0 items-center gap-2 sm:flex"><span className="h-1.5 w-1.5 rounded-full bg-[#5fb6d9]" /> ACESSO SEGURO</span>
        </header>

        <div className="flex flex-1 flex-col justify-center py-6 lg:py-10">
          {/*
            Login líquido: no desktop o painel de boas-vindas desliza para o
            outro lado (transform + raio da borda interna, 620ms) e o
            formulário desliza em sentido contrário, trocando de metade.
            No celular os painéis empilham (boas-vindas em cima) e só o
            conteúdo troca com deslize vertical curto. Com
            prefers-reduced-motion não há deslize: troca direta.
          */}
          <div className={`relative flex flex-col overflow-hidden rounded-[28px] border bg-[#0d1f3c] transition-[border-color,box-shadow] duration-500 motion-reduce:transition-none lg:grid lg:grid-cols-2 ${loginFieldsComplete && !isReset && !isForgotRa ? 'border-[#5fb6d9]/60 shadow-[0_24px_80px_rgba(0,0,0,0.45),0_0_36px_rgba(95,182,217,0.22)]' : 'border-white/10 shadow-[0_24px_80px_rgba(0,0,0,0.45)]'}`}>
            <section
              aria-labelledby="login-form-title"
              className={`relative order-2 min-w-0 transition-transform duration-[620ms] ease-[cubic-bezier(0.65,0,0.25,1)] motion-reduce:transition-none lg:order-none ${isSignUp && !isReset && !isForgotRa ? 'lg:translate-x-full' : 'lg:translate-x-0'}`}
            >
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.4 }}
                className="space-y-6 p-5 sm:p-8 lg:p-10"
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl ring-1 ring-white/15"><img src={logoDark} alt="" className="h-full w-full object-cover" /></div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#8fd0e8]">Área do aluno</p>
                    <h2 id="login-form-title" ref={formTitleRef} tabIndex={-1} className="mt-1 text-2xl font-bold tracking-tight text-white outline-none">{isReset ? 'Recuperar acesso' : isForgotRa ? 'Encontrar meu RA' : isSignUp ? 'Criar conta' : isLocked ? 'Conta bloqueada' : 'Entrar'}</h2>
                    <p className="mt-1 text-sm leading-relaxed text-white/50">
                      {isReset ? 'Informe seu RA ou e-mail para receber as instruções.' : isForgotRa ? 'Fale com o suporte da plataforma para recuperar seu RA.' : isSignUp ? 'Crie seu acesso para começar a estudar.' : isLocked ? 'Redefina sua senha para desbloquear o acesso.' : 'Bem-vindo(a) de volta. Seus estudos continuam aqui.'}
                    </p>
                  </div>
                </div>

                {isForgotRa ? (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-[#5fb6d9]/25 bg-[#5fb6d9]/[0.07] p-4 text-sm leading-relaxed text-white/70">Caso tenha esquecido seu Registro Acadêmico (RA), consulte seu comprovante de matrícula ou fale com o suporte.</div>
                    <Button className="min-h-11 w-full gap-2 whitespace-normal bg-[#1f7ea6] text-white transition hover:bg-[#278fb8] active:scale-[0.98]" onClick={() => window.location.href = 'mailto:decodeanalytics@outlook.com.br?subject=Recuperação de RA - Decode Academy'}><Shield className="h-4 w-4 shrink-0" aria-hidden="true" /> Falar com Suporte Decode</Button>
                    <button type="button" onClick={() => setIsForgotRa(false)} className="min-h-11 w-full text-center text-sm text-white/50 transition hover:text-[#8fd0e8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5fb6d9]/60">Voltar ao login</button>
                  </div>
                ) : isReset ? (
                  <form onSubmit={handleResetPassword} className="space-y-5">
                    <div className="space-y-2"><Label htmlFor="resetEmail" className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/50">RA ou e-mail</Label><div className="relative"><Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" aria-hidden="true" /><Input id="resetEmail" name="resetEmail" type="text" autoComplete="username" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="send" required value={email} onChange={e => setEmail(e.target.value)} placeholder="Seu RA ou seu e-mail" className="min-h-12 border-white/12 bg-[#0a1830] pl-11 text-white transition-colors placeholder:text-white/25 hover:border-white/25 focus-visible:border-[#5fb6d9] focus-visible:ring-[#5fb6d9]/25" /></div></div>
                    <AsyncButton
                      type="submit"
                      status={submitStatus}
                      idleLabel="Enviar link"
                      loadingLabel="Enviando…"
                      successLabel="Enviado"
                      errorLabel="Tentar novamente"
                      className="min-h-12 w-full rounded-full bg-[#1f7ea6] font-semibold text-white transition hover:bg-[#278fb8] active:scale-[0.98]"
                    />
                    <button type="button" onClick={() => setIsReset(false)} className="min-h-10 w-full text-center text-sm text-white/50 transition hover:text-[#8fd0e8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5fb6d9]/60">Voltar ao login</button>
                  </form>
                ) : (
                  <>
                    <form onSubmit={handleSubmit} className="space-y-5">
                      <div className="space-y-2"><div className="flex items-center justify-between gap-2"><Label htmlFor="identifier" className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/50">RA ou e-mail</Label>{!isSignUp && <button type="button" onClick={() => setIsForgotRa(true)} className="min-h-9 shrink-0 text-[11px] font-medium text-[#8fd0e8] transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5fb6d9]/60">Esqueci meu RA</button>}</div><div className="relative"><Mail className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${usingEmail ? 'text-[#8fd0e8]' : 'text-white/35'}`} aria-hidden="true" /><Input id="identifier" name="identifier" type="text" inputMode="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" required value={identifier} onChange={(e) => { setIdentifier(normalizeIdentifier(e.target.value)); setUnverifiedEmail(false); }} placeholder="Seu RA ou seu e-mail" maxLength={120} className="min-h-12 border-white/12 bg-[#0a1830] pl-11 text-white transition-colors placeholder:text-white/25 hover:border-white/25 focus-visible:border-[#5fb6d9] focus-visible:ring-[#5fb6d9]/25" /></div><p className="text-[11px] text-white/40">{usingEmail ? 'E-mail detectado. Login com verificação por e-mail.' : identifier.length > 0 ? 'RA detectado. Login direto.' : 'Digite seu RA ou seu e-mail cadastrado.'}</p></div>
                      <div className="space-y-2"><Label htmlFor="password" className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/50">Senha</Label><div className={`relative ${shaking ? 'animate-shake' : ''}`}><KeyRound className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-white/35" aria-hidden="true" /><PasswordInput ref={passwordRef} id="password" name="password" autoComplete={isSignUp ? "new-password" : "current-password"} enterKeyHint={isSignUp ? "next" : "go"} required value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" className={`min-h-12 border-white/12 bg-[#0a1830] pl-11 pr-12 text-white transition-colors placeholder:text-white/25 hover:border-white/25 focus-visible:border-[#5fb6d9] focus-visible:ring-[#5fb6d9]/25 ${loginAttempts > 0 ? 'border-red-400/70 focus-visible:ring-red-400/25' : ''}`} toggleClassName="text-white/35 transition hover:text-[#8fd0e8]" /></div><AnimatePresence>{loginAttempts > 0 && !isLocked && <motion.p key="login-attempts" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-1 text-[11px] text-red-300"><AlertTriangle className="h-3 w-3" aria-hidden="true" /> Tentativa {loginAttempts} de {MAX_LOGIN_ATTEMPTS}</motion.p>}</AnimatePresence></div>

                      {isSignUp && <div className="space-y-2"><Label htmlFor="confirmPassword" className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/50">Confirmar senha</Label><PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" enterKeyHint="go" required value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="••••••••" className="min-h-12 border-white/12 bg-[#0a1830] text-white transition-colors placeholder:text-white/25 hover:border-white/25 focus-visible:border-[#5fb6d9] focus-visible:ring-[#5fb6d9]/25" toggleClassName="text-white/35 transition hover:text-[#8fd0e8]" /></div>}
                      <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3"><Checkbox id="terms" aria-label="Aceitar os Termos de Uso e a Política de Privacidade" checked={agreedToTerms} onCheckedChange={(v) => { const accepted = !!v; setAgreedToTerms(accepted); if (accepted) localStorage.setItem(`decode_terms_accepted_${TERMS_VERSION}`, 'true'); else localStorage.removeItem(`decode_terms_accepted_${TERMS_VERSION}`); }} className="mt-0.5 h-4 w-4 shrink-0 !min-h-4 border-white/50 bg-[#0a1830] data-[state=unchecked]:bg-[#0a1830] data-[state=checked]:border-[#1f7ea6] data-[state=checked]:bg-[#1f7ea6] data-[state=checked]:text-white" /><Label htmlFor="terms" className="cursor-pointer select-none text-[11px] leading-relaxed text-white/50">Eu li e concordo com os <button type="button" onClick={() => navigate('/terms')} className="text-[#8fd0e8] underline-offset-2 transition hover:text-white hover:underline">Termos de Uso</button> e a <button type="button" onClick={() => navigate('/transparency')} className="text-[#8fd0e8] underline-offset-2 transition hover:text-white hover:underline">Política de Privacidade</button>.</Label></div>

                      <div className="space-y-3"><div className="flex items-center justify-between gap-2 text-[11px] text-white/40"><span id="login-fields-hint">{loginHint}</span><span className="shrink-0 font-semibold text-[#8fd0e8]">{filledLoginFields}/2</span></div><div className="h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#5fb6d9] transition-all duration-500 motion-reduce:transition-none" style={{ width: `${filledLoginFields * 50}%` }} /></div></div>

                      <LoginSlingshot status={submitStatus} passwordLength={slingshotPasswordLength} profileName={profileName} profilePhotoUrl={profilePhotoUrl} />

                      {unverifiedEmail && !isSignUp ? <AsyncButton type="submit" status={loginButtonStatus} idleLabel="Entrar" loadingLabel="Entrando…" successLabel="Sucesso" errorLabel="Tentar novamente" className="min-h-12 w-full rounded-full bg-[#1f7ea6] font-semibold text-white transition hover:bg-[#278fb8] active:scale-[0.98]" /> : (
                        <div ref={runawayDockRef} data-login-complete={loginFieldsComplete} onPointerMove={handleRunawayPointerMove} onPointerLeave={resetRunawayOffset} className={`relative flex min-h-[84px] items-center justify-center overflow-hidden rounded-full border px-3 transition-[border-color,box-shadow,background-color] duration-500 motion-reduce:transition-none ${loginFieldsComplete ? 'border-[#5fb6d9]/70 bg-[#0d2a47]/80 shadow-[0_0_0_1px_rgba(95,182,217,0.35),0_0_28px_rgba(95,182,217,0.28)]' : 'border-white/[0.07] bg-[#0a1830]/70'}`}>
                          <div className="pointer-events-none absolute inset-x-8 top-1/2 h-px -translate-y-1/2 bg-gradient-to-r from-transparent via-[#5fb6d9]/25 to-transparent" />
                          <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-12 w-[7.5rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[#5fb6d9]/30" />
                          <motion.div style={{ x: runawaySpringX, y: runawaySpringY }} className="flex w-full justify-center">
                                                      <AsyncButton ref={runawayButtonRef} type="submit" disabled={authSettling || loading} aria-describedby="login-fields-hint" onFocus={settleRunawayOnFocus} onPointerEnter={handleRunawayPointerEnter} onPointerDown={handleRunawayPointerEnter} status={loginButtonStatus} idleLabel={isLocked ? <><Lock className="mr-1 h-4 w-4" /> Bloqueada</> : isSignUp ? 'Criar conta' : 'Entrar'} loadingLabel={isSignUp ? 'Criando…' : 'Entrando…'} successLabel={isSignUp ? 'Conta criada' : 'Sucesso'} errorLabel="Tentar novamente" className="relative z-10 min-h-12 w-auto min-w-[150px] max-w-full rounded-full border border-[#278fb8] bg-[#1f7ea6] px-8 font-semibold text-white transition hover:bg-[#278fb8] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed" aria-label="Entrar no Decode Analytics Academy" />

                          </motion.div>
                        </div>
                      )}

                      <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-white/40"><Shield className="h-3.5 w-3.5 shrink-0 text-[#8fd0e8]" aria-hidden="true" /> Você continua conectado neste aparelho.</p>

                      {!isSignUp && <div className="flex flex-wrap items-center justify-between gap-2"><label className="flex min-h-10 cursor-pointer items-center gap-2 text-xs text-white/50"><Checkbox aria-label="Lembrar meu RA ou e-mail neste aparelho" checked={rememberMe} onCheckedChange={(v) => { setRememberMe(!!v); if (v) localStorage.setItem('decode_stay_logged_in', 'true'); else localStorage.removeItem('decode_stay_logged_in'); }} className="h-4 w-4 shrink-0 !min-h-4 border-white/50 bg-[#0a1830] data-[state=unchecked]:bg-[#0a1830] data-[state=checked]:border-[#1f7ea6] data-[state=checked]:bg-[#1f7ea6] data-[state=checked]:text-white" /> Lembrar meu RA/e-mail</label><button type="button" onClick={() => navigate('/esqueci-senha')} className="min-h-10 px-1 text-xs text-white/50 transition hover:text-[#8fd0e8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5fb6d9]/60">{isLocked ? 'Redefinir senha' : 'Esqueceu a senha?'}</button></div>}
                    </form>

                    <Button type="button" variant="outline" className="mt-5 min-h-11 h-auto w-full whitespace-normal py-2.5 rounded-full border-white/15 bg-white/[0.03] text-white/85 transition hover:border-[#5fb6d9]/60 hover:bg-[#5fb6d9]/10 hover:text-white active:scale-[0.98]" onClick={async () => { localStorage.setItem('decode_last_login_method', 'google'); if (isNativeApp()) { const { error } = await signInWithGoogleNative(); if (error) toast.error(error); return; } const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + '/dashboard' } }); if (error) toast.error('Não foi possível entrar com Google.'); }}>Continuar com Google{localStorage.getItem('decode_last_login_method') === 'google' ? ' · último usado' : ''}</Button>
                    <div className="relative my-5"><div className="absolute inset-0 flex items-center"><span className="w-full border-t border-white/10" /></div><div className="relative flex justify-center"><span className="bg-[#0d1f3c] px-3 text-[10px] uppercase tracking-[0.22em] text-white/35">ou</span></div></div>
                    <p className="text-center text-sm text-white/50">
                      {isSignUp ? 'Já tem conta? ' : 'Ainda não tem conta? '}
                      <button type="button" onClick={() => toggleAuthMode(!isSignUp)} aria-label={isSignUp ? 'Alternar para entrar na sua conta' : 'Alternar para criar uma conta'} className="min-h-10 font-semibold text-[#8fd0e8] underline-offset-4 transition hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5fb6d9]/60">{isSignUp ? 'Entrar' : 'Criar conta'}</button>
                    </p>
                  </>
                )}
              </motion.div>
            </section>

            <section
              aria-label="Boas-vindas à Decode Analytics Academy"
              className={`relative order-1 overflow-hidden rounded-b-[2.5rem] bg-[#14335e] transition-[transform,border-radius] duration-[620ms] ease-[cubic-bezier(0.65,0,0.25,1)] motion-reduce:transition-none lg:absolute lg:inset-y-0 lg:left-0 lg:z-10 lg:order-none lg:w-1/2 lg:rounded-b-none ${isSignUp && !isReset && !isForgotRa ? 'lg:translate-x-0 lg:rounded-r-[7rem]' : 'lg:translate-x-full lg:rounded-l-[7rem]'}`}
            >
              {/* Formas abstratas sólidas; deslizam em parallax contrário ao painel */}
              <div aria-hidden="true" className={`pointer-events-none absolute inset-0 transition-transform duration-[620ms] ease-[cubic-bezier(0.65,0,0.25,1)] motion-reduce:transition-none ${isSignUp ? 'lg:translate-x-8' : 'lg:-translate-x-8'}`}>
                <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[#1b4479]" />
                <div className="absolute -bottom-24 -left-14 h-64 w-64 rounded-full bg-[#10294e]" />
                <div className="absolute bottom-[18%] right-[10%] hidden h-20 w-20 rounded-full border-[12px] border-[#1f6f8b] lg:block" />
                <div className="absolute left-[12%] top-[14%] h-4 w-4 rounded-full bg-[#5fb6d9]" />
                <div className="absolute left-[20%] top-[22%] h-2.5 w-2.5 rounded-full bg-[#8fd0e8]/70" />
                <div className="absolute bottom-[10%] left-[16%] hidden h-3 w-24 -rotate-12 rounded-full bg-[#1f6f8b] lg:block" />
              </div>

              <div className="relative flex h-full flex-col items-center justify-center px-5 py-7 text-center sm:px-8 lg:px-14 lg:py-12">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={welcomeKey}
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
                    transition={{ duration: prefersReducedMotion ? 0 : 0.32, ease: 'easeOut' }}
                    className="flex w-full max-w-sm flex-col items-center"
                  >
                    <img src={logoDark} alt="Coruja da Decode Analytics Academy" className="h-20 w-20 rounded-[1.4rem] object-cover ring-1 ring-white/20 sm:h-24 sm:w-24 lg:h-32 lg:w-32 lg:rounded-[2rem]" />
                    <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.24em] text-[#8fd0e8]">Decode Analytics Academy</p>
                    <h2 className="mt-2 text-3xl font-bold tracking-tight text-white lg:text-4xl">{welcome.title}</h2>
                    <p className="mt-3 max-w-xs text-sm leading-relaxed text-white/65">{welcome.phrase}</p>
                    <button
                      type="button"
                      onClick={welcome.onAction}
                      aria-label={welcome.actionAriaLabel}
                      className="mt-6 min-h-11 w-full max-w-[220px] rounded-full border border-white/50 px-6 text-sm font-semibold text-white transition hover:border-white hover:bg-white hover:text-[#14335e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#14335e] active:scale-[0.98]"
                    >
                      {welcome.actionLabel}
                    </button>
                  </motion.div>
                </AnimatePresence>

                <ul className="mt-10 hidden w-full max-w-sm grid-cols-3 gap-3 text-left lg:grid">
                  {[
                    { icon: BookOpen, label: 'Conteúdo', value: 'Apostilas' },
                    { icon: BarChart3, label: 'Progresso', value: 'Painel' },
                    { icon: Shield, label: 'Acesso', value: 'Protegido' },
                  ].map(({ icon: Icon, label, value }) => (
                    <li key={label} className="rounded-xl bg-[#10294e] p-3.5">
                      <Icon className="mb-4 h-4 w-4 text-[#8fd0e8]" aria-hidden="true" />
                      <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-white/40">{label}</p>
                      <p className="mt-0.5 text-sm font-semibold text-white/85">{value}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </div>

          <div className="mx-auto mt-4 grid w-full max-w-[1120px] grid-cols-1 min-[400px]:grid-cols-3 gap-2 text-[10px] uppercase tracking-[0.14em] text-white/35"><div className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5"><span className="font-semibold text-[#8fd0e8]/80">01</span> identificação</div><div className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5"><span className="font-semibold text-[#8fd0e8]/80">02</span> acesso</div><div className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5"><span className="font-semibold text-[#8fd0e8]/80">03</span> sessão</div></div>
          <div className="mt-8 flex flex-col items-center gap-2 text-center">
            <p className="text-[9px] uppercase tracking-[0.18em] text-white/30">TAB · ENTER · RA / E-MAIL · ACESSO SEGURO</p>
            <p className="text-[9px] uppercase tracking-[0.2em] text-[#8fd0e8]/50">
              Desenvolvido por: Kaique Aurelio & Decode Analytics
            </p>
          </div>
        </div>
      </main>

      <Dialog open={showLockModal} onOpenChange={setShowLockModal}><DialogContent className="max-w-sm border-white/10 bg-[#0d1f3c] text-white"><DialogHeader><DialogTitle className="flex items-center gap-2 text-base text-red-300"><Lock className="h-5 w-5" /> Conta bloqueada</DialogTitle></DialogHeader><div className="space-y-4"><p className="text-sm text-white/60">Para desbloquear, redefina sua senha por e-mail.</p><Button onClick={() => { setShowLockModal(false); setIsReset(true); }} className="w-full bg-[#1f7ea6] text-white transition hover:bg-[#278fb8] active:scale-[0.98]">Redefinir senha por e-mail</Button><button type="button" onClick={() => setShowLockModal(false)} className="min-h-10 w-full text-center text-sm text-white/50 transition hover:text-white">Fechar</button></div></DialogContent></Dialog>
    </div>
  );
}
