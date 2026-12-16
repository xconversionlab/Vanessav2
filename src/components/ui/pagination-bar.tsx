import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function PaginationBar({
  page,
  pageSize,
  totalCount,
  buildHref,
}: {
  page: number;
  pageSize: number;
  totalCount: number;
  buildHref: (targetPage: number) => string;
}) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  if (totalCount <= pageSize && page === 1) {
    return null;
  }

  const start = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(totalCount, page * pageSize);

  return (
    <nav
      aria-label="Pagination"
      className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-xs text-text-secondary"
    >
      <p className="font-mono tabular-nums">
        Showing <span className="font-semibold text-text-primary">{start}</span>–
        <span className="font-semibold text-text-primary">{end}</span> of{" "}
        <span className="font-semibold text-text-primary">{totalCount}</span>
      </p>

      <div className="flex items-center gap-2">
        {page > 1 ? (
          <Link
            href={buildHref(page - 1)}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border bg-background px-3 py-1.5 font-medium text-text-primary transition hover:border-accent-primary whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Previous
          </Link>
        ) : (
          <span className="inline-flex min-h-9 cursor-not-allowed items-center gap-1 rounded-lg border border-border/60 bg-background/50 px-3 py-1.5 font-medium text-text-secondary/50 whitespace-nowrap shrink-0">
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Previous
          </span>
        )}

        <span className="px-2 font-mono tabular-nums text-text-primary">
          Page {page} / {totalPages}
        </span>

        {page < totalPages ? (
          <Link
            href={buildHref(page + 1)}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border bg-background px-3 py-1.5 font-medium text-text-primary transition hover:border-accent-primary whitespace-nowrap shrink-0"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : (
          <span className="inline-flex min-h-9 cursor-not-allowed items-center gap-1 rounded-lg border border-border/60 bg-background/50 px-3 py-1.5 font-medium text-text-secondary/50 whitespace-nowrap shrink-0">
            Next
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        )}
      </div>
    </nav>
  );
}
