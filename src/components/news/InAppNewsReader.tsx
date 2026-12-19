const secureRandom = () => { const values = new Uint32Array(1); crypto.getRandomValues(values); return values[0] / 0x100000000; };

import { useEffect, useMemo, useState } from 'react';
import { X, ExternalLink, Share2, Loader2, AlertCircle, Clock } from 'lucide-react';
import DOMPurify from 'dompurify';
import { supabase } from '@/integrations/supabase/client';
import { showFriendlyError } from '@/lib/error-utils';
import { decodeHtmlEntities } from '@/lib/content-formatting';

interface NewsItem {
  id: string;
  title: string;
  summary: string;
  link: string;
  image: string | null;
  source: string;
  publishedAt: string;
  category: string;
}

interface ReaderResult {
  ok: boolean;
  title: string;
  byline: string | null;
  siteName: string | null;
  image: string | null;
  publishedAt: string | null;
  contentHtml: string;
  textLength: number;
  error?: string;
}

interface Props {
  item: NewsItem;
  onClose: () => void;
}

function estimateReadTime(chars: number): number {
  const words = chars / 5;
  return Math.max(1, Math.round(words / 220));
}

/** Resumo do fallback: uma vez só, e nunca repetindo o título. */
export function newsFallbackSummary(summary: string | null | undefined, title: string | null | undefined): string {
  const cleanSummary = decodeHtmlEntities((summary || '').trim());
  const cleanTitle = decodeHtmlEntities((title || '').trim());
  if (!cleanSummary) return '';
  if (cleanSummary.toLowerCase() === cleanTitle.toLowerCase()) return '';
  return cleanSummary;
}

function SanitizedArticle({ html }: { html: string }) {
  const clean = useMemo(
    () =>
      DOMPurify.sanitize(html, {
        USE_PROFILES: { html: true },
        FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'link', 'meta'],
        FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur'],
        ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i,
      }),
    [html],
  );
  return (
    <div
      className="news-article apostila-prose max-w-none text-[15px] leading-relaxed text-foreground [&_p]:my-3 [&_h1]:my-4 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mb-2 [&_h3]:mt-5 [&_h3]:text-lg [&_h3]:font-semibold [&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_img]:my-4 [&_img]:max-w-full [&_img]:rounded-xl [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 [&_blockquote]:border-l-4 [&_blockquote]:border-primary/40 [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground"
      dangerouslySetInnerHTML={{ __html: clean }}
    />
  );
}

