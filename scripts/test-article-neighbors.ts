import assert from 'node:assert/strict';
import { buildArticleNeighbors, pickNeighbor, type ArticleNavItem } from '../src/lib/article-neighbors';

function item(n: number): ArticleNavItem {
  return {
    slug: `story-${n}`,
    title: `Story ${n}`,
    href: `/articles/story-${n}`,
    publishedAt: new Date(Date.UTC(2026, 0, n)).toISOString(),
  };
}

const items = [item(1), item(3), item(2), item(5), item(4)];
const around = buildArticleNeighbors({ currentSlug: 'story-3', items });
assert.deepEqual(
  around.newer.map((x) => x.slug),
  ['story-4', 'story-5'],
  'previous walks toward newer',
);
assert.deepEqual(
  around.older.map((x) => x.slug),
  ['story-2', 'story-1'],
  'next walks into the archive',
);

const skipRead = pickNeighbor(around.older, ['story-2'], 'story-3');
assert.equal(skipRead?.slug, 'story-1', 'skip already-read when going into archive');

const allRead = pickNeighbor(around.older, ['story-2', 'story-1'], 'story-3');
assert.equal(allRead?.slug, 'story-2', 'if all older are read, keep the closest');

const empty = pickNeighbor([], [], 'story-3');
assert.equal(empty, null);

console.log('ok  article neighbors + skip-read');
