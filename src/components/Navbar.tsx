import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, Siren, User, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCompare } from '../context/CompareContext';

export function Navbar() {
  const { user, logout } = useAuth();
  const { items: compareItems } = useCompare();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const portalPath = !user
    ? '/auth'
    : user.role === 'super_admin'
    ? '/super-admin'
    : user.role === 'hospital_admin'
    ? '/admin'
    : user.role === 'doctor'
    ? '/doctor-portal'
    : '/dashboard';

  const portalLabel = !user
    ? 'Sign In'
    : user.role === 'super_admin'
    ? 'Super Admin'
    : user.role === 'hospital_admin'
    ? 'Hospital Admin'
    : user.role === 'doctor'
    ? 'Doctor Portal'
    : 'Dashboard';

  const navLinks = [
    { to: '/assessment', label: 'Symptom Check' },
    { to: '/hospitals', label: 'Hospitals' },
    {
      to: '/compare',
      label: compareItems.length > 0 ? `Compare (${compareItems.length})` : 'Compare',
    },
    { to: portalPath, label: portalLabel },
  ];

  const isActive = (to: string) =>
    location.pathname === to || (to !== '/' && location.pathname.startsWith(to));

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <Link
          to="/"
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#172B4D] whitespace-nowrap shrink-0"
        >
          <span
            className="w-8 h-8 rounded-lg bg-[#1769AA] text-white flex items-center justify-center font-extrabold text-base"
            aria-hidden="true"
          >
            +
          </span>
          <span>SmartCare AI</span>
        </Link>

        {/* Zone 2: Concise single-line navigation links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
                isActive(link.to)
                  ? 'text-[#1769AA] border-[#1769AA]'
                  : 'text-[#4A5D7A] border-transparent hover:text-[#172B4D]'
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Zone 3: Persistent always-visible Emergency CTA + compact session action */}
        <div className="flex items-center gap-3 shrink-0">
          {user && (
            <button
              type="button"
              onClick={handleLogout}
              title={`Sign out (${user.fullName})`}
              aria-label="Sign out"
              className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium text-[#4A5D7A] hover:text-[#172B4D] px-2.5 py-2 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          )}
          <Link
            to="/emergency"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 shadow-xs"
          >
            <Siren className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Emergency</span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg text-[#172B4D] hover:bg-slate-100"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1.5"
        >
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              onClick={() => setMobileOpen(false)}
              className={`block px-3 py-2.5 rounded-lg text-sm font-medium ${
                isActive(link.to)
                  ? 'bg-[#1769AA]/10 text-[#1769AA]'
                  : 'text-[#172B4D] hover:bg-slate-50'
              }`}
            >
              {link.label}
            </Link>
          ))}
          {user ? (
            <div className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-between px-3 py-2">
              <div className="flex items-center gap-2 text-sm text-[#172B4D] truncate">
                <User className="w-4 h-4 text-[#1769AA] shrink-0" aria-hidden="true" />
                <span className="truncate">{user.fullName}</span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="text-xs font-semibold text-[#DC2626] px-2 py-1"
              >
                Sign Out
              </button>
            </div>
          ) : null}
        </nav>
      )}
    </header>
  );
}
