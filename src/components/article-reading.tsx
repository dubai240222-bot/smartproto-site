'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { pickNeighbor, type ArticleNavItem } from '@/lib/article-neighbors';
import { isArticleRead, loadReadSlugs, markArticleRead } from '@/lib/read-history';

export type ArticlePagerLabels = {
  previous: string;
  next: string;
  alreadyRead: string;
  archiveEnd: string;
  backToTop: string;
  nav: string;
};

export function MarkArticleRead({ slug }: { slug: string }) {
  useEffect(() => {
    markArticleRead(slug);
  }, [slug]);
  return null;
}

export function ReadBadge({ slug, label }: { slug: string; label: string }) {
  const [read, setRead] = useState(false);
  useEffect(() => {
    setRead(isArticleRead(slug));
  }, [slug]);
  if (!read) return null;
  return (
    <span className="ml-1 inline-flex shrink-0 rounded-sm bg-[var(--accent-subtle)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">
      {label}
    </span>
  );
}

function PagerLink({
  item,
  direction,
  labels,
}: {
  item: ArticleNavItem | null;
  direction: 'prev' | 'next';
  labels: ArticlePagerLabels;
}) {
  if (!item) {
    if (direction === 'next') {
      return (
        <p className="text-xs text-[var(--muted)]">{labels.archiveEnd}</p>
      );
    }
    return <span />;
  }
  const isPrev = direction === 'prev';
  return (
    <Link
      href={item.href}
      className={`group flex min-w-0 max-w-sm flex-col gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 transition hover:border-[var(--accent)] hover:text-[var(--accent)] ${
        isPrev ? 'items-start text-left' : 'items-end text-right sm:ml-auto'
      }`}
    >
      <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)] group-hover:text-[var(--accent)]">
        {isPrev ? <ArrowLeft className="h-3 w-3" /> : null}
        {isPrev ? labels.previous : labels.next}
        {isPrev ? null : <ArrowRight className="h-3 w-3" />}
      </span>
      <span className="line-clamp-2 font-serif text-sm font-bold leading-snug text-[var(--text)] group-hover:text-[var(--accent)]">
        {item.title}
        <ReadBadge slug={item.slug} label={labels.alreadyRead} />
      </span>
    </Link>
  );
}

export function ArticlePager({
  currentSlug,
  newer,
  older,
  labels,
}: {
  currentSlug: string;
  newer: ArticleNavItem[];
  older: ArticleNavItem[];
  labels: ArticlePagerLabels;
}) {
  const [read, setRead] = useState<string[]>([]);

  useEffect(() => {
    markArticleRead(currentSlug);
    setRead(loadReadSlugs());
  }, [currentSlug]);

  const prev = pickNeighbor(newer, read, currentSlug);
  const next = pickNeighbor(older, read, currentSlug);

  return (
    <nav
      aria-label={labels.nav}
      className="mt-10 grid grid-cols-1 gap-3 border-t border-[var(--border)] pt-6 sm:grid-cols-2"
    >
      <PagerLink item={prev} direction="prev" labels={labels} />
      <PagerLink item={next} direction="next" labels={labels} />
    </nav>
  );
}

export function BackToTop({ label }: { label: string }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setShow(window.scrollY > 640);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!show) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text)] shadow-sm transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
    >
      <ArrowUp className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}
