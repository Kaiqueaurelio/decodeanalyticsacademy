/**
 * Modernização segura da Academy: helpers puros para recursos modernos do
 * navegador, sempre com fallback silencioso. Nada aqui pede permissão,
 * publica conteúdo ou inventa dado.
 */

export type NavigateLike = (
  to: string,
  options?: { viewTransition?: boolean; replace?: boolean },
) => void;

export function prefersReducedMotion(
  matchMediaFn: ((query: string) => { matches: boolean }) | undefined =
    typeof window !== 'undefined' ? window.matchMedia?.bind(window) : undefined,
): boolean {
  try {
    return !!matchMediaFn?.('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function supportsViewTransitions(
  doc: { startViewTransition?: unknown } | undefined =
    typeof document !== 'undefined' ? document : undefined,
): boolean {
  return typeof doc?.startViewTransition === 'function';
}

/**
 * Navega com View Transitions quando o navegador sustenta e o aluno não
 * pediu movimento reduzido. Nos demais casos, navegação comum.
 */
export function navigateWithViewTransition(
  navigate: NavigateLike,
  to: string,
  options: { replace?: boolean } = {},
): void {
  if (supportsViewTransitions() && !prefersReducedMotion()) {
    navigate(to, { ...options, viewTransition: true });
    return;
  }
  navigate(to, options);
}

/** AbortSignal.timeout quando existe; AbortController clássico nos demais. */
export function createTimeoutSignal(timeoutMs: number): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const timeoutFn = (AbortSignal as unknown as {
    timeout?: (ms: number) => AbortSignal;
  }).timeout;
  if (typeof timeoutFn === 'function') {
    return { signal: timeoutFn.call(AbortSignal, timeoutMs), cleanup: () => undefined };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return { signal: controller.signal, cleanup: () => clearTimeout(timer) };
}

export interface DueReviewCard {
  next_review?: string | null;
}

export function countDueReviews(cards: DueReviewCard[], now = new Date()): number {
  const nowMs = now.getTime();
  return cards.filter((card) => {
    if (!card.next_review) return true;
    const dueMs = new Date(card.next_review).getTime();
    return Number.isFinite(dueMs) && dueMs <= nowMs;
  }).length;
}

export type NotificationPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

export function shouldShowLocalReminder(input: {
  optIn: boolean;
  permission: NotificationPermissionState;
  alreadyShown: boolean;
  dueCount: number;
}): boolean {
  return input.optIn
    && input.permission === 'granted'
    && !input.alreadyShown
    && input.dueCount > 0;
}

export function reviewReminderKey(userId: string, date = new Date()): string {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  return `decode_review_reminder_${userId}_${day}`;
}

export function leagueReminderKey(userId: string, weekStartIso: string): string {
  return `decode_league_reminder_${userId}_${weekStartIso}`;
}

/** Domingo a partir das 18h em São Paulo: hora de lembrar do fechamento. */
export function isLeagueClosingWindow(date = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'short',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const weekday = parts.find((part) => part.type === 'weekday')?.value;
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0');
  return weekday === 'Sun' && hour >= 18;
}

export async function setAppBadgeCount(count: number): Promise<boolean> {
  const nav = typeof navigator !== 'undefined'
    ? navigator as Navigator & {
        setAppBadge?: (contents?: number) => Promise<void>;
        clearAppBadge?: () => Promise<void>;
      }
    : undefined;
  try {
    if (count > 0 && typeof nav?.setAppBadge === 'function') {
      await nav.setAppBadge(count);
      return true;
    }
    if (count <= 0 && typeof nav?.clearAppBadge === 'function') {
      await nav.clearAppBadge();
      return true;
    }
  } catch {
    /* Badging é opcional; sem suporte o app segue normal. */
  }
  return false;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}
