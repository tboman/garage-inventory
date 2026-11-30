import { useCallback, useEffect, useState } from 'react';
import useMediaQuery, { DARK } from './useMediaQuery';

// Same key and values as the inline script in public/index.html.
const KEY = 'hunapuka.theme';
const CHOICES = ['system', 'light', 'dark'];

const readPreference = () => {
  try {
    const value = window.localStorage.getItem(KEY);
    return CHOICES.includes(value) ? value : 'system';
  } catch {
    return 'system';
  }
};

/**
 * The person's appearance choice (system, light or dark), remembered in this
 * browser. Returns the choice, a setter, and the theme actually in effect,
 * which it also writes to <html data-theme> for the stylesheet.
 */
export default function useTheme() {
  const systemDark = useMediaQuery(DARK);
  const [preference, setPreferenceState] = useState(readPreference);
  const theme = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;

  const setPreference = useCallback((value) => {
    setPreferenceState(value);
    try {
      if (value === 'system') window.localStorage.removeItem(KEY);
      else window.localStorage.setItem(KEY, value);
    } catch { /* private mode: the choice lasts for this visit only */ }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#000000' : '#f2f2f7');
  }, [theme]);

  return { preference, setPreference, theme };
}

export const THEME_OPTIONS = [
  { value: 'system', label: 'System', icon: 'fas fa-circle-half-stroke' },
  { value: 'light', label: 'Light', icon: 'fas fa-sun' },
  { value: 'dark', label: 'Dark', icon: 'fas fa-moon' },
];
