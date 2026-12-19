import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';

export interface ComfortMessage {
  tribute_id: number;
  member_id: number;
  submitted_by_name: string;
  submitted_by_church: string | null;
  submitted_by_conference: string | null;
  relationship: string | null;
  tribute_text: string;
  created_at: string;
  member_name: string;
  member_surname: string;
}

interface ComfortResponse {
  messages: ComfortMessage[];
}

const DISTRICT_MESSAGE =
  'The 19th Episcopal District YPD extends our deepest condolences to the family, friends, and fellow members of our departed loved ones. Their faith, service, and love remain in our hearts.';

/** Shows one approved word of comfort at a time and fades to the next every few seconds. */
export default function WordsOfComfort() {
  const { data, isLoading } = useQuery({
    queryKey: ['public', 'comfort'],
    queryFn: () => apiFetch<ComfortResponse>('/public?view=comfort'),
    refetchOnWindowFocus: false,
  });

  const messages = data?.messages ?? [];
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
  }, [messages.length]);

  useEffect(() => {
    if (messages.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((i) => (i + 1) % messages.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [messages.length]);

  if (isLoading) {
    return (
      <div className="mg-comfort-box text-center text-muted">
        <div className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
        Loading words of comfort…
      </div>
    );
  }

  const current = messages.length > 0 ? messages[index % messages.length] : null;

  return (
    <div className="mg-comfort-box" aria-live="polite">
      {current ? (
        <div key={current.tribute_id} className="mg-comfort-slide">
          <blockquote className="blockquote mb-2">
            <i className="fa-solid fa-quote-left me-2 text-gold" />
            {current.tribute_text}
          </blockquote>
          <footer className="blockquote-footer mb-0">
            {current.submitted_by_name}
            {current.relationship ? ` · ${current.relationship}` : ''} · for{' '}
            {current.member_name} {current.member_surname}
          </footer>
        </div>
      ) : (
        <div key="district" className="mg-comfort-slide">
          <blockquote className="blockquote mb-0">{DISTRICT_MESSAGE}</blockquote>
        </div>
      )}
      {messages.length > 1 && (
        <div className="mg-comfort-dots mt-3" aria-hidden="true">
          {messages.map((m, i) => (
            <span key={m.tribute_id} className={i === index % messages.length ? 'active' : ''} />
          ))}
        </div>
      )}
    </div>
  );
}
