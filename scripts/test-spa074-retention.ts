/** FIFO clip: keep 500; 501st drops the oldest. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { buildRetentionPlan, loadRetentionConfig } from '../src/lib/retention/cleanup';
import type { StoredArticle } from '@/lib/data-store/articles-repo';

function article(n: number, daysAgo: number): StoredArticle {
  const published = new Date(Date.now() - daysAgo * 86400000).toISOString();
  return {
    id: `id-${n}`,
    slug: `story-${n}`,
    title: `Story ${n}`,
    category: 'Технологии',
    summary: 's',
    content: 'c',
    sourceUrl: 'https://example.com',
    publishedAt: published,
    readTime: '1 мин',
  };
}

process.env.SMARTPROTO_ALLOW_LOCAL_RETENTION = '1';

const cfg = loadRetentionConfig({
  SMARTPROTO_MIN_ARTICLES: '500',
  SMARTPROTO_MAX_DELETE_PER_RUN: '25',
  SMARTPROTO_RETENTION_DAYS: '10',
});
assert.equal(cfg.minArticles, 500);

const under = Array.from({ length: 120 }, (_, i) => article(i, 40 + i));
const underPlan = buildRetentionPlan({
  articles: under,
  dryRun: true,
  config: cfg,
  dbPath: path.resolve('data/smartproto.db'),
  mediaRoot: path.resolve('public/media'),
  dataDir: path.resolve('data'),
});
assert.equal(underPlan.wouldDelete, 0, 'must not shrink a short site');
assert.equal(underPlan.articlesRemaining, 120);

const over = Array.from({ length: 501 }, (_, i) => article(i, 501 - i));
const overPlan = buildRetentionPlan({
  articles: over,
  dryRun: true,
  config: cfg,
  dbPath: path.resolve('data/smartproto.db'),
  mediaRoot: path.resolve('public/media'),
  dataDir: path.resolve('data'),
});
assert.equal(overPlan.wouldDelete, 1);
assert.equal(overPlan.articlesRemaining, 500);
assert.equal(overPlan.articles[0].slug, 'story-0');

const burst = Array.from({ length: 530 }, (_, i) => article(i, 530 - i));
const burstPlan = buildRetentionPlan({
  articles: burst,
  dryRun: true,
  config: { ...cfg, maxDeletePerRun: 25 },
  dbPath: path.resolve('data/smartproto.db'),
  mediaRoot: path.resolve('public/media'),
  dataDir: path.resolve('data'),
});
assert.equal(burstPlan.wouldDelete, 25);
assert.equal(burstPlan.articlesRemaining, 505);

console.log('ok  retention FIFO clip 500');
