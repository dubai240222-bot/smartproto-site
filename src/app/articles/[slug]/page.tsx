import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Clock } from 'lucide-react';
import { getAllArticles, getArticleBySlug } from '@/data/articles';
import { MediaPlaceholder, MediaThumb } from '@/components/media-placeholder';
import { InterestRating } from '@/components/interest-rating';
import { formatPublishedAt, getRelatedArticles } from '@/lib/article-utils';
import { formatAuthorCredit, resolveAuthorForArticle } from '@/lib/authors';
import {
  assignFallbackAssets,
  resolveVisualFallback,
} from '@/lib/visual-fallback';
import { inferPublicCategory } from '@/lib/public-labels';
import { displayHeroUrl, preferExactHeroUrl } from '@/lib/homepage-editorial-mix';
import { disclosureSources } from '@/lib/source-label';
import { LanguageSwitcher } from '@/components/language-switcher';
import { AdRail } from '@/components/ad-rail';
import {
  ArticlePager,
  BackToTop,
  MarkArticleRead,
  ReadBadge,
} from '@/components/article-reading';
import { articleSwitcherLinks, buildArticleLanguageAlternates } from '@/lib/i18n/article-alternates';
import { buildArticleNeighbors } from '@/lib/article-neighbors';
import { localeArticlePath, LOCALE_UI } from '@/lib/i18n/locales';

// SP-A-056: render per request (both storage modes) so a newly published
// article — from SQLite on Hetzner, or freshly rebuilt JSON on Vercel — is
// always served without relying on a stale static prerender.
export const dynamic = 'force-dynamic';
const USE_SQLITE = process.env.ARTICLES_STORE === 'sqlite';

