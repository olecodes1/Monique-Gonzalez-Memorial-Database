import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { formatDate } from '../lib/format';

interface RotatorResponse {
  slides: Array<{
    detail_id: number;
    member_id: number;
    name: string;
    surname_name: string;
    date_of_passing: string;
    place_of_passing: string | null;
    included_in_service: string;
    tribute_summary: string | null;
    memorial_year: number | null;
    conference_name: string | null;
  }>;
  total: number;
  step: number;
  index: number;
  slide: {
    detail_id: number;
    member_id: number;
    name: string;
    surname_name: string;
    date_of_passing: string;
    place_of_passing: string | null;
    included_in_service: string;
    tribute_summary: string | null;
    memorial_year: number | null;
    conference_name: string | null;
  } | null;
}

export default function PublicRotatorPage() {
  const [slide, setSlide] = useState<RotatorResponse['slide']>(null);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [statusText, setStatusText] = useState('');
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const currentRef = useRef(step);

  async function load(s: number) {
    try {
      const data = await apiFetch<RotatorResponse>(`/public/rotator?s=${s}`);
      setSlide(data.slide);
      setStatusText('');
      return data.total;
    } catch (err) {
      setStatusText(err instanceof Error ? err.message : 'Rotator unavailable.');
      return 0;
    } finally {
      setLoading(false);
    }
  }

  function startAuto() {
    if (intervalRef.current) return;
    intervalRef.current = setInterval(() => {
      const next = (currentRef.current + 1);
      setStep(next);
      currentRef.current = next;
      load(next);
    }, 4000);
  }

  function stopAuto() {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }

  useEffect(() => {
    currentRef.current = step;
    setLoading(true);
    load(step).then((total) => {
      if (total > 0) startAuto();
    });
    return () => stopAuto();
  }, [step]);

  return (
    <div className="public-rotator">
      <nav aria-label="breadcrumb" className="mb-3">
        <ol className="breadcrumb small mb-0">
          <li className="breadcrumb-item">
            <Link to="/">Home</Link>
          </li>
          <li className="breadcrumb-item active">In Memoriam</li>
        </ol>
      </nav>

      <div className="row justify-content-center">
        <div className="col-lg-8 col-xl-7">
          {loading ? (
            <div className="text-center py-4 text-muted">
              <div className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
              Loading condolences…
            </div>
          ) : statusText ? (
            <div className="alert alert-warning text-center mb-0">{statusText}</div>
          ) : slide ? (
            <div className="card mg-card mb-4">
              <div className="card-body">
                <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
                  <div className="h5 mb-0">
                    <i className="fa-solid fa-cross me-2 text-gold" />
                    In Memoriam
                  </div>
                  <div className="text-muted small">
                    {slide.memorial_year ? `Memorial ${slide.memorial_year}` : 'In Loving Memory'}
                    {slide.conference_name ? ` — ${slide.conference_name}` : ''}
                  </div>
                </div>

                <h2 className="mg-profile-name mb-1">
                  {slide.name} {slide.surname_name}
                </h2>

                <div className="mb-3">
                  <span className="badge bg-dark">
                    <i className="fa-solid fa-calendar-day me-1" />
                    Passed {formatDate(slide.date_of_passing)}
                  </span>
                  {slide.place_of_passing && (
                    <span className="badge bg-secondary ms-2">{slide.place_of_passing}</span>
                  )}
                  <span className="badge bg-warning text-dark ms-2">{slide.included_in_service}</span>
                </div>

                {slide.tribute_summary && (
                  <blockquote className="blockquote fst-italic mb-0" style={{ fontSize: '1.05rem', lineHeight: 1.7, whiteSpace: 'pre-line' }}>
                    “{slide.tribute_summary}”
                  </blockquote>
                )}
              </div>
            </div>
          ) : (
            <div className="card mg-card mb-4">
              <div className="card-body text-center py-4 text-muted">
                No condolence slides are available at the moment.
              </div>
            </div>
          )}

          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
            <div className="small text-muted">
              Showing {slide ? 1 : 0} of {slide ? (step + 1) : 0}
            </div>
            <div className="d-flex gap-2">
              <Link to="/memorials" className="btn btn-outline-secondary btn-sm">
                <i className="fa-solid fa-list me-1" />
                All Deceased
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}