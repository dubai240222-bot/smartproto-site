/** Browser-only read marks. Cap matches the 500-story clip. */

export const READ_HISTORY_KEY = 'smartproto-read-slugs';
export const READ_HISTORY_MAX = 500;

export function loadReadSlugs(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(READ_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map(String).filter(Boolean);
  } catch {
    return [];
  }
}

export function saveReadSlugs(slugs: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const slug of slugs) {
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);
      unique.push(slug);
    }
    window.localStorage.setItem(
      READ_HISTORY_KEY,
      JSON.stringify(unique.slice(-READ_HISTORY_MAX)),
    );
  } catch {
    /* private mode / quota */
  }
}

export function markArticleRead(slug: string): string[] {
  if (!slug) return loadReadSlugs();
  const next = loadReadSlugs().filter((s) => s !== slug);
  next.push(slug);
  saveReadSlugs(next);
  return loadReadSlugs();
}

export function isArticleRead(slug: string): boolean {
  return loadReadSlugs().includes(slug);
}
