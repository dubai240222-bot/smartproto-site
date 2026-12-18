/**
 * Chronological article neighbors for in-story reading.
 * Newer = "previous" (toward the live homepage).
 * Older = "next" (deeper into the archive).
 */

export type ArticleNavItem = {
  slug: string;
  title: string;
  href: string;
  publishedAt: string;
};

export type NeighborLists = {
  newer: ArticleNavItem[];
  older: ArticleNavItem[];
};

const DEFAULT_LIMIT = 80;

export function buildArticleNeighbors(opts: {
  currentSlug: string;
  items: ArticleNavItem[];
  limit?: number;
}): NeighborLists {
  const limit = opts.limit ?? DEFAULT_LIMIT;
  const sorted = [...opts.items].sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
  );
  const index = sorted.findIndex((item) => item.slug === opts.currentSlug);
  if (index < 0) return { newer: [], older: [] };

  const newer = sorted.slice(0, index).reverse().slice(0, limit);
  const older = sorted.slice(index + 1, index + 1 + limit);
  return { newer, older };
}

/** Prefer the closest unread neighbor; if all are read, keep the closest one. */
export function pickNeighbor(
  list: ArticleNavItem[],
  readSlugs: Iterable<string>,
  currentSlug: string,
): ArticleNavItem | null {
  const read = new Set(readSlugs);
  const candidates = list.filter((item) => item.slug !== currentSlug);
  if (!candidates.length) return null;
  return candidates.find((item) => !read.has(item.slug)) || candidates[0];
}
