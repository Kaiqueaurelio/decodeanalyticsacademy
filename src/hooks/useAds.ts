import { useState, useEffect } from 'react';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabase } from '@/integrations/supabase/client';
import { getCurrentSession } from '@/lib/auth-session';
import { useAuth } from './useAuth';
import { toPromoMediaUrl } from '@/lib/promo-media';
import { recordSponsorLead } from '@/lib/sponsor-leads';

export interface Ad {
  id: string;
  title: string;
  description: string | null;
  image_url: string | null;
  link_url: string | null;
  ad_type: 'banner' | 'popup' | 'inline' | 'sidebar' | 'footer' | 'sponsor';
  position: number;
  display_duration: number;
  view_count?: number;
  click_count?: number;
}

const viewedInSession = new Set<string>();
const clickedInFlight = new Set<string>();

function getSessionId() {
  const current = sessionStorage.getItem('session_id');
  if (current) return current;

  const next = `session_${Date.now()}`;
  sessionStorage.setItem('session_id', next);
  return next;
}

function isAbortLikeError(error: unknown) {
  const err = error as { name?: string; message?: string } | null;
  const text = `${err?.name || ''} ${err?.message || ''}`.toLowerCase();
  return (
    text.includes('abort') ||
    text.includes('cancelled') ||
    text.includes('canceled') ||
    text.includes('failed to fetch') ||
    text.includes('networkerror')
  );
}

function sentenceCase(value: string) {
  const lower = value.toLocaleLowerCase('pt-BR');
  return lower.replace(/(^|[.!?]\s+)([a-záàâãéêíóôõúç])/g, (match) => match.toLocaleUpperCase('pt-BR'));
}

function cleanAdCopy(value: string | null | undefined, fallback = '') {
  if (!value) return fallback;

  let text = value
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, ' ')
    .replace(/[🎓🔥🚀✨⭐💥✅❌👉⚡📚🎯💡🏆]/gu, ' ')
    .replace(/([a-záàâãéêíóôõúç])([A-ZÁÀÂÃÉÊÍÓÔÕÚÇ])/g, '$1 $2')
    .replace(/\b(domine|imperdivel|imperdível|incrivel|incrível|top|sensacional|promoção|promocao)\b/gi, '')
    .replace(/[!]{2,}/g, '.')
    .replace(/[?]{2,}/g, '?')
    .replace(/\s+/g, ' ')
    .trim();

  const letters = text.replace(/[^A-Za-zÁÀÂÃÉÊÍÓÔÕÚÇáàâãéêíóôõúç]/g, '');
  const uppercaseLetters = letters.replace(/[^A-ZÁÀÂÃÉÊÍÓÔÕÚÇ]/g, '');
  if (letters.length > 12 && uppercaseLetters.length / letters.length > 0.72) {
    text = sentenceCase(text);
  }

  return text || fallback;
}

function professionalizeAd(ad: Ad): Ad {
  const title = cleanAdCopy(ad.title, 'Oferta educacional');
  const description = ad.description ? cleanAdCopy(ad.description) : null;

  return {
    ...ad,
    title,
    description,
    image_url: ad.image_url,
  };
}

