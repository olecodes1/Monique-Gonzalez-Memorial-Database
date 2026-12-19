import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Loading } from '../components/Loading';
import { useToast } from '../components/Toast';
import { apiFetch, uploadToBlob, validateFile } from '../lib/api';
import type { Member } from '../lib/types';

const IMAGE_TYPES = 'image/jpeg,image/png,image/webp,image/gif';
const VIDEO_TYPES = 'video/mp4,video/webm,video/quicktime';

export default function AddMediaPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const { data, isLoading, error: loadError } = useQuery({
    queryKey: ['member', id],
    queryFn: () => apiFetch<{ member: Member }>(`/members/${id}`),
    enabled: Boolean(id),
  });

  const [title, setTitle] = useState('');
  const [mediaType, setMediaType] = useState('');
  const [category, setCategory] = useState('');
  const [caption, setCaption] = useState('');
  const [takenDate, setTakenDate] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function onFileChange(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] || null;
    if (!f) {
      setFile(null);
      return;
    }
    const problem = validateFile(f, 'media');
    if (problem) {
      setError(problem);
      setFile(null);
      e.target.value = '';
      return;
    }
    if (mediaType === 'image' && !f.type.startsWith('image/')) {
      setError('Selected media type is Image, but the file is not an image.');
      setFile(null);
      return;
    }
    if (mediaType === 'video' && !f.type.startsWith('video/')) {
      setError('Selected media type is Video, but the file is not a video.');
      setFile(null);
      return;
    }
    setError('');
    setFile(f);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!title.trim()) {
      setError('Title is required.');
      return;
    }
    if (!mediaType) {
      setError('Media type has an invalid value.');
      return;
    }
    if (!file) {
      setError('Please select a file to upload.');
      return;
    }
    setSubmitting(true);
    try {
      const uploaded = await uploadToBlob(file, 'media', 'media');
      await apiFetch('/media', {
        method: 'POST',
        body: {
          member_id: Number(id),
          title: title.trim(),
          media_type: mediaType,
          category: category || null,
          caption: caption || null,
          taken_date: takenDate || null,
          file_path: uploaded.url,
          file_size_bytes: uploaded.size,
        },
      });
      toast.notify('success', 'Media uploaded successfully.');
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
          <i className="fa-solid fa-camera me-2" />
          Add Media
        </h2>
        <Link to={`/admin/members/${id}`} className="btn btn-sm btn-outline-secondary">
          <i className="fa-solid fa-arrow-left me-1" />
          Back to Profile
        </Link>
      </div>

      <p className="text-muted mb-4">
        Uploading media for:{' '}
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
                Title <span className="text-danger">*</span>
              </label>
              <input type="text" className="form-control" maxLength={255} value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>

            <div className="mb-3">
              <label className="form-label fw-semibold">
                Media Type <span className="text-danger">*</span>
              </label>
              <select className="form-select" value={mediaType} onChange={(e) => setMediaType(e.target.value)} required>
                <option value="">— Select type —</option>
                <option value="image">Image (Photo)</option>
                <option value="video">Video</option>
              </select>
            </div>

            <div className="mb-3">
              <label className="form-label fw-semibold">Category</label>
              <select className="form-select" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">— Select —</option>
                <option value="Memorial Service">Memorial Service</option>
                <option value="Portrait">Portrait</option>
                <option value="Life Event">Life Event</option>
                <option value="Convention">Convention</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div className="mb-3">
              <label className="form-label fw-semibold">Caption</label>
              <textarea className="form-control" rows={2} maxLength={500} value={caption} onChange={(e) => setCaption(e.target.value)} />
            </div>

            <div className="mb-3">
              <label className="form-label fw-semibold">Date Taken</label>
              <input type="date" className="form-control" value={takenDate} onChange={(e) => setTakenDate(e.target.value)} />
            </div>

            <div className="mb-4">
              <label className="form-label fw-semibold">
                File <span className="text-danger">*</span>
              </label>
              <input
                type="file"
                className="form-control"
                accept={mediaType === 'video' ? VIDEO_TYPES : mediaType === 'image' ? IMAGE_TYPES : `${IMAGE_TYPES},${VIDEO_TYPES}`}
                onChange={onFileChange}
                required
              />
              <div className="form-text">
                {mediaType === 'video'
                  ? 'Videos: MP4, WEBM, MOV (max 100 MB)'
                  : mediaType === 'image'
                    ? 'Images: JPG, PNG, WEBP, GIF (max 15 MB)'
                    : 'Images: JPG, PNG, WEBP, GIF (max 15 MB) · Videos: MP4, WEBM, MOV (max 100 MB)'}
              </div>
            </div>

            <div className="d-flex gap-2 justify-content-end">
              <Link to={`/admin/members/${id}`} className="btn btn-outline-secondary">
                Cancel
              </Link>
              <button type="submit" className="btn btn-mg-primary" disabled={submitting}>
                <i className="fa-solid fa-upload me-1" />
                {submitting ? 'Uploading…' : 'Upload'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
