import { Link } from 'react-router-dom';

export default function ErrorPage() {
  return (
    <div
      className="d-flex align-items-center justify-content-center flex-column text-center"
      style={{ minHeight: '70vh', color: '#c9a84c' }}
    >
      <div style={{ fontSize: '2.5rem' }}>🕊</div>
      <h1 style={{ color: '#c9a84c', fontSize: '3.5rem', margin: 0 }}>500</h1>
      <h2 style={{ fontWeight: 400, fontSize: '1.3rem', margin: '0.5rem 0 1rem' }}>
        An unexpected error occurred.
      </h2>
      <p className="mb-0">
        Please try again later.
        <br />
        <Link to="/">Return to home</Link>
      </p>
    </div>
  );
}
