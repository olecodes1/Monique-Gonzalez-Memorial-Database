import { Link } from 'react-router-dom';

export default function PublicAboutPage() {
  return (
    <div className="public-about" style={{ maxWidth: 900 }}>
      <div className="card mg-card mb-4">
        <div className="card-body p-4 p-lg-5">
          <h1 className="mg-page-title mb-3">
            <i className="fa-solid fa-dove me-2 text-gold" />
            About the Memorial Site
          </h1>
          <p className="lead">
            The Monique Gonzalez Memorial System exists to honour the lives of deceased members of the
            Young People&apos;s Department (YPD) in the 19th Episcopal District.
          </p>
          <hr />
          <h5 className="mg-section-title">Our Purpose</h5>
          <p>
            When a member passes away, their place in our district should not be forgotten. This site
            gives the district, conferences, churches and families one place to remember them. It is
            used only for deceased members, not for an active membership register.
          </p>

          <h5 className="mg-section-title">What You Can Do Here</h5>
          <ul>
            <li>Read the profile of each departed member.</li>
            <li>View their photographs, memories and obituary or service documents.</li>
            <li>Read the official tribute and words of comfort from the district.</li>
            <li>Leave a short message of encouragement for the family.</li>
          </ul>

          <h5 className="mg-section-title">Words of Comfort</h5>
          <p>
            The words of comfort on this site are approved messages left by visitors. They change every
            few seconds so that more families can be encouraged.
          </p>

          <div className="alert alert-info mt-4">
            <i className="fa-solid fa-heart me-2" />
            &ldquo;Blessed are those who mourn, for they will be comforted.&rdquo;
          </div>

          <Link to="/memorials" className="btn btn-mg-primary">
            <i className="fa-solid fa-cross me-1" />
            View In Memoriam
          </Link>
        </div>
      </div>
    </div>
  );
}
