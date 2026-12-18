/** Reserved IAB-style slots. Empty until real banners are wired. */

type AdRailSlot = 'article-left' | 'article-bottom';

function SlotBox({
  label,
  heightClass,
}: {
  label: string;
  heightClass: string;
}) {
  return (
    <div
      className={`flex ${heightClass} flex-col items-center justify-start rounded-md border border-dashed border-[var(--border)] bg-[var(--surface)]/50 px-2 py-2`}
    >
      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
        {label}
      </span>
      <div className="mt-2 w-full flex-1 rounded-sm bg-[var(--accent-subtle)]" />
    </div>
  );
}

export function AdRail({
  slot,
  label,
  className = '',
}: {
  slot: AdRailSlot;
  label: string;
  className?: string;
}) {
  const stacked = slot === 'article-left';
  return (
    <aside data-ad-rail={slot} aria-label={label} className={className}>
      <div className="space-y-4">
        <SlotBox label={label} heightClass="min-h-[250px]" />
        <SlotBox label={label} heightClass="min-h-[250px]" />
        {stacked ? <SlotBox label={label} heightClass="min-h-[600px]" /> : null}
      </div>
    </aside>
  );
}
