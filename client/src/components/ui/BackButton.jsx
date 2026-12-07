import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

const HISTORY_KEY = 'kapita_navigation_history';

export function NavigationHistoryTracker() {
  const location = useLocation();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const key = `${location.pathname}${location.search}`;
    let stack = [];
    try {
      stack = JSON.parse(sessionStorage.getItem(HISTORY_KEY) || '[]');
    } catch {
      stack = [];
    }

    if (stack.at(-1) !== key) {
      if (stack.at(-2) === key) {
        stack.pop();
      } else {
        stack.push(key);
      }
      sessionStorage.setItem(HISTORY_KEY, JSON.stringify(stack.slice(-20)));
    }
  }, [location.pathname, location.search]);

  return null;
}

export default function BackButton({ fallback = '/', label = 'Back', className = '' }) {
  const location = useLocation();
  const navigate = useNavigate();

  const handleBack = () => {
    const current = `${location.pathname}${location.search}`;
    let stack = [];

    try {
      stack = JSON.parse(sessionStorage.getItem(HISTORY_KEY) || '[]');
    } catch {
      stack = [];
    }

    if (stack.at(-1) === current) {
      stack.pop();
    }

    const previous = stack.at(-1);
    sessionStorage.setItem(HISTORY_KEY, JSON.stringify(stack));
    navigate(previous || fallback);
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      className={`inline-flex items-center gap-2 rounded-lg border border-b-input bg-surface px-3 py-2 text-sm font-medium text-t-secondary shadow-sm transition-colors hover:bg-hover hover:text-t-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${className}`}
    >
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 18l-6-6 6-6" />
      </svg>
      {label}
    </button>
  );
}
