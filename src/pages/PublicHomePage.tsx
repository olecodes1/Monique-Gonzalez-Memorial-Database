import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import MemorialCard, { type DeceasedCardItem } from '../components/MemorialCard';
import WordsOfComfort from '../components/WordsOfComfort';
import { apiFetch } from '../lib/api';

interface PublicMemorialsResponse {
  deceased: DeceasedCardItem[];
}

export default function PublicHomePage() {
  const { data } = useQuery({
    queryKey: ['public', 'memorials', 'recent'],
    queryFn: () => apiFetch<PublicMemorialsResponse>('/public?view=memorials'),
  });

  const recent = (data?.deceased ?? []).slice(0, 6);

  return (
    <div className="public-home">
      <section className="card mg-card mb-4 mg-public-hero">
        <div className="card-body p-4 p-lg-5 text-center">
          <div className="mg-public-hero-icon mb-3">
            <i className="fa-solid fa-dove fa-2x" />
          </div>
          <h1 className="display-6 fw-bold mb-2">Monique Gonzalez Memorial System</h1>
          <p className="lead mb-4">
            Honouring the lives and legacy of departed members of the 19th Episcopal District YPD.
          </p>
          <div className="d-flex justify-content-center gap-2 flex-wrap">
            <Link to="/memorials" className="btn btn-mg-primary">
              <i className="fa-solid fa-cross me-1" />
              View the Deceased Members
            </Link>
            <Link to="/about" className="btn btn-outline-secondary">
              <i className="fa-solid fa-circle-info me-1" />
              About This Site
            </Link>
          </div>
        </div>
      </section>

      <div className="row g-4 mb-4">
        <div className="col-lg-7">
          <div className="card mg-card h-100">
            <div className="card-header">
              <h5 className="mb-0">
                <i className="fa-solid fa-book-open me-2 text-gold" />
                About This Memorial
              </h5>
            </div>
            <div className="card-body">
              <p className="mb-2">
                This site remembers members of the Young People&apos;s Department (YPD) in the 19th
                Episcopal District who have passed away. It is a place to read their stories, view
                photographs and documents, and share words of comfort with their families.
              </p>
              <p className="mb-3 text-muted">
                Families and friends may leave a short message of condolence on each profile. Every
                message is reviewed before it is shown.
              </p>
              <Link to="/about" className="btn btn-sm btn-outline-secondary">
                Read more about the site
              </Link>
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          <div className="card mg-card h-100">
            <div className="card-header">
              <h5 className="mb-0">
                <i className="fa-solid fa-heart me-2 text-gold" />
                Words of Comfort
              </h5>
            </div>
            <div className="card-body">
              <WordsOfComfort />
            </div>
          </div>
        </div>
      </div>

      <section>
        <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
          <h3 className="mb-0">
            <i className="fa-solid fa-cross me-2 text-gold" />
            Remembering Our Departed
          </h3>
          <Link to="/memorials" className="btn btn-sm btn-outline-secondary">
            View all
          </Link>
        </div>
        {recent.length > 0 ? (
          <div className="row g-4">
            {recent.map((item) => (
              <div key={item.member_id} className="col-sm-6 col-md-4 col-xl-3">
                <MemorialCard item={item} to={`/memorials/${item.member_id}`} showService={false} />
              </div>
            ))}
          </div>
        ) : (
          <div className="card mg-card">
            <div className="card-body text-center text-muted py-5">
              <i className="fa-solid fa-inbox fa-2x mb-2 d-block" />
              Memorial records will appear here once they are added.
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
