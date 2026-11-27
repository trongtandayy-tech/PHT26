/**
 * exerciseMedia.ts — nơi BẠN gắn video cho từng bài tập, và bộ xử lý URL an toàn.
 *
 * Cách dùng: điền URL vào EXERCISE_MEDIA theo `id` của bài (xem EXERCISES trong exerciseLibrary.ts).
 * Hỗ trợ: YouTube (watch / youtu.be / shorts / embed), Vimeo, và file video trực tiếp (.mp4/.webm/.ogg) qua https.
 * Mọi URL khác (kể cả http, javascript:, host lạ) đều bị TỪ CHỐI để iframe không nhúng được nội dung tùy ý.
 * Muốn cho phép thêm host iframe, thêm vào IFRAME_HOSTS bên dưới.
 */
export const EXERCISE_MEDIA: Record<string, string> = {
  // 'bench-press': 'https://www.youtube.com/watch?v=XXXXXXXXXXX',
  // 'back-squat': 'https://youtu.be/XXXXXXXXXXX',
  // 'lat-pulldown': 'https://vimeo.com/123456789',
  // 'leg-press': 'https://cdn.example.com/videos/leg-press.mp4',
};

export type ResolvedMedia = { kind: 'iframe' | 'video'; src: string };

const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);
const VIMEO_HOSTS = new Set(['vimeo.com', 'www.vimeo.com', 'player.vimeo.com']);
/** Host được phép nhúng bằng iframe (đã được chuẩn hóa về dạng embed bên dưới). */
export const IFRAME_HOSTS = new Set(['www.youtube-nocookie.com', 'player.vimeo.com']);

const YT_ID = /^[\w-]{11}$/;
const VIDEO_FILE = /\.(mp4|webm|ogg)$/i;

export function resolveMedia(rawUrl: string | null | undefined): ResolvedMedia | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let u: URL;
  try {
    u = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:') return null;

  const host = u.hostname.toLowerCase();
  const parts = u.pathname.split('/').filter(Boolean);

  if (YOUTUBE_HOSTS.has(host)) {
    let id: string | undefined;
    if (host === 'youtu.be') id = parts[0];
    else if (parts[0] === 'watch') id = u.searchParams.get('v') ?? undefined;
    else if (parts[0] === 'shorts' || parts[0] === 'embed') id = parts[1];
    return id && YT_ID.test(id) ? { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}` } : null;
  }

  if (VIMEO_HOSTS.has(host)) {
    const id = host === 'player.vimeo.com' ? (parts[0] === 'video' ? parts[1] : undefined) : parts[0];
    return id && /^\d+$/.test(id) ? { kind: 'iframe', src: `https://player.vimeo.com/video/${id}` } : null;
  }

  if (VIDEO_FILE.test(u.pathname)) return { kind: 'video', src: u.toString() };
  return null;
}
