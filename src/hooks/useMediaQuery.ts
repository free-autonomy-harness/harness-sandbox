import { useEffect, useState } from 'react';

export function useMediaQuery(query: string): boolean {
  const [value, setValue] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    setValue(mq.matches);
    const handler = (e: MediaQueryListEvent) => setValue(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [query]);
  return value;
}
