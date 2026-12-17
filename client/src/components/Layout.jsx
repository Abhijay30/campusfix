import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ROLES } from '../constants';
import useAuth from '../hooks/useAuth';
import { Avatar } from './ui';

const TICKETS_LABEL = {
  student: 'My tickets',
  staff: 'My assignments',
  admin: 'All tickets',
};

export function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="currentColor" />
        <path
          d="M9 17.5l4.5 4.5L23 11"
          fill="none"
          stroke="#fff"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      CampusFix
    </span>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const canReport = user.role === 'student' || user.role === 'admin';

  const links = [
    { to: '/', label: 'Dashboard' },
    { to: '/tickets', label: TICKETS_LABEL[user.role] },
    ...(canReport ? [{ to: '/tickets/new', label: 'Report an issue' }] : []),
    ...(user.role === 'admin' ? [{ to: '/team', label: 'Team' }] : []),
  ];

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="sidebar-inner">
          <Logo />
          <nav className="nav" aria-label="Main">
            {links.map((link) => (
              <NavLink key={link.to} to={link.to} end>
                {link.label}
              </NavLink>
            ))}
          </nav>
          <div className="me">
            <Avatar name={user.name} />
            <div className="me-text">
              <strong>{user.name}</strong>
              <span>{ROLES[user.role]}</span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                logout();
                navigate('/login');
              }}
            >
              Log out
            </button>
          </div>
        </div>
      </aside>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
