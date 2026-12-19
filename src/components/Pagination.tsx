import type { Meta } from '../lib/types';

interface PaginationProps {
  meta: Meta;
  onPage: (page: number) => void;
}

/** Bootstrap pagination with a 5-page window (same as mg_pagination_html). */
export default function Pagination({ meta, onPage }: PaginationProps) {
  if (meta.total_pages <= 1) return null;
  const { page, total_pages: totalPages, has_prev, has_next } = meta;
  const start = Math.max(1, page - 2);
  const end = Math.min(totalPages, page + 2);

  const pages: (number | '…')[] = [];
  if (start > 1) {
    pages.push(1);
    if (start > 2) pages.push('…');
  }
  for (let i = start; i <= end; i++) pages.push(i);
  if (end < totalPages) {
    if (end < totalPages - 1) pages.push('…');
    pages.push(totalPages);
  }

  return (
    <nav aria-label="Pagination">
      <ul className="pagination pagination-sm justify-content-center mb-0">
        <li className={`page-item${has_prev ? '' : ' disabled'}`}>
          <button className="page-link" onClick={() => has_prev && onPage(page - 1)} disabled={!has_prev}>
            « Prev
          </button>
        </li>
        {pages.map((p, idx) =>
          p === '…' ? (
            <li key={`gap-${idx}`} className="page-item disabled">
              <span className="page-link">…</span>
            </li>
          ) : (
            <li key={p} className={`page-item${p === page ? ' active' : ''}`}>
              <button className="page-link" onClick={() => onPage(p)}>
                {p}
              </button>
            </li>
          ),
        )}
        <li className={`page-item${has_next ? '' : ' disabled'}`}>
          <button className="page-link" onClick={() => has_next && onPage(page + 1)} disabled={!has_next}>
            Next »
          </button>
        </li>
      </ul>
    </nav>
  );
}
