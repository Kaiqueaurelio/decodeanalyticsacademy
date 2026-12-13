// Aulas em vídeo: upload ou playlist/vídeo do YouTube incorporado,
// assistindo dentro da plataforma, sem sair para o YouTube.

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

const PLAYLIST_ID_RE = /^[A-Za-z0-9_-]{10,60}$/;

/** Extrai o ID da playlist de URLs do YouTube (list=PL...). */
export function youtubePlaylistId(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.replace(/^www\.|^m\./, '');
    if (host !== 'youtube.com' && host !== 'youtube-nocookie.com' && host !== 'youtu.be') return null;
    const list = parsed.searchParams.get('list');
    return list && PLAYLIST_ID_RE.test(list) ? list : null;
  } catch { return null; }
}

export function isYouTubePlaylistUrl(url: string | null | undefined): boolean {
  return youtubePlaylistId(url) !== null;
}

/** Player incorporado imersivo: playlist inteira ou vídeo, sem sair da plataforma. */
export function youtubeImmersiveEmbedUrl(url: string | null | undefined): string | null {
  const playlist = youtubePlaylistId(url);
  const video = youtubeVideoId(url);
  const params = 'rel=0&modestbranding=1&playsinline=1&iv_load_policy=3';
  if (playlist && video) return `https://www.youtube-nocookie.com/embed/${video}?list=${playlist}&${params}`;
  if (playlist) return `https://www.youtube-nocookie.com/embed/videoseries?list=${playlist}&${params}`;
  if (video) return `https://www.youtube-nocookie.com/embed/${video}?${params}`;
  return null;
}
