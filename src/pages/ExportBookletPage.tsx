import { useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Loading } from '../components/Loading';
import { apiFetch, qs } from '../lib/api';
import { formatDate, initials } from '../lib/format';
import type { ReportData, ReportRecord } from '../lib/types';

export default function ExportBookletPage() {
  const [searchParams] = useSearchParams();

  const year = searchParams.get('year') || String(new Date().getFullYear());
  const conferenceId = searchParams.get('conference_id') || '';
  const component = searchParams.get('component') || '';
  const status = searchParams.get('status') ?? 'Yes';

  useEffect(() => {
    document.body.classList.add('booklet-page');
    return () => document.body.classList.remove('booklet-page');
  }, []);

  const query = qs({ year, conference_id: conferenceId, component, status, export: '1' });
  const { data, isLoading, error } = useQuery({
    queryKey: ['report-export', year, conferenceId, component, status],
    queryFn: () => apiFetch<ReportData>(`/reports/memorial${query}`),
  });

  const grouped = useMemo(() => {
    const map = new Map<string, ReportRecord[]>();
    for (const r of data?.records ?? []) {
      const key = r.conference_name || '(Unknown Conference)';
      const list = map.get(key) ?? [];
      list.push(r);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [data]);

  const backParams = qs({ year, conference_id: conferenceId, component, status });
  const count = data?.records.length ?? 0;

  return (
    <>
      <div className="export-nav">
        <Link to={`/reports${backParams}`}>← Back to Reports</Link>
        <div>
          <strong>MG Memorial {year}</strong> — {count} member{count !== 1 ? 's' : ''}
        </div>
        <button type="button" className="btn-print" onClick={() => window.print()}>
          Print / Save as PDF
        </button>
      </div>

      {isLoading && <Loading />}
      {error && (
        <div className="alert alert-danger">{error instanceof Error ? error.message : 'Could not generate booklet.'}</div>
      )}

      {data && (
        <>
          <div className="cover-page">
            <div className="dove">🕊</div>
            <h1>
              Monique Gonzalez
              <br />
              Memorial Service
            </h1>
            <h2>
              19th Episcopal District
              <br />
              Young People&apos;s Division
            </h2>
            <div className="year-badge">Memorial Year {year}</div>
            <div className="subtitle">“In memory of those who have gone on to glory.”</div>
            {count > 0 && (
              <div className="count-line">
                Honouring <strong>{count}</strong> beloved member{count !== 1 ? 's' : ''}
              </div>
            )}
          </div>

          {count > 0 ? (
            grouped.map(([confName, members]) => (
              <div key={confName}>
                <div className="conf-header">
                  {confName} — {members.length} member{members.length !== 1 ? 's' : ''}
                </div>
                {members.map((r) => (
                  <div key={r.member_id} className="member-entry">
                    <div>
                      {r.profile_photo_path ? (
                        <img src={r.profile_photo_path} alt="" className="member-photo" />
                      ) : (
                        <div className="photo-placeholder">{initials(r.name, r.surname_name)}</div>
                      )}
                    </div>
                    <div>
                      <h3 className="member-name">
                        {r.surname_name}, {r.name}
                        {r.preferred_name && (
                          <span style={{ fontSize: '1rem', fontWeight: 400, color: '#6b7280' }}>
                            {' '}
                            “{r.preferred_name}”
                          </span>
                        )}
                      </h3>
                      <div className="member-meta">
                        {r.dob && (
                          <>
                            <strong>Born:</strong> {formatDate(r.dob)} &nbsp;&nbsp;
                          </>
                        )}
                        {r.date_of_passing && (
                          <>
                            <strong>Passed:</strong> {formatDate(r.date_of_passing)}
                            {r.age_at_passing ? ` (age ${r.age_at_passing})` : ''}
                          </>
                        )}
                        <br />
                        <strong>Church:</strong> {r.church_name || '—'} &nbsp;&nbsp;
                        {r.component && (
                          <>
                            <strong>Component:</strong> {r.component} &nbsp;&nbsp;
                          </>
                        )}
                        {r.years_in_ypd ? (
                          <>
                            <strong>YPD Service:</strong> {r.years_in_ypd} years
                          </>
                        ) : null}
                      </div>
                      {r.tribute_summary && (
                        <div className="member-tribute" style={{ whiteSpace: 'pre-line' }}>
                          {r.tribute_summary}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ))
          ) : (
            <div style={{ textAlign: 'center', padding: '3rem', color: '#6b7280' }}>
              No approved records found for {year}.
            </div>
          )}

          <div className="footer-line">
            Monique Gonzalez Memorial System — 19th Episcopal District YPD — Generated{' '}
            {new Date().toLocaleString('en-GB', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
            })}
          </div>
        </>
      )}
    </>
  );
}
