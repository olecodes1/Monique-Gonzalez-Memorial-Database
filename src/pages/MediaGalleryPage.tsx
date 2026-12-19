import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Pagination from '../components/Pagination';
import { Loading } from '../components/Loading';
import { useConfirm } from '../components/ConfirmDialog';
import { useToast } from '../components/Toast';
import { apiFetch, qs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatNumber, truncate } from '../lib/format';
import type { MediaItem, Meta } from '../lib/types';

interface MediaResponse {
  media: MediaItem[];
  categories: string[];
  meta: Meta;
}

export default function MediaGalleryPage() {
  const { user } = useAuth();
  const isViewer = user?.role === 'viewer';
  const confirm = useConfirm();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [type, setType] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ type: '', category: '' });

  const { data, isLoading, error } = useQuery({
    queryKey: ['media', filters, page],
    queryFn: () => apiFetch<MediaResponse>(`/media${qs({ ...filters, page })}`),
  });

  const removeMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/media/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.notify('success', 'Media item removed.');
      queryClient.invalidateQueries({ queryKey: ['media'] });
    },
    onError: (err) => toast.notify('error', err instanceof Error ? err.message : 'Remove failed.'),
  });

  function applyFilters(e: FormEvent) {
    e.preventDefault();
    setPage(1);
    setFilters({ type, category });
  }

  function clearFilters() {
    setType('');
    setCategory('');
    setPage(1);
    setFilters({ type: '', category: '' });
  }

  async function onRemove(item: MediaItem) {
    const yes = await confirm({
      title: 'Remove media',
      message: 'Are you sure you want to delete "this media item"?\n\nThis item will be moved to the Recycle Bin and can be restored by an administrator.',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (yes) removeMutation.mutate(item.media_id);
  }

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2 className="mg-page-title">
          <i className="fa-solid fa-images me-2" />
          Media Gallery
        </h2>
      </div>

      <div className="card mg-card mb-4">
        <div className="card-body">
          <form className="row g-2 align-items-end" onSubmit={applyFilters}>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Type</label>
              <select className="form-select form-select-sm" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">All Media</option>
                <option value="image">Images</option>
                <option value="video">Videos</option>
              </select>
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Category</label>
              <select className="form-select form-select-sm" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">All Categories</option>
                {(data?.categories ?? []).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-auto">
              <button type="submit" className="btn btn-mg-primary btn-sm">
                Filter
              </button>
            </div>
            {(filters.type || filters.category) && (
              <div className="col-auto">
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={clearFilters}>
                  Clear
                </button>
              </div>
            )}
          </form>
        </div>
      </div>

      {isLoading && <Loading />}
      {error && <div className="alert alert-danger">{error instanceof Error ? error.message : 'Could not load media.'}</div>}

      {data && (
        <>
          <p className="text-muted small mb-3">
            {formatNumber(data.meta.total)} item{data.meta.total !== 1 ? 's' : ''}
          </p>
          {data.media.length > 0 ? (
            <>
              <div className="row g-3 mb-4">
                {data.media.map((item) => (
                  <div key={item.media_id} className="col-6 col-md-4 col-xl-3">
                    <div className="card mg-gallery-card h-100">
                      {item.media_type === 'image' ? (
                        <a href={item.file_path} target="_blank" rel="noreferrer">
                          <img
                            src={item.file_path}
                            alt={item.title}
                            className="card-img-top"
                            style={{ height: 160, objectFit: 'cover' }}
                          />
                        </a>
                      ) : (
                        <a href={item.file_path} target="_blank" rel="noreferrer" className="text-decoration-none">
                          <div
                            className="bg-dark text-white d-flex align-items-center justify-content-center"
                            style={{ height: 160 }}
                          >
                            <div className="text-center">
                              <i className="fa-solid fa-film fa-3x mb-1 d-block text-gold" />
                              <small>Video</small>
                            </div>
                          </div>
                        </a>
                      )}
                      <div className="card-body p-2">
                        <div className="fw-semibold small">{item.title}</div>
                        <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                          <Link to={`/admin/members/${item.member_id}`}>
                            {item.surname_name}, {item.name}
                          </Link>
                        </div>
                        {item.category && (
                          <span className="badge bg-secondary" style={{ fontSize: '0.65rem' }}>
                            {item.category}
                          </span>
                        )}
                        {item.caption && (
                          <p className="text-muted mt-1 mb-0" style={{ fontSize: '0.72rem', lineHeight: 1.3 }}>
                            {truncate(item.caption, 80)}
                          </p>
                        )}
                      </div>
                      {!isViewer && (
                        <div className="card-footer p-1 bg-transparent">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger w-100"
                            disabled={removeMutation.isPending}
                            onClick={() => onRemove(item)}
                          >
                            <i className="fa-solid fa-trash fa-xs me-1" />
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <Pagination meta={data.meta} onPage={setPage} />
            </>
          ) : (
            <div className="text-center py-5 text-muted">
              <i className="fa-solid fa-images fa-4x mb-3 d-block" />
              No media found.
            </div>
          )}
        </>
      )}
    </>
  );
}
