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
