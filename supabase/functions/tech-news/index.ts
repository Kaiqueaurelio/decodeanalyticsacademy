// Edge function: agrega feeds RSS de tecnologia e devolve JSON unificado.
// Isolado — não altera nenhuma função/rota existente.
import { getCorsHeaders } from '../_shared/cors.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { isSafePublicUrl } from '../_shared/ssrf.ts';

// Somente feeds conferidos vivos em 16/12/2026 (HTTP 200).
const DEFAULT_FEEDS: { url: string; source: string }[] = [
  { url: 'https://feeds.feedburner.com/canaltechbr', source: 'Canaltech' },
  { url: 'https://tecnoblog.net/feed/', source: 'Tecnoblog' },
  { url: 'https://www.tudocelular.com/feed/', source: 'TudoCelular' },
  { url: 'https://diolinux.com.br/feed', source: 'Diolinux' },
  { url: 'https://sempreupdate.com.br/feed/', source: 'SempreUpdate' },
  { url: 'https://www.hardware.com.br/feed/', source: 'Hardware.com.br' },
  { url: 'https://www.baguete.com.br/rss', source: 'Baguete' },
  { url: 'https://www.adrenaline.com.br/feed/', source: 'Adrenaline' },
  { url: 'https://pulsodaia.com.br/feed/', source: 'Pulso da IA' },
  { url: 'https://radar-ia.com/feed/', source: 'Radar IA' },
  { url: 'https://algoritmodiario.com/feed', source: 'Algoritmo Diário' },
  { url: 'https://www.linuxdescomplicado.com.br/feed/', source: 'Linux Descomplicado' },
  { url: 'https://www.bosontreinamentos.com.br/feed/', source: 'Bóson Treinamentos' },
];

async function loadFeeds(): Promise<{ url: string; source: string }[]> {
  try {
    const url = Deno.env.get('SUPABASE_URL');
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_ANON_KEY');
    if (!url || !key) return DEFAULT_FEEDS;
    const client = createClient(url, key);
    const { data } = await client
      .from('rss_feeds')
      .select('url, source, enabled, sort_order')
      .eq('enabled', true)
      .order('sort_order', { ascending: true });
    if (data && data.length > 0) {
      return data
        .map((r: any) => ({ url: typeof r.url === 'string' ? r.url : '', source: typeof r.source === 'string' ? r.source : 'Fonte' }))
        .filter((feed) => isSafePublicUrl(feed.url));
    }
    return DEFAULT_FEEDS;
  } catch {
    return DEFAULT_FEEDS;
  }
}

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

function stripHtml(s: string): string {
  return decodeEntities(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function pick(block: string, tag: string): string {
  const wanted = tag.trim().toLowerCase();
  if (!/^[a-z0-9:_-]+$/.test(wanted) || wanted.length > 64) return '';
  const m = new RegExp(`<${wanted}(?:\\s[^>]*)?>([\\s\\S]*?)</${wanted}>`, 'i').exec(block);
  return m ? decodeEntities(m[1]).trim() : '';
}

function pickAttr(block: string, tag: string, attr: string): string {
  const wantedTag = tag.trim().toLowerCase();
  const wantedAttr = attr.trim().toLowerCase();
  if (!/^[a-z0-9:_-]+$/.test(wantedTag) || !/^[a-z0-9:_.-]+$/.test(wantedAttr)) return '';
  if (wantedTag.length > 64 || wantedAttr.length > 64) return '';
  const tagMatch = new RegExp(`<${wantedTag}\\b([^>]*)>`, 'i').exec(block);
  if (!tagMatch) return '';
  const attrRe = /([A-Za-z_:][A-Za-z0-9:._-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(tagMatch[2])) !== null) {
    if (match[1].toLowerCase() === wantedAttr) return match[2] ?? match[3] ?? '';
  }
  return '';
}

function extractImage(block: string): string | null {
  const media =
    pickAttr(block, 'media:content', 'url') ||
    pickAttr(block, 'media:thumbnail', 'url') ||
    pickAttr(block, 'enclosure', 'url');
  if (media && isSafePublicUrl(media)) return media;
  const html = pick(block, 'content:encoded') || pick(block, 'description');
  const img = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  return img && isSafePublicUrl(img[1]) ? img[1] : null;
}

const CATEGORIES: { name: string; kws: RegExp }[] = [
  { name: 'Inteligência Artificial', kws: /\b(ia|inteligência artificial|chatgpt|gpt|gemini|claude|llm|openai|copilot|ai\b)/i },
  { name: 'Windows', kws: /\bwindows\b|microsoft/i },
  { name: 'Linux', kws: /\blinux\b|ubuntu|fedora|debian|kernel|gnome|kde|open source|software livre/i },
  { name: 'Apple', kws: /\bapple|iphone|ipad|macos|mac os|macbook|ios\b/i },
  { name: 'Android', kws: /\bandroid\b|google pixel|samsung galaxy/i },
  { name: 'Smartphones', kws: /\bsmartphone|celular|xiaomi|motorola|nokia|realme/i },
  { name: 'Hardware', kws: /\bhardware|processador|gpu|placa|nvidia|amd|intel|ssd|ram\b/i },
  { name: 'Segurança', kws: /\bsegurança|hacker|malware|vírus|ransomware|phishing|vazamento|cyber/i },
  { name: 'Programação', kws: /\bprogramação|desenvolvedor|javascript|python|typescript|framework|github|api\b/i },
  { name: 'Computadores', kws: /\bnotebook|computador|desktop|pc gamer/i },
];

function categorize(title: string, summary: string, rawCat: string): string {
  const text = `${rawCat} ${title} ${summary}`;
  for (const c of CATEGORIES) if (c.kws.test(text)) return c.name;
  return 'Geral';
}

const MAX_FEED_BYTES = 1_500_000;
const MAX_REDIRECTS = 3;

async function readFeedText(response: Response): Promise<string> {
  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > MAX_FEED_BYTES) throw new Error('Feed muito grande');
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let xml = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_FEED_BYTES) {
      await reader.cancel();
      throw new Error('Feed muito grande');
    }
    xml += decoder.decode(value, { stream: true });
  }
  return xml + decoder.decode();
}

