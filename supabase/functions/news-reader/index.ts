// Extrai o conteúdo principal de uma URL de notícia para leitura in-app.
import { getCorsHeaders } from '../_shared/cors.ts';
import { requireUser } from '../_shared/auth-guard.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

// Só lê artigos de sites que o admin cadastrou como fonte de notícias.
function baseDomain(host: string): string {
  const parts = host.toLowerCase().replace(/^www\./, '').split('.');
  const n = /^(com|net|org|gov|edu|co)$/.test(parts[parts.length - 2] || '') && parts.length > 2 ? 3 : 2;
  return parts.slice(-n).join('.');
}
let allowCache: { at: number; set: Set<string> } | null = null;
async function allowedDomains(): Promise<Set<string>> {
  if (allowCache && Date.now() - allowCache.at < 5 * 60_000) return allowCache.set;
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data } = await admin.from('rss_feeds').select('url').eq('enabled', true);
  const set = new Set<string>();
  for (const r of (data ?? []) as { url: string }[]) {
    try { set.add(baseDomain(new URL(r.url).hostname)); } catch { /* ignora */ }
  }
  allowCache = { at: Date.now(), set };
  return set;
}
async function isAllowedSource(raw: string): Promise<boolean> {
  try { return (await allowedDomains()).has(baseDomain(new URL(raw).hostname)); } catch { return false; }
}

// Bloqueia SSRF: só http(s) público, sem IPs privados/link-local/loopback.
function isSafePublicUrl(raw: string): boolean {
  let u: URL;
  try { u = new URL(raw); } catch { return false; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  const host = u.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal')) return false;
  if (host.endsWith('.local') || host.endsWith('.home.arpa') || host === 'metadata.google.internal') return false;
  // IPv6 literais
  if (host.startsWith('[') || host.includes(':')) return false;
  // Formas numéricas ofuscadas (decimal, octal, hexadecimal) → sempre bloqueadas
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) return false;
  if (/^0\d/.test(host)) return false;
  // IPv4 numérico
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [a, b] = [parseInt(m[1], 10), parseInt(m[2], 10)];
    if (a === 10 || a === 127 || a === 0) return false;
    if (a === 169 && b === 254) return false; // link-local / metadata
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && (b === 168 || b === 0)) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
    if (a === 198 && (b === 18 || b === 19)) return false;
    if (a >= 224) return false;
  }
  return true;
}


interface ReaderResult {
  ok: boolean;
  url: string;
  title: string;
  byline: string | null;
  siteName: string | null;
  image: string | null;
  publishedAt: string | null;
  contentHtml: string;
  textLength: number;
  error?: string;
}

const cache = new Map<string, { at: number; data: ReaderResult }>();
const CACHE_MS = 60 * 60 * 1000;

const MAX_HTML_BYTES = 2_000_000;
const MAX_REDIRECTS = 3;

async function readTextWithLimit(response: Response): Promise<string> {
  if (response.headers.get('content-length') && Number(response.headers.get('content-length')) > MAX_HTML_BYTES) {
    throw new Error('Resposta muito grande');
  }
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_HTML_BYTES) {
      await reader.cancel();
      throw new Error('Resposta muito grande');
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

async function fetchPublicHtml(rawUrl: string, signal: AbortSignal): Promise<Response> {
  let currentUrl = rawUrl;
  for (let attempt = 0; attempt <= MAX_REDIRECTS; attempt += 1) {
    const response = await fetch(currentUrl, {
      signal,
      redirect: 'manual',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; DecodeNewsBot/1.0) AppleWebKit/537.36',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.6',
      },
    });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get('location');
    if (!location) throw new Error('Redirecionamento sem destino');
    const nextUrl = new URL(location, currentUrl).toString();
    if (!isSafePublicUrl(nextUrl) || !(await isAllowedSource(nextUrl))) throw new Error('Redirecionamento bloqueado');
    currentUrl = nextUrl;
  }
  throw new Error('Muitos redirecionamentos');
}

function decodeEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCharCode(parseInt(n, 16)));
}

