// Helpers para aulas em vídeo: aceita link do YouTube ou arquivo enviado.
// O material continua na tabela `materials` (type = 'video'); quando o
// file_url é um link do YouTube, o player usa o embed oficial.

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{6,20}$/;

/** Extrai o ID do vídeo de URLs do YouTube (watch, youtu.be, shorts, embed, live). */
export function youtubeVideoId(url: string | null | undefined): string | null {
  if (!url) return null;
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^www\.|^m\./, '');
  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0];
    return id && YOUTUBE_ID_RE.test(id) ? id : null;
  }
  if (host !== 'youtube.com' && host !== 'youtube-nocookie.com') return null;
  const v = parsed.searchParams.get('v');
  if (v && YOUTUBE_ID_RE.test(v)) return v;
  const parts = parsed.pathname.split('/').filter(Boolean);
  if (['shorts', 'embed', 'live', 'v'].includes(parts[0]) && parts[1] && YOUTUBE_ID_RE.test(parts[1])) {
    return parts[1];
  }
  return null;
}

export function isYouTubeUrl(url: string | null | undefined): boolean {
  return youtubeVideoId(url) !== null;
}

export function youtubeEmbedUrl(url: string | null | undefined): string | null {
  const id = youtubeVideoId(url);
  return id ? `https://www.youtube-nocookie.com/embed/${id}?rel=0` : null;
}

export function youtubeThumbnailUrl(url: string | null | undefined): string | null {
  const id = youtubeVideoId(url);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}