async function fetchPublicFeed(rawUrl: string, signal: AbortSignal): Promise<Response> {
  if (!isSafePublicUrl(rawUrl)) throw new Error('Feed bloqueado');
  let currentUrl = rawUrl;
  for (let attempt = 0; attempt <= MAX_REDIRECTS; attempt += 1) {
    const response = await fetch(currentUrl, {
      signal,
      redirect: 'manual',
      headers: { 'User-Agent': 'Mozilla/5.0 DecodeNewsBot/1.0', Accept: 'application/rss+xml, application/xml, text/xml, */*' },
    });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get('location');
    if (!location) throw new Error('Redirecionamento sem destino');
    const nextUrl = new URL(location, currentUrl).toString();
    if (!isSafePublicUrl(nextUrl)) throw new Error('Redirecionamento bloqueado');
    currentUrl = nextUrl;
  }
  throw new Error('Muitos redirecionamentos');
}

async function fetchFeed(url: string, source: string): Promise<{ items: NewsItem[]; error: string | null }> {
  if (!isSafePublicUrl(url)) return { items: [], error: `${source}: URL bloqueada` };
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 8000);
  try {
    const res = await fetchPublicFeed(url, ac.signal);
    if (!res.ok) return { items: [], error: `${source}: HTTP ${res.status}` };
    const xml = await readFeedText(res);
    const items: NewsItem[] = [];
    const isAtom = /<feed[\s>]/i.test(xml);
    const blocks = xml.match(isAtom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi) || [];
    for (const block of blocks) {
      const title = stripHtml(pick(block, 'title'));
      const link = isAtom ? pickAttr(block, 'link', 'href') : stripHtml(pick(block, 'link'));
      const desc = pick(block, 'description') || pick(block, 'summary') || pick(block, 'content:encoded') || pick(block, 'content');
      const summary = stripHtml(desc).slice(0, 280);
      const pubRaw = pick(block, 'pubDate') || pick(block, 'published') || pick(block, 'updated') || pick(block, 'dc:date');
      const publishedAt = pubRaw ? new Date(pubRaw).toISOString() : new Date().toISOString();
      const rawCat = stripHtml(pick(block, 'category'));
      if (!title || !link || !isSafePublicUrl(link)) continue;
      items.push({
        id: link,
        title,
        summary,
        link,
        image: extractImage(block),
        source,
        publishedAt,
        category: categorize(title, summary, rawCat),
      });
    }
    return { items, error: items.length ? null : `${source}: nenhum item no feed` };
  } catch {
    return { items: [], error: `${source}: falha ao buscar feed` };
  } finally {
    clearTimeout(t);
  }
}

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const FEEDS = await loadFeeds();
    const results = await Promise.all(FEEDS.map((f) => fetchFeed(f.url, f.source)));
    const errors = results.map((r) => r.error).filter((e): e is string => Boolean(e));
    const all = results.flatMap((r) => r.items);
    const seen = new Map<string, NewsItem>();
    for (const item of all) {
      const key = item.link.split('?')[0].replace(/\/$/, '');
      if (!seen.has(key)) seen.set(key, item);
    }
    const items = Array.from(seen.values()).sort(
      (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
    );
    return new Response(JSON.stringify({ items, errors, fetchedAt: new Date().toISOString() }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
    });
  } catch (e) {
    console.error('tech-news failed', e);
    return new Response(JSON.stringify({ items: [], errors: ['fatal'] }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
});
