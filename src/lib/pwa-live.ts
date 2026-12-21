/**
 * PWA viva: selo no ícone e lembretes locais opt-in.
 * Permissão de notificação só é pedida no clique explícito do aluno
 * (requestLocalReminders); nunca ao abrir o app.
 */

export function localRemindersKey(userId: string): string {
  return `decode_local_reminders_${userId}`;
}

export function localRemindersEnabled(userId: string): boolean {
  try {
    return localStorage.getItem(localRemindersKey(userId)) === '1';
  } catch {
    return false;
  }
}

export function setLocalRemindersEnabled(userId: string, enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(localRemindersKey(userId), '1');
    else localStorage.removeItem(localRemindersKey(userId));
  } catch {
    /* sem storage, o app segue normal */
  }
}

export function notificationPermission(): 'default' | 'granted' | 'denied' | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

/** Só chamar a partir de clique explícito do aluno. */
export async function requestLocalReminders(userId: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  try {
    const permission = Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();
    const granted = permission === 'granted';
    setLocalRemindersEnabled(userId, granted);
    return granted;
  } catch {
    return false;
  }
}

export async function showLocalNotification(
  title: string,
  options: NotificationOptions & { url?: string } = {},
): Promise<boolean> {
  if (notificationPermission() !== 'granted') return false;
  const { url, ...rest } = options;
  try {
    const registration = await navigator.serviceWorker?.getRegistration('/');
    if (registration) {
      await registration.showNotification(title, {
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        lang: 'pt-BR',
        ...rest,
        data: { url: url || '/dashboard' },
      });
      return true;
    }
  } catch {
    /* cai para Notification direta abaixo */
  }
  try {
    new Notification(title, { icon: '/icon-192.png', lang: 'pt-BR', ...rest });
    return true;
  } catch {
    return false;
  }
}

/** Background Sync quando o navegador sustenta; silêncio nos demais. */
export async function registerProgressSync(): Promise<boolean> {
  try {
    const registration = await navigator.serviceWorker?.getRegistration('/');
    const sync = (registration as unknown as {
      sync?: { register: (tag: string) => Promise<void> };
    } | undefined)?.sync;
    if (!sync) return false;
    await sync.register('decode-progress-sync');
    return true;
  } catch {
    return false;
  }
}
