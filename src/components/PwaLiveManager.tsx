import { useCallback, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { weekBoundsIso } from '@/lib/gamificacao';
import {
  countDueReviews,
  isLeagueClosingWindow,
  leagueReminderKey,
  reviewReminderKey,
  setAppBadgeCount,
  shouldShowLocalReminder,
} from '@/lib/modernizacao';
import {
  localRemindersEnabled,
  notificationPermission,
  registerProgressSync,
  showLocalNotification,
} from '@/lib/pwa-live';
import { isTestFlashcard } from '@/lib/student-stats';

/**
 * PWA viva, sem pedir permissão sozinha:
 * - selo no ícone do app com revisões vencendo (Badging API, quando houver);
 * - lembrete local 1x/dia de revisão e 1x/semana do fechamento da liga,
 *   só se o aluno ativou no sino e concedeu permissão;
 * - ao voltar a internet, registra Background Sync quando houver suporte
 *   (o progresso em si sincroniza pelos upserts existentes e pelo leitor).
 * iOS/sem suporte: degrada em silêncio.
 */
export function PwaLiveManager() {
  const { user } = useAuth();

  const refresh = useCallback(async () => {
    if (!user) {
      await setAppBadgeCount(0);
      return;
    }
    const { data, error } = await supabase
      .from('flashcards')
      .select('front, next_review')
      .eq('user_id', user.id)
      .limit(500);
    if (error || !data) return;
    const mine = data.filter((card) => !isTestFlashcard(card.front || ''));
    const due = countDueReviews(mine);
    await setAppBadgeCount(due);

    const optIn = localRemindersEnabled(user.id);
    const permission = notificationPermission();
    const reviewKey = reviewReminderKey(user.id);
    let alreadyShown = false;
    try { alreadyShown = localStorage.getItem(reviewKey) === '1'; } catch { /* sem storage */ }
    if (shouldShowLocalReminder({ optIn, permission, alreadyShown, dueCount: due })) {
      const shown = await showLocalNotification('Revisão vencendo na Academy', {
        body: due === 1
          ? 'Você tem 1 flashcard para revisar hoje.'
          : `Você tem ${due} flashcards para revisar hoje.`,
        tag: 'decode-review-due',
        url: '/flashcards',
      });
      if (shown) {
        try { localStorage.setItem(reviewKey, '1'); } catch { /* sem storage */ }
      }
    }

    if (optIn && permission === 'granted' && isLeagueClosingWindow()) {
      const bounds = weekBoundsIso();
      const key = leagueReminderKey(user.id, bounds.start);
      let leagueShown = false;
      try { leagueShown = localStorage.getItem(key) === '1'; } catch { /* sem storage */ }
      if (!leagueShown) {
        const shown = await showLocalNotification('A liga da semana fecha hoje', {
          body: 'Domingo 23h59 a liga renova. Um exercício ainda conta.',
          tag: 'decode-league-closing',
          url: '/dashboard',
        });
        if (shown) {
          try { localStorage.setItem(key, '1'); } catch { /* sem storage */ }
        }
      }
    }
  }, [user]);

  useEffect(() => {
    void refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const onOnline = () => {
      void refresh();
      void registerProgressSync();
    };
    const onOffline = () => { void registerProgressSync(); };
    window.addEventListener('focus', refresh);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);
    const interval = window.setInterval(() => { void refresh(); }, 15 * 60_000);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(interval);
    };
  }, [refresh]);

  return null;
}
