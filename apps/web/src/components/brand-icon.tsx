'use client';

import { useEffect, useState } from 'react';

/** A favicon lives outside the CSS cascade. Mirror both the app switch and OS changes. */
export function BrandIcon({ light, dark, initialDark }: { light: string; dark: string; initialDark: boolean }) {
  const [isDark, setDark] = useState(initialDark);
  useEffect(() => {
    if (light === dark) return;
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setDark(root.dataset.theme === 'dark' || (root.dataset.theme === 'system' && media.matches));
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    media.addEventListener('change', sync);
    sync();
    return () => {
      observer.disconnect();
      media.removeEventListener('change', sync);
    };
  }, [light, dark]);

  return <link rel="icon" href={isDark ? dark : light} />;
}
