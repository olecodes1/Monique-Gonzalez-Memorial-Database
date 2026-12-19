import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Loading } from '../components/Loading';
import { useToast } from '../components/Toast';
import { apiFetch, uploadToBlob, validateFile } from '../lib/api';
import type { Member } from '../lib/types';

export default function AddDocumentPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const { data, isLoading, error: loadError } = useQuery({
    queryKey: ['member', id],
    queryFn: () => apiFetch<{ member: Member }>(`/members/${id}`),
    enabled: Boolean(id),
  });

  const [title, setTitle] = useState('');
  const [docType, setDocType] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function onFileChange(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] || null;
    if (!f) {
      setFile(null);
      return;
    }
    const problem = validateFile(f, 'documents');
    if (problem) {
      setError(problem);
      setFile(null);
      e.target.value = '';
      return;
    }
    setError('');
    setFile(f);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!title.trim()) {
      setError('Document title is required.');
      return;
    }
    if (!docType) {
      setError('Document type has an invalid value.');
      return;
    }
    if (!file) {
      setError('Please select a PDF file to upload.');
      return;
    }
    setSubmitting(true);
    try {
      const uploaded = await uploadToBlob(file, 'documents', 'documents');
      await apiFetch('/documents', {
        method: 'POST',
        body: {
          member_id: Number(id),
          document_type: docType,
          title: title.trim(),
          description: description || null,
          file_path: uploaded.url,
          file_size_bytes: uploaded.size,
        },
      });
      toast.notify('success', 'Document uploaded successfully.');
      navigate(`/admin/members/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (isLoading) return <Loading />;
  if (loadError || !data?.member) {
    return <div className="alert alert-danger">{loadError instanceof Error ? loadError.message : 'Member not found.'}</div>;
  }

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2 className="mg-page-title">
          <i className="fa-solid fa-file-pdf me-2" />
          Upload Document
        </h2>
        <Link to={`/admin/members/${id}`} className="btn btn-sm btn-outline-secondary">
          <i className="fa-solid fa-arrow-left me-1" />
          Back to Profile
        </Link>
      </div>

      <p className="text-muted mb-4">
        Uploading document for:{' '}
        <strong>
          {data.member.name} {data.member.surname_name}
        </strong>
      </p>

      <div className="card mg-card" style={{ maxWidth: 600 }}>
        <div className="card-body">
          {error && (
            <div className="alert alert-danger py-2" role="alert">
              {error}
            </div>
          )}
          <form onSubmit={onSubmit} noValidate>
            <div className="mb-3">
              <label className="form-label fw-semibold">
                Document Title <span className="text-danger">*</span>
              </label>
              <input type="text" className="form-control" maxLength={255} value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>

            <div className="mb-3">
              <label className="form-label fw-semibold">
                Document Type <span className="text-danger">*</span>
              </label>
              <select className="form-select" value={docType} onChange={(e) => setDocType(e.target.value)} required>
                <option value="">— Select —</option>
                <option value="funeral_programme">Funeral Programme</option>
                <option value="order_of_service">Order of Service</option>
                <option value="obituary">Obituary</option>
                <option value="tribute_booklet">Tribute Booklet</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div className="mb-3">
              <label className="form-label fw-semibold">Description</label>
              <textarea className="form-control" rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>

            <div className="mb-4">
              <label className="form-label fw-semibold">
                PDF File <span className="text-danger">*</span>
              </label>
              <input type="file" className="form-control" accept=".pdf,application/pdf" onChange={onFileChange} required />
              <div className="form-text">PDF only · Max 25 MB</div>
            </div>

            <div className="d-flex gap-2 justify-content-end">
              <Link to={`/admin/members/${id}`} className="btn btn-outline-secondary">
                Cancel
              </Link>
              <button type="submit" className="btn btn-mg-primary" disabled={submitting}>
                <i className="fa-solid fa-upload me-1" />
                {submitting ? 'Uploading…' : 'Upload Document'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
