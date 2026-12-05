// Aulas em vídeo são só por upload (imersão total na plataforma).
// Este helper só detecta links externos antigos do YouTube para
// escondê-los da lista e do player.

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

/** Arquivos de áudio não são aulas em vídeo. */
export function isAudioFile(path: string | null | undefined): boolean {
  return !!path && /\.(mp3|m4a|aac|ogg|wav)(\?|$)/i.test(path);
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
