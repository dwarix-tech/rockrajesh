import { useEffect } from 'react';

export function usePageTitle(title) {
  useEffect(() => {
    document.title = title
      ? `${title} | Rock Rajesh Academy`
      : 'Rock Rajesh Academy | Dance • Music • Acting';
  }, [title]);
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
