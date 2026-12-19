import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Pagination from '../components/Pagination';
import { Loading } from '../components/Loading';
import { useConfirm } from '../components/ConfirmDialog';
import { useToast } from '../components/Toast';
import { apiFetch, qs } from '../lib/api';
import { formatDate } from '../lib/format';
import type { DeletedItem, Meta } from '../lib/types';

interface RecycleResponse {
  items: DeletedItem[];
  meta: Meta;
}

function summarise(item: DeletedItem): string {
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(item.data_json) as Record<string, unknown>;
  } catch {
    data = {};
  }
  switch (item.entity_table) {
    case 'mg_members':
      return `${String(data.name ?? '')} ${String(data.surname_name ?? '')}`.trim();
    case 'mg_tributes':
      return `Tribute by ${String(data.submitted_by_name ?? '?')}`;
    case 'mg_media':
      return `Media: ${String(data.title ?? '?')}`;
    case 'mg_documents':
      return `Document: ${String(data.title ?? '?')}`;
    default:
      return `ID ${item.entity_id}`;
  }
}

export default function RecycleBinPage() {
  const confirm = useConfirm();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);

  const { data, isLoading, error } = useQuery({
    queryKey: ['recycle-bin', page],
    queryFn: () => apiFetch<RecycleResponse>(`/recycle-bin${qs({ page })}`),
  });

  const restoreMutation = useMutation({
    mutationFn: (deletedId: number) =>
      apiFetch<{ message: string }>('/recycle-bin', { method: 'POST', body: { deleted_id: deletedId } }),
    onSuccess: (res) => {
      toast.notify('success', res.message);
      queryClient.invalidateQueries({ queryKey: ['recycle-bin'] });
      queryClient.invalidateQueries({ queryKey: ['members'] });
      queryClient.invalidateQueries({ queryKey: ['media'] });
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['tributes'] });
    },
    onError: (err) => toast.notify('error', err instanceof Error ? err.message : 'Restore failed.'),
  });

  async function onRestore(item: DeletedItem) {
    const yes = await confirm({
      title: 'Restore item',
      message: 'Restore this item?',
      confirmLabel: 'Restore',
      danger: false,
    });
    if (yes) restoreMutation.mutate(item.deleted_id);
  }

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2 className="mg-page-title">
          <i className="fa-solid fa-trash-can me-2" />
          Recycle Bin
          {data && data.meta.total > 0 && (
            <span className="badge bg-danger ms-2 align-middle" style={{ fontSize: '0.55em' }}>
              {data.meta.total}
            </span>
          )}
        </h2>
      </div>

      <div className="alert alert-warning d-flex gap-2 py-2 mb-4">
        <i className="fa-solid fa-triangle-exclamation mt-1" />
        <span>
          Items in the recycle bin have been soft-deleted. They can be restored. Uploaded files are kept in storage
          until permanently purged.
        </span>
      </div>

      <div className="card mg-card">
        <div className="card-body p-0">
          {isLoading && <Loading />}
          {error && (
            <div className="alert alert-danger m-3 mb-0">
              {error instanceof Error ? error.message : 'Could not load recycle bin.'}
            </div>
          )}
          {data && data.items.length > 0 ? (
            <div className="table-responsive">
              <table className="table table-hover table-sm mb-0 align-middle">
                <thead className="table-light">
                  <tr>
                    <th>#</th>
                    <th>Table</th>
                    <th>Entity ID</th>
                    <th>Deleted By</th>
                    <th>Deleted At</th>
                    <th>Summary</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.deleted_id}>
                      <td className="text-muted small">{item.deleted_id}</td>
                      <td>
                        <code className="small">{item.entity_table}</code>
                      </td>
                      <td className="small text-muted">{item.entity_id}</td>
                      <td className="small">{item.deleted_by_name || 'Unknown'}</td>
                      <td className="small">{formatDate(item.deleted_at, true)}</td>
                      <td className="small">
                        {summarise(item)}
                        {item.source_path && (
                          <div className="text-muted" style={{ fontSize: '0.7rem' }}>
                            {item.source_path}
                          </div>
                        )}
                      </td>
                      <td className="text-end">
                        <button
                          type="button"
                          className="btn btn-sm btn-success"
                          disabled={restoreMutation.isPending}
                          onClick={() => onRestore(item)}
                        >
                          <i className="fa-solid fa-rotate-left me-1" />
                          Restore
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            !isLoading &&
            !error && (
              <div className="p-5 text-center text-muted">
                <i className="fa-solid fa-trash-can fa-3x mb-3 d-block" />
                The recycle bin is empty.
              </div>
            )
          )}
        </div>
        {data && data.meta.total_pages > 1 && (
          <div className="card-footer">
            <Pagination meta={data.meta} onPage={setPage} />
          </div>
        )}
      </div>
    </>
  );
}
