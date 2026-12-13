import { useEffect, useRef } from 'react';

export function usePageTitle(title) {
  useEffect(() => {
    document.title = title
      ? `${title} | Rock Rajesh Academy`
      : 'Rock Rajesh Academy | Dance • Music • Acting';
  }, [title]);
}

export function useSwipe(onNext, onPrev, threshold = 42) {
  const startRef = useRef(null);

  return {
    onTouchStart: (e) => {
      const t = e.touches?.[0];
      if (!t) return;
      startRef.current = { x: t.clientX, y: t.clientY };
    },
    onTouchEnd: (e) => {
      if (!startRef.current) return;
      const t = e.changedTouches?.[0];
      const start = startRef.current;
      startRef.current = null;
      if (!t) return;
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy) * 1.15) {
        if (dx < 0) onNext?.();
        else onPrev?.();
      }
    },
  };
}

export function formatDate(iso, opts) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', opts || { day: 'numeric', month: 'short', year: 'numeric' });
}

export function getEventDateParts(e) {
  if (e.dateLabel) {
    return {
      primary: e.dateLabel,
      secondary: e.subLabel || '',
      year: e.yearLabel || formatDate(e.date, { year: 'numeric' }),
      compact: true,
    };
  }
  return {
    primary: formatDate(e.date, { day: '2-digit' }),
    secondary: formatDate(e.date, { month: 'short' }),
    year: formatDate(e.date, { year: 'numeric' }),
    compact: false,
  };
}
