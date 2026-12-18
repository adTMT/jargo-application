/**
 * Smaller copy of a picture for places where it is shown small (lesson cards,
 * word lists). Wikimedia makes these on request: 330px is ~30 KB instead of
 * ~240 KB at 960px. Other pictures are returned unchanged.
 */
const WIKIMEDIA_THUMB = /^(https:\/\/[a-z.]*wikimedia\.org\/.+\/thumb\/.+\/)(\d+)px-([^/]+)$/;

/** Widths Wikimedia keeps ready (other widths may be refused). */
export type ThumbWidth = 120 | 250 | 330 | 500 | 960;

export function thumbUrl<T extends string | null | undefined>(url: T, width: ThumbWidth = 330): T {
  if (!url) return url;
  const m = WIKIMEDIA_THUMB.exec(url);
  if (!m || Number(m[2]) <= width) return url;
  return `${m[1]}${width}px-${m[3]}` as T;
}