export function InAppNewsReader({ item, onClose }: Props) {
  const [data, setData] = useState<ReaderResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        // Timeout real de 10s: corrida explícita, pois o invoke não recebe signal.
        const TIMEOUT = Symbol('news-reader-timeout');
        const invokePromise = supabase.functions.invoke<ReaderResult>('news-reader', {
          body: { url: item.link },
        });
        const result = await Promise.race([
          invokePromise,
          new Promise<typeof TIMEOUT>((resolve) => setTimeout(() => resolve(TIMEOUT), 10000)),
        ]);
        if (result === TIMEOUT) {
          if (!cancelled) {
            setError('A matéria demorou demais para carregar. Tente de novo ou abra no site original.');
          }
          return;
        }
        const { data: res, error: err } = result;

        if (cancelled) return;
        if (err) throw err;

        // Se conseguiu extrair o conteúdo com sucesso, exibe
        if (res?.ok && res.contentHtml) {
          setData(res);
        } else {
          // Se falhou na extração, usa o fallback para link externo
          // Mas ainda tenta mostrar o resumo da notícia
          setError(res?.error || 'Não foi possível carregar a matéria completa.');
        }
      } catch (e: any) {
        if (!cancelled) {
          // Timeout ou erro de rede: força fallback
          showFriendlyError(e, 'Não foi possível carregar a matéria. Abrindo no site original...');
          setError('Ocorreu um problema ao carregar o conteúdo.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [item.link]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const share = async () => {
    const shareData = { title: item.title, text: item.summary, url: item.link };
    if (typeof navigator !== 'undefined' && (navigator as any).share) {
      try {
        await (navigator as any).share(shareData);
      } catch {
        /* user cancelled */
      }
    } else {
      try {
        await navigator.clipboard.writeText(item.link);
      } catch {
        /* ignore */
      }
    }
  };

  const title = decodeHtmlEntities(data?.title || item.title);
  const fallbackSummary = newsFallbackSummary(item.summary, item.title);
  const image = data?.image || item.image;
  const publishedAt = data?.publishedAt || item.publishedAt;
  const readTime = data ? estimateReadTime(data.textLength) : null;

  return (
    <div className="fixed inset-0 z-[90] bg-background animate-in fade-in duration-200 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-10 backdrop-blur bg-background/85 border-b border-border">
        <div className="max-w-3xl mx-auto px-3 py-2 flex items-center gap-2">
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-muted transition-colors"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold text-primary truncate">{decodeHtmlEntities(item.source)}</p>
            {readTime && (
              <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                <Clock className="h-3 w-3" /> {readTime} min de leitura
              </p>
            )}
          </div>
          <button
            onClick={share}
            className="p-2 rounded-lg hover:bg-muted transition-colors"
            aria-label="Compartilhar"
            title="Compartilhar"
          >
            <Share2 className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        <article className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
          {/* Hero */}
          <div className="mb-4 flex flex-wrap gap-2 items-center text-[11px]">
            <span className="rounded-full bg-primary/15 text-primary font-semibold px-2.5 py-1">
              {decodeHtmlEntities(item.source)}
            </span>
            {item.category && item.category !== 'Geral' && (
              <span className="rounded-full bg-muted text-foreground/80 font-semibold px-2.5 py-1">
                {decodeHtmlEntities(item.category)}
              </span>
            )}
            {publishedAt && (
              <span className="text-muted-foreground">
                {new Date(publishedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-black leading-tight mb-3">{title}</h1>
          {data?.byline && (
            <p className="text-xs text-muted-foreground mb-4">Por {decodeHtmlEntities(data.byline)}</p>
          )}

          {image && (
            <div className="mb-6 rounded-2xl overflow-hidden bg-muted aspect-[16/9]">
              <img src={image} alt="" className="w-full h-full object-cover" loading="eager" />
            </div>
          )}

          {loading && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Carregando matéria completa…
              </div>
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-4 bg-muted rounded animate-pulse" style={{ width: `${70 + secureRandom() * 30}%` }} />
              ))}
            </div>
          )}

          {!loading && error && (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-100 flex gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Não conseguimos extrair o texto completo desta matéria.</p>
                  <p className="text-xs mt-1">
                    {fallbackSummary
                      ? 'Abaixo está o resumo da fonte. Para ler tudo, abra no site original.'
                      : 'Você pode abrir no site original para ler a matéria completa.'}
                  </p>
                </div>
              </div>

              {/* Resumo uma única vez (antes aparecia também dentro do alerta) */}
              {fallbackSummary && (
                <div className="rounded-xl border border-border bg-card p-4 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Resumo da notícia</p>
                  <p className="text-sm leading-relaxed text-foreground">{fallbackSummary}</p>
                </div>
              )}

              {/* Botão de fallback para abrir no site original */}
              <a
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-primary text-primary-foreground text-sm font-semibold px-5 py-2.5 hover:bg-primary/90 transition-colors"
              >
                <ExternalLink className="h-4 w-4" /> Abrir no site original
              </a>
            </div>
          )}

          {!loading && !error && data && (
            <>
              <SanitizedArticle html={data.contentHtml} />


              {/* Aviso de conteúdo extraído */}
              <div className="mt-6 pt-4 border-t border-border/50 text-xs text-muted-foreground text-center">
                <p>✓ Matéria carregada com sucesso no app</p>
              </div>
            </>
          )}

          {!loading && !error && data && (
            <div className="mt-10 pt-6 border-t border-border flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Fonte: {decodeHtmlEntities(item.source)}</span>
              <a
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-primary hover:underline"
              >
                Ver no site original <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}

          {!loading && error && (
            <div className="mt-10 pt-6 border-t border-border flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Fonte: {decodeHtmlEntities(item.source)}</span>
              <a
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-primary hover:underline"
              >
                Ver no site original <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
