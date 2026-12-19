import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { roleLabel } from '../lib/format';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [navOpen, setNavOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [query, setQuery] = useState('');
  const adminRef = useRef<HTMLLIElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setNavOpen(false);
    setAdminOpen(false);
    setUserOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      const target = e.target as Node;
      if (adminRef.current && !adminRef.current.contains(target)) setAdminOpen(false);
      if (userRef.current && !userRef.current.contains(target)) setUserOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    navigate(`/search?q=${encodeURIComponent(q)}`);
    setQuery('');
  }

  async function onLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  const linkClass = ({ isActive }: { isActive: boolean }) => `nav-link${isActive ? ' active' : ''}`;

  return (
    <div className="app-shell">
      <nav className="navbar navbar-expand-lg mg-navbar">
        <div className="container-fluid px-4">
          <Link className="navbar-brand d-flex align-items-center gap-2" to="/">
            <i className="fa-solid fa-dove" />
            <span className="fw-semibold">MG Memorial</span>
          </Link>

          <button
            className="navbar-toggler border-0"
            type="button"
            aria-label="Toggle navigation"
            aria-expanded={navOpen}
            onClick={() => setNavOpen((v) => !v)}
          >
            <i className="fa-solid fa-bars text-white" />
          </button>

          <div className={`collapse navbar-collapse${navOpen ? ' show' : ''}`}>
            {user && (
              <>
                <ul className="navbar-nav me-auto mb-2 mb-lg-0">
                  <li className="nav-item">
                    <NavLink to="/" end className={linkClass}>
                      <i className="fa-solid fa-gauge-high fa-sm me-1" />
                      Dashboard
                    </NavLink>
                  </li>
                  <li className="nav-item">
                    <NavLink to="/members" className={linkClass}>
                      <i className="fa-solid fa-users fa-sm me-1" />
                      Members
                    </NavLink>
                  </li>
                  <li className="nav-item">
                    <NavLink to="/deceased" className={linkClass}>
                      <i className="fa-solid fa-cross fa-sm me-1" />
                      Deceased
                    </NavLink>
                  </li>
                  <li className="nav-item">
                    <NavLink to="/gallery" className={linkClass}>
                      <i className="fa-solid fa-images fa-sm me-1" />
                      Gallery
                    </NavLink>
                  </li>
                  <li className="nav-item">
                    <NavLink to="/tributes" className={linkClass}>
                      <i className="fa-solid fa-heart fa-sm me-1" />
                      Tributes
                    </NavLink>
                  </li>
                  <li className="nav-item">
                    <NavLink to="/reports" className={linkClass}>
                      <i className="fa-solid fa-file-lines fa-sm me-1" />
                      Reports
                    </NavLink>
                  </li>
                  {user.role === 'superadmin' && (
                    <li className="nav-item mg-dropdown" ref={adminRef}>
                      <button
                        type="button"
                        className="nav-link btn btn-link"
                        onClick={() => setAdminOpen((v) => !v)}
                      >
                        <i className="fa-solid fa-tools fa-sm me-1" />
                        Admin
                      </button>
                      {adminOpen && (
                        <div className="mg-dropdown-menu dark">
                          <Link className="mg-dropdown-item" to="/recycle-bin">
                            <i className="fa-solid fa-trash-restore fa-sm me-1" />
                            Recycle Bin
                          </Link>
                          <Link className="mg-dropdown-item" to="/search">
                            <i className="fa-solid fa-magnifying-glass fa-sm me-1" />
                            Search
                          </Link>
                        </div>
                      )}
                    </li>
                  )}
                </ul>

                <div className="d-flex align-items-center gap-3">
                  <form onSubmit={onSearch} className="d-none d-lg-flex">
                    <div className="input-group input-group-sm">
                      <input
                        type="text"
                        className="form-control mg-search-input"
                        placeholder="Search members…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                      <button className="btn btn-outline-light btn-sm" type="submit" aria-label="Search">
                        <i className="fa-solid fa-magnifying-glass" />
                      </button>
                    </div>
                  </form>

                  <div className="mg-dropdown" ref={userRef}>
                    <button
                      type="button"
                      className="btn btn-sm mg-user-btn"
                      onClick={() => setUserOpen((v) => !v)}
                    >
                      <i className="fa-solid fa-circle-user me-1" />
                      {user.full_name || user.username}
                      <i className="fa-solid fa-caret-down ms-1" />
                    </button>
                    {userOpen && (
                      <div className="mg-dropdown-menu dark">
                        <span className="d-block px-3 py-1 small" style={{ color: 'rgba(255,255,255,0.55)' }}>
                          {roleLabel(user.role)}
                        </span>
                        <hr className="my-1" style={{ borderColor: 'rgba(255,255,255,0.15)' }} />
                        <Link className="mg-dropdown-item" to="/change-password">
                          <i className="fa-solid fa-key fa-sm me-1" />
                          Change Password
                        </Link>
                        <button type="button" className="mg-dropdown-item" onClick={onLogout}>
                          <i className="fa-solid fa-right-from-bracket fa-sm me-1" />
                          Logout
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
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
          <span className="small">v1.0 © {new Date().getFullYear()}</span>
        </div>
      </footer>
    </div>
  );
}