function stripTags(s: string): string {
  return decodeEntities(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function metaContent(html: string, name: string): string | null {
  const wanted = name.trim().toLowerCase();
  if (!wanted || wanted.length > 64) return null;
  const metaTags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of metaTags) {
    const attrs = new Map<string, string>();
    const attrRe = /([A-Za-z_:][A-Za-z0-9:._-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
    let match: RegExpExecArray | null;
    while ((match = attrRe.exec(tag)) !== null) {
      attrs.set(match[1].toLowerCase(), match[2] ?? match[3] ?? '');
    }
    if ((attrs.get('property') ?? '').toLowerCase() === wanted || (attrs.get('name') ?? '').toLowerCase() === wanted) {
      const content = attrs.get('content');
      if (content) return decodeEntities(content);
    }
  }
  return null;
}

const NEG = /(comment|share|social|related|recommend|footer|header|nav|sidebar|widget|promo|banner|ad-|advert|newsletter|popup|cookie|breadcrumb|subscribe|author-box|tags|meta|byline)/i;
const POS = /(article|entry|content|main|post|story|body|text)/i;

function scoreBlock(html: string, className: string, id: string): number {
  let score = 0;
  if (POS.test(className) || POS.test(id)) score += 25;
  if (NEG.test(className) || NEG.test(id)) score -= 40;
  const paragraphs = html.match(/<p[\s>]/gi)?.length || 0;
  score += paragraphs * 3;
  const textLen = stripTags(html).length;
  score += Math.min(60, textLen / 80);
  const links = html.match(/<a[\s>]/gi)?.length || 0;
  if (paragraphs > 0) score -= (links / Math.max(1, paragraphs)) * 8;
  return score;
}

function extractCandidates(html: string): string[] {
  const found: string[] = [];
  const semantic = html.match(/<(article|main)[\s>][\s\S]*?<\/\1>/gi) || [];
  found.push(...semantic);
  const divs = html.match(/<div\b[^>]*>[\s\S]*?<\/div>/gi) || [];
  // Só pegamos divs com atributo class ou id para não explodir memória
  for (const d of divs.slice(0, 200)) {
    if (/\b(class|id)=/.test(d.slice(0, 300))) found.push(d);
  }
  return found;
}

function cleanContent(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<form[\s\S]*?<\/form>/gi, '')
    .replace(/<aside[\s\S]*?<\/aside>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
    .replace(/<header[\s\S]*?<\/header>/gi, '')
    .replace(/<button[\s\S]*?<\/button>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/\son\w+=["'][^"']*["']/gi, '')
    .replace(/<(figure|figcaption|blockquote|p|h[1-6]|ul|ol|li|strong|em|b|i|u|a|img|br|hr|table|thead|tbody|tr|td|th|div|span)\b/gi, '<$1')
    .replace(/(<a\b[^>]*)\s+target=["'][^"']*["']/gi, '$1')
    .replace(/(<a\b)([^>]*)>/gi, '$1$2 target="_blank" rel="noopener noreferrer">')
    .replace(/<(?!\/?(figure|figcaption|blockquote|p|h[1-6]|ul|ol|li|strong|em|b|i|u|a|img|br|hr|table|thead|tbody|tr|td|th|div|span)\b)[^>]+>/gi, '');
}

function absolutize(html: string, base: string): string {
  try {
    const baseUrl = new URL(base);
    return html.replace(/(src|href)=["']([^"']+)["']/gi, (_match, attr, rawUrl) => {
      try {
        const resolved = new URL(rawUrl, baseUrl).toString();
        return isSafePublicUrl(resolved) ? `${attr}="${resolved}"` : '';
      } catch {
        return '';
      }
    });
  } catch {
    return html;
  }
}

async function readArticle(url: string): Promise<ReaderResult> {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.data;

  const empty: ReaderResult = {
    ok: false, url, title: '', byline: null, siteName: null,
    image: null, publishedAt: null, contentHtml: '', textLength: 0,
  };

  try {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 10000);
    const res = await fetchPublicHtml(url, ac.signal);
    clearTimeout(t);
    if (!res.ok) return { ...empty, error: `HTTP ${res.status}` };
    const html = await readTextWithLimit(res);

    const title =
      metaContent(html, 'og:title') || metaContent(html, 'twitter:title') ||
      stripTags(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '') || '';
    const image = metaContent(html, 'og:image') || metaContent(html, 'twitter:image');
    const siteName = metaContent(html, 'og:site_name');
    const byline = metaContent(html, 'article:author') || metaContent(html, 'author');
    const publishedAt = metaContent(html, 'article:published_time') || metaContent(html, 'og:updated_time');

    const candidates = extractCandidates(html);
    let best = '';
    let bestScore = -Infinity;
    for (const c of candidates) {
      const classAttr = c.match(/class=["']([^"']+)["']/i)?.[1] || '';
      const idAttr = c.match(/id=["']([^"']+)["']/i)?.[1] || '';
      const score = scoreBlock(c, classAttr, idAttr);
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }

    let contentHtml = '';
    if (best) {
      contentHtml = cleanContent(best);
      contentHtml = absolutize(contentHtml, url);
    }
    const textLength = stripTags(contentHtml).length;

    if (textLength < 200) {
      return { ...empty, title, byline, siteName, image, publishedAt, error: 'Conteúdo não extraído' };
    }

    const data: ReaderResult = {
      ok: true, url, title, byline, siteName, image, publishedAt, contentHtml, textLength,
    };
    cache.set(url, { at: Date.now(), data });
    return data;
  } catch (e) {
    return { ...empty, error: String(e?.message || e) };
  }
}

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const auth = await requireUser(req, corsHeaders);
    if (!auth.ok) return auth.response;

    let url: string | null = null;
    if (req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      url = typeof body.url === 'string' ? body.url : null;
    } else {
      url = new URL(req.url).searchParams.get('url');
    }
    if (!url || !isSafePublicUrl(url) || !(await isAllowedSource(url))) {
      return new Response(JSON.stringify({ ok: false, error: 'URL inválida' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const result = await readArticle(url);
    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' },
    });
  } catch (e) {
    console.error('news-reader failed', e);
    return new Response(JSON.stringify({ ok: false, error: 'Não foi possível ler este conteúdo.' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
});
