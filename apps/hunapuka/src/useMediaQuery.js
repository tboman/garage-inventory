import { useEffect, useState } from 'react';

// Layout breakpoints shared by the shell. CSS uses the same numbers.
export const WIDE = '(min-width: 768px)';     // sidebar instead of tab bar
export const XWIDE = '(min-width: 1180px)';   // inspector as a pane, not a sheet
export const DARK = '(prefers-color-scheme: dark)';

const match = (query) =>
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia(query).matches
    : false;

export default function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => match(query));

  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}
