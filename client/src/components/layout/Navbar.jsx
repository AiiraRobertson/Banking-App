import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { useNotifications } from '../../context/useNotifications';
import ResourcesDropdown from './ResourcesDropdown';
import ThemeToggle from '../ui/ThemeToggle';

export default function Navbar({ onMenuToggle, sidebarOpen }) {
  const { user, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const navigate = useNavigate();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="bg-surface/95 backdrop-blur border-b border-b-primary px-3 sm:px-4 lg:px-8 h-16 flex items-center justify-between gap-2 sticky top-0 z-30">
      <button onClick={onMenuToggle} aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-controls="primary-sidebar" aria-expanded={sidebarOpen} className="lg:hidden p-2 rounded-lg hover:bg-hover">
        <svg className="w-6 h-6 text-t-secondary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      <div className="hidden lg:block">
        <h2 className="text-lg font-semibold tracking-tight text-t-primary">
          {greeting}, {user?.first_name}
        </h2>
      </div>

      <div className="flex items-center gap-1 sm:gap-3 shrink-0">
        <div className="hidden md:block">
          <ResourcesDropdown align="right" compact />
        </div>

        <ThemeToggle />

        <Link to="/notifications" className="relative p-2 rounded-lg hover:bg-hover transition-all duration-200 group">
          <svg className="w-6 h-6 text-t-secondary group-hover:text-indigo-600 group-hover:scale-110 transition-all duration-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
          </svg>
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 w-5 h-5 bg-red-500 text-white text-xs flex items-center justify-center rounded-full animate-pulse">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Link>

        <div className="relative">
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            aria-expanded={dropdownOpen}
            aria-haspopup="menu"
            aria-label="Open account menu"
            className="flex items-center gap-2 p-2 rounded-lg hover:bg-hover transition-colors"
          >
            <div className="w-8 h-8 bg-indigo-100 text-indigo-600 rounded-full overflow-hidden flex items-center justify-center text-sm font-semibold hover:bg-indigo-200 transition-colors duration-200">
              {user?.profile_photo ? (
                <img src={user.profile_photo} alt="profile" className="w-full h-full object-cover" />
              ) : (
                <>{user?.first_name?.[0]}{user?.last_name?.[0]}</>
              )}
            </div>
            <span className="hidden sm:block text-sm font-medium text-t-secondary">
              {user?.first_name} {user?.last_name}
            </span>
            <svg className="w-4 h-4 text-t-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {dropdownOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setDropdownOpen(false)} />
              <div className="absolute right-0 mt-2 w-48 bg-surface rounded-xl shadow-xl shadow-[var(--color-shadow)] border border-b-secondary py-1.5 z-50 animate-fade-in">
                <Link
                  to="/profile"
                  onClick={() => setDropdownOpen(false)}
                  className="block px-4 py-2.5 text-sm text-t-secondary hover:bg-hover hover:text-indigo-600 transition-colors duration-150"
                >
                  Profile Settings
                </Link>
                <button
                  onClick={handleLogout}
                  className="block w-full text-left px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors duration-150"
                >
                  Sign Out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