export async function generateStaticParams() {
  if (USE_SQLITE) return [];
  return getAllArticles().map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticleBySlug(slug);

  if (!article) {
    return {
      title: 'Материал не найден',
    };
  }

  return {
    title: `${article.title} | SmartProto`,
    description: article.summary,
    alternates: buildArticleLanguageAlternates({
      articleId: article.id,
      ruSlug: article.slug,
    }),
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInlineText(text: string): string {
  return escapeHtml(text)
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer" class="article-text-link">$1</a>'
    )
    .replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold text-[var(--text)]">$1</strong>')
    .replace(/\*(.+?)\*/g, '<strong class="font-semibold text-[var(--text)]">$1</strong>');
}

interface HeadingItem {
  id: string;
  text: string;
  level: number;
}

function extractHeadings(content: string): HeadingItem[] {
  const lines = content.split('\n');
  const headings: HeadingItem[] = [];
  let index = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('## ')) {
      headings.push({
        id: `heading-${index++}`,
        text: trimmed.replace(/^##\s+/, ''),
        level: 2,
      });
    } else if (trimmed.startsWith('### ')) {
      headings.push({
        id: `heading-${index++}`,
        text: trimmed.replace(/^###\s+/, ''),
        level: 3,
      });
    }
  }

  return headings;
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = getArticleBySlug(slug);

  if (!article) {
    notFound();
  }

  const ui = LOCALE_UI.ru;
  const allArticles = getAllArticles();
  const relatedArticles = getRelatedArticles(article.slug, 3, allArticles);
  const neighbors = buildArticleNeighbors({
    currentSlug: article.slug,
    items: allArticles.map((a) => ({
      slug: a.slug,
      title: a.title,
      href: localeArticlePath('ru', a.slug),
      publishedAt: a.publishedAt,
    })),
  });
  const pagerLabels = {
    previous: ui.prevArticle,
    next: ui.nextArticle,
    alreadyRead: ui.alreadyRead,
    archiveEnd: ui.archiveEnd,
    backToTop: ui.backToTop,
    nav: ui.articleNav,
  };
  const headings = extractHeadings(article.content);
  const showToc = headings.length >= 3;
  const extraImages = (article.images || []).filter((i) => i.role !== 'hero');
  const heroUrl = article.images?.find((i) => i.role === 'hero')?.url || article.imageUrl;

  let headingCounter = 0;

  const renderBlock = (block: string, index: number): ReactElement | null => {
    const trimmedBlock = block.trim();

    if (!trimmedBlock) {
      return null;
    }

    if (trimmedBlock.startsWith('## ')) {
      const headingText = trimmedBlock.replace(/^##\s+/, '');
      const headingId = `heading-${headingCounter++}`;
      return (
        <h2 key={index} id={headingId} className="scroll-mt-6 font-serif text-2xl font-bold text-[var(--text)] mt-8 mb-4">
          {headingText}
        </h2>
      );
    }

    if (trimmedBlock.startsWith('### ')) {
      const headingText = trimmedBlock.replace(/^###\s+/, '');
      const headingId = `heading-${headingCounter++}`;
      return (
        <h3 key={index} id={headingId} className="scroll-mt-6 font-serif text-xl font-bold text-[var(--text)] mt-6 mb-3">
          {headingText}
        </h3>
      );
    }

    const lines = trimmedBlock.split('\n');
    const isBulletList = lines.every((line) => /^[-*]\s/.test(line));
    const isNumberedList = lines.every((line) => /^\d+\.\s/.test(line));

    if (isBulletList || isNumberedList) {
      const ListTag = isNumberedList ? 'ol' : 'ul';

      return (
        <ListTag
          key={index}
          className={`my-4 space-y-2 pl-6 text-[var(--text)] ${isNumberedList ? 'list-decimal' : 'list-disc'}`}
        >
          {lines.map((line, lineIndex) => (
            <li
              key={lineIndex}
              dangerouslySetInnerHTML={{
                __html: formatInlineText(line.replace(/^[-*]\s|^\d+\.\s/, '')),
              }}
            />
          ))}
        </ListTag>
      );
    }

    return (
      <p
        key={index}
        className="mb-6 text-[18px] leading-[1.68] text-[var(--text)]"
        dangerouslySetInnerHTML={{
          __html: formatInlineText(trimmedBlock).replace(/\n/g, '<br />'),
        }}
      />
    );
  };

  const contentBlocks = article.content.split('\n\n').filter(Boolean);

  const relatedBlock =
    relatedArticles.length > 0 ? (
      <section>
        <h2 className="mb-4 font-serif text-lg font-bold text-[var(--text)]">{ui.related}</h2>
        <div className="space-y-5">
          {(() => {
            const fallbackMap = assignFallbackAssets(relatedArticles);
            const usedExact = new Set<string>();
            return relatedArticles.map((rel) => {
              const display = displayHeroUrl(rel);
              let imageUrl = display || undefined;
              if (imageUrl) {
                if (usedExact.has(imageUrl)) imageUrl = undefined;
                else usedExact.add(imageUrl);
              }
              const fb =
                fallbackMap.get(rel.slug) ||
                resolveVisualFallback({
                  slug: rel.slug,
                  title: rel.title,
                  category: rel.category,
                  tags: rel.tags,
                  summary: rel.summary,
                  agentId: rel.agentId,
                });
              return (
                <Link
                  key={rel.slug}
                  href={`/articles/${rel.slug}`}
                  className="group flex gap-3 border-b border-[var(--border)] pb-5 last:border-b-0"
                >
                  <MediaThumb
                    imageUrl={imageUrl}
                    slug={rel.slug}
                    title={rel.title}
                    category={rel.category}
                    tags={rel.tags}
                    summary={rel.summary}
                    agentId={rel.agentId}
                    fallbackSpec={imageUrl ? undefined : fb}
                    className="h-16 w-16 aspect-square"
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                      {inferPublicCategory({
                        category: rel.category,
                        title: rel.title,
                        tags: rel.tags,
                        summary: rel.summary,
                      })}
                    </div>
                    <h3 className="mt-0.5 line-clamp-2 font-serif text-sm font-bold leading-snug text-[var(--text)] group-hover:text-[var(--accent)]">
                      {rel.title}
                      <ReadBadge slug={rel.slug} label={ui.alreadyRead} />
                    </h3>
                    <div className="mt-1 text-[10px] text-[var(--muted)]">
                      {formatPublishedAt(rel.publishedAt)} • {rel.readTime}
                    </div>
                  </div>
                </Link>
              );
            });
          })()}
        </div>
      </section>
    ) : null;

  return (
    <main className="min-h-screen bg-[var(--bg)] py-8 text-[var(--text)] transition-colors">
      <MarkArticleRead slug={article.slug} />
      <BackToTop label={ui.backToTop} />
      <div className="mx-auto w-full max-w-[1580px] px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--muted)] transition hover:text-[var(--text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            На главную
          </Link>
          <LanguageSwitcher
            activeLocale="ru"
            articleLinks={articleSwitcherLinks({
              articleId: article.id,
              ruSlug: article.slug,
            })}
          />
        </div>

        <article>
          {/* 1. Category */}
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
            {article.category}
          </div>

          {/* 2. Title */}
          <h1 className="mt-3 font-serif text-3xl font-bold leading-tight text-[var(--text)] sm:text-4xl lg:text-5xl">
            {article.title}
          </h1>

          {/* 3. Lead */}
          <p className="mt-4 text-lg leading-relaxed text-[var(--muted)]">
            {article.summary}
          </p>

          {/* 4. Byline · date · read time */}
          <div className="mt-4 flex flex-wrap items-center gap-4 border-b border-[var(--border)] pb-6 text-xs text-[var(--muted)]">
            <span>{formatAuthorCredit(resolveAuthorForArticle(article).name, formatPublishedAt(article.publishedAt))}</span>
            {/^AUTHOR_ARTICLE$/i.test(article.category) ? (
              <>
                <span>•</span>
                <span>Авторская статья</span>
              </>
            ) : /^COLUMN$/i.test(article.category) ? (
              <>
                <span>•</span>
                <span>Колонка</span>
              </>
            ) : /^OPINION$/i.test(article.category) ? (
              <>
                <span>•</span>
                <span>Мнение</span>
              </>
            ) : /^REVIEW$/i.test(article.category) ? (
              <>
                <span>•</span>
                <span>Обзор</span>
              </>
            ) : /^REVIEW_OPINION$/i.test(article.category) ? (
              <>
                <span>•</span>
                <span>Обзор / мнение</span>
              </>
            ) : null}
            <span>•</span>
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {article.readTime}
            </span>
          </div>

          <div className={heroUrl ? 'my-8' : 'my-5'}>
            <MediaPlaceholder
              slug={article.slug}
              category={article.category}
              title={article.title}
              tags={article.tags}
              summary={article.summary}
              agentId={article.agentId}
              imageUrl={preferExactHeroUrl(article)}
              description={heroUrl ? 'Иллюстрация к материалу' : undefined}
              aspectRatio={heroUrl ? 'aspect-[16/8]' : 'aspect-[16/7]'}
              compactFallback={!heroUrl}
            />
          </div>
          {extraImages.length > 0 ? (
            <div className="mb-8 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {extraImages.map((img) => (
                <div
                  key={img.url}
                  className="overflow-hidden rounded border border-[var(--border)] bg-[var(--surface)]"
                >
                  <img src={img.url} alt="" className="aspect-square h-full w-full object-cover" />
                </div>
              ))}
            </div>
          ) : null}

          {/* Desktop: related + ads on the left, body to the right edge.
              Phone: full-width body, photos already above, ads below. */}
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(240px,300px)_minmax(0,1fr)] lg:gap-10">
            <aside className="order-2 space-y-8 lg:order-1 lg:sticky lg:top-20 lg:self-start">
              {relatedBlock}
              <AdRail slot="article-left" label={ui.adSlot} className="hidden lg:block" />
            </aside>
            <div className="order-1 min-w-0 lg:order-2">
              {/* 6. Table of Contents (TOC) - ONLY if at least 3 headings */}
              {showToc && (
                <div className="mb-8 rounded border border-[var(--border)] bg-[var(--surface)] p-4 text-xs">
                  <h2 className="font-serif text-sm font-bold text-[var(--text)] mb-2">
                    Содержание
                  </h2>
                  <ul className="space-y-1.5 pl-4 list-disc text-[var(--muted)]">
                    {headings.map((h) => (
                      <li key={h.id}>
                        <a
                          href={`#${h.id}`}
                          className="text-[var(--text)] hover:text-[var(--accent)] hover:underline"
                        >
                          {h.text}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 7. Article Body */}
              <div className="article-body">
                {contentBlocks.map((block, index) => renderBlock(block, index))}
              </div>

              {/* Post-read reader feedback (SP-A-052) */}
              <InterestRating
                slug={article.slug}
                title={article.title}
                summary={article.summary}
              />

              {/* 8. Tags / Topic */}
              <div className="mt-8 pt-4 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--muted)]">
                <span>
                  Категория: <strong className="text-[var(--text)] font-semibold">{article.category}</strong>
                </span>
              </div>

              {/* 9. Sources disclosure (SP-A-095) — compact, closed by default */}
              {(() => {
                const sources = disclosureSources({ sourceUrl: article.sourceUrl });
                if (!sources.length) return null;
                return (
                  <details className="source-disclosure mt-8 border-t border-[var(--border)] pt-4 text-sm text-[var(--muted)]">
                    <summary className="cursor-pointer list-none select-none text-[13px] text-[var(--muted)] hover:text-[var(--text)] [&::-webkit-details-marker]:hidden">
                      <span className="inline-flex items-center gap-1.5">
                        Источники и подтверждения
                        <span
                          aria-hidden
                          className="source-disclosure-chevron text-[10px] leading-none opacity-70"
                        >
                          ▾
                        </span>
                      </span>
                    </summary>
                    <ul className="mt-3 space-y-2.5 text-[13px] leading-relaxed">
                      {sources.map((src) => (
                        <li key={src.url}>
                          <span className="text-[var(--text)]">Источник: {src.label}</span>
                          <br />
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[var(--muted)] underline-offset-2 hover:text-[var(--text)] hover:underline"
                          >
                            Оригинальная публикация ↗
                          </a>
                        </li>
                      ))}
                    </ul>
                  </details>
                );
              })()}

              <ArticlePager
                currentSlug={article.slug}
                newer={neighbors.newer}
                older={neighbors.older}
                labels={pagerLabels}
              />
            </div>
          </div>
          <AdRail slot="article-bottom" label={ui.adSlot} className="mt-10 lg:hidden" />
        </article>
      </div>
    </main>
  );
}
