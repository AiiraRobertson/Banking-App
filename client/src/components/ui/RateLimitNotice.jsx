import { useEffect, useState } from 'react';

export default function RateLimitNotice() {
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    const handleRateLimit = (event) => setNotice(event.detail);
    window.addEventListener('api-rate-limit', handleRateLimit);
    return () => window.removeEventListener('api-rate-limit', handleRateLimit);
  }, []);

  if (!notice) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[100] max-w-md rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 shadow-lg"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{notice.message}</p>
          {notice.endpoint && <p className="mt-1 break-all text-xs">Request: {notice.endpoint}</p>}
          {notice.requestId && <p className="mt-1 text-xs">Reference: {notice.requestId}</p>}
        </div>
        <button
          type="button"
          onClick={() => setNotice(null)}
          aria-label="Dismiss rate limit notice"
          className="shrink-0 rounded px-1 text-lg leading-none text-amber-800 hover:bg-amber-100"
        >
          &times;
        </button>
      </div>
    </div>
  );
}
