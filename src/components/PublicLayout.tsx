import { Link, NavLink, Outlet } from 'react-router-dom';

/** Public site layout. Separate from the admin layout. */
export default function PublicLayout() {
  const linkClass = ({ isActive }: { isActive: boolean }) => `nav-link${isActive ? ' active' : ''}`;

  return (
    <div className="app-shell">
      <nav className="navbar navbar-expand-lg mg-navbar">
        <div className="container-fluid px-4">
          <Link className="navbar-brand d-flex align-items-center gap-2" to="/">
            <i className="fa-solid fa-dove" />
            <span className="fw-semibold">MG Memorial</span>
          </Link>

          <div className="d-flex align-items-center gap-1 order-lg-3">
            <Link to="/login" className="btn btn-sm mg-user-btn">
              <i className="fa-solid fa-lock me-1" />
              Admin
            </Link>
          </div>

          <ul className="navbar-nav mx-auto mb-0">
            <li className="nav-item">
              <NavLink to="/" end className={linkClass}>
                Home
              </NavLink>
            </li>
            <li className="nav-item">
              <NavLink to="/about" className={linkClass}>
                About
              </NavLink>
            </li>
            <li className="nav-item">
              <NavLink to="/memorials" className={linkClass}>
                <i className="fa-solid fa-cross fa-sm me-1" />
                In Memoriam
              </NavLink>
            </li>
            <li className="nav-item">
              <NavLink to="/in-memoriam" className={linkClass}>
                <i className="fa-solid fa-dove fa-sm me-1" />
                Condolence Slides
              </NavLink>
            </li>
          </ul>
        </div>
      </nav>

      <main className="app-main container-fluid px-4 py-4">
        <Outlet />
      </main>

      <footer className="mg-footer mt-auto py-3">
        <div className="container-fluid px-4 d-flex justify-content-between align-items-center flex-wrap gap-2">
          <span className="small">
            <i className="fa-solid fa-dove me-1" />
            Monique Gonzalez Memorial System — 19th Episcopal District YPD
          </span>
          <span className="small">In loving memory of our departed members</span>
        </div>
      </footer>
    </div>
  );
}
