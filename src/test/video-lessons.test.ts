import { describe, expect, it } from 'vitest';
import { isYouTubeUrl, youtubeEmbedUrl, youtubeThumbnailUrl, youtubeVideoId } from '@/lib/video-lessons';

describe('video lessons youtube helpers', () => {
  it('extracts ids from common YouTube URL shapes', () => {
    expect(youtubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=10')).toBe('dQw4w9WgXcQ');
    expect(youtubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeVideoId('https://m.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1')).toBe('dQw4w9WgXcQ');
  });

  it('rejects non-YouTube and invalid URLs', () => {
    expect(isYouTubeUrl('https://example.com/video.mp4')).toBe(false);
    expect(isYouTubeUrl('not a url')).toBe(false);
    expect(isYouTubeUrl(null)).toBe(false);
    expect(youtubeEmbedUrl('https://example.com/watch?v=dQw4w9WgXcQ')).toBeNull();
  });

  it('builds embed and thumbnail URLs', () => {
    expect(youtubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ')).toContain('/embed/dQw4w9WgXcQ');
    expect(youtubeThumbnailUrl('https://youtu.be/dQw4w9WgXcQ')).toContain('/vi/dQw4w9WgXcQ/');
  });
});