export function useAds(adType?: 'banner' | 'popup' | 'inline' | 'sidebar' | 'footer' | 'sponsor', targetPage?: string) {
  const { user } = useAuth();
  const [ads, setAds] = useState<Ad[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Anúncios são facultativos. Se não houver sessão, a Edge Function agora devolve [].
    // Mantemos a verificação local para reduzir requests desnecessários, mas permitimos 
    // a chamada se quisermos logs de telemetria mesmo sem sessão (ex: debug de landing).
    loadAds();
  }, [user?.id, adType, targetPage]);



  const loadAds = async () => {
    try {
      setLoading(true);

      const qs = new URLSearchParams();
      if (adType) qs.set('ad_type', adType);
      if (targetPage) qs.set('target_page', targetPage);

      const session = getCurrentSession();
      const token = session?.access_token;
      const isExpired = session?.expires_at ? session.expires_at * 1000 <= Date.now() : false;

      // Telemetria básica de estado de rede/sessão
      if (!token || isExpired) {
        console.debug('[Ads] Chamada sem token válido ou sessão expirada.', { hasToken: !!token, isExpired });
      }

      const fnUrl = `${SUPABASE_URL}/functions/v1/list-ads${qs.toString() ? `?${qs}` : ''}`;
      const res = await fetch(fnUrl, {
        method: 'GET',
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          ...(token && !isExpired ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      const payload = await res.json().catch(() => ({})) as { error?: string; ads?: Ad[] };
      
      // REGISTRO DE TELEMETRIA EM CASO DE ERRO
      if (!res.ok) {
        await supabase.from('system_telemetry').insert({
          event_type: 'ads_fetch_error',
          payload: {
            status: res.status,
            error: payload.error || 'Unknown',
            target_page: targetPage,
            has_token: !!token,
            session_expired: isExpired
          },
          user_id: user?.id || null
        });
      }


      const error = !res.ok ? new Error(payload?.error || `HTTP ${res.status}`) : null;
      const data = res.ok ? payload : null;

      let list: Ad[] = [];

      if (error) {
        // Nunca faça fallback direto para anúncios sem sessão ou quando o servidor
        // recusou autorização; isso reabriria a superfície que a Edge Function fecha.
        if (res.status === 401 || res.status === 403 || !token) {
          setAds([]);
          return;
        }

        // Mantém fallback somente para falhas transitórias de infraestrutura em
        // usuários autenticados, sob as políticas RLS existentes.
        if (!isAbortLikeError(error)) console.warn('list-ads indisponível, usando fallback RLS:', error);
        const { data: rows, error: fbErr } = await supabase
          .from('ads')
          .select('id,title,description,image_url,link_url,ad_type,position,display_duration,start_date,end_date,target_pages')
          .eq('is_active', true)
          .order('position', { ascending: true });
        if (fbErr) throw fbErr;

        const now = new Date();
        const baseValid = (rows || []).filter((ad) => {
          if (ad.start_date && new Date(ad.start_date) > now) return false;
          if (ad.end_date && new Date(ad.end_date) < now) return false;
          if (targetPage && Array.isArray(ad.target_pages) && ad.target_pages.length > 0) {
            if (!ad.target_pages.includes('all') && !ad.target_pages.includes(targetPage)) return false;
          }
          return true;
        });
        list = baseValid as Ad[];
        if (adType) {
          const matching = baseValid.filter((ad) => ad.ad_type === adType);
          list = (matching.length > 0 ? matching : baseValid) as Ad[];
        }
      } else {
        list = Array.isArray(data?.ads) ? data.ads : [];
      }

      setAds(list.map(professionalizeAd));
    } catch (error) {
      if (!isAbortLikeError(error)) {
        console.error('Erro ao carregar anuncios:', error);
      }
      setAds([]);
    } finally {
      setLoading(false);
    }
  };

  const recordAdView = async (adId: string) => {
    const sessionId = getSessionId();
    const viewKey = `${user?.id || sessionId}:${adId}`;
    if (viewedInSession.has(viewKey)) return;
    viewedInSession.add(viewKey);

    try {
      await supabase.from('ad_views').insert({
        ad_id: adId,
        user_id: user?.id || null,
        session_id: user ? null : sessionId,
      });
    } catch (error) {
      if (!isAbortLikeError(error)) {
        console.error('Erro ao registrar visualizacao de anuncio:', error);
      }
    }
  };

  const recordAdClick = async (adId: string) => {
    const sessionId = getSessionId();
    const clickKey = `${user?.id || sessionId}:${adId}`;
    if (clickedInFlight.has(clickKey)) return;
    clickedInFlight.add(clickKey);

    try {
      const ad = ads.find(a => a.id === adId);
      
      // Registrar o clique na tabela de logs detalhados
      await supabase.from('ad_clicks').insert({
        ad_id: adId,
        user_id: user?.id || null,
        session_id: user ? null : sessionId,
      });

      // SINCRONIZAÇÃO DE CONVERSÃO:
      // Se for um clique em anúncio, também registramos no funil de patrocínio
      // para que a conversão apareça no Dashboard Administrativo.
      if (ad) {
        await recordSponsorLead({
          company: ad.title,
          channel: 'clique',
          source: `ad_${ad.ad_type}`,
          ctaId: ad.id
        });
      }
    } catch (error) {
      if (!isAbortLikeError(error)) {
        console.error('Erro ao registrar clique de anuncio:', error);
      }
    } finally {
      window.setTimeout(() => clickedInFlight.delete(clickKey), 2500);
    }
  };

  return {
    ads,
    loading,
    recordAdView,
    recordAdClick,
    reloadAds: loadAds,
  };
}
