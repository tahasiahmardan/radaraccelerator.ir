import type { ReactNode } from 'react';
import styles from './section-hero.module.css';

// Drawn on the same grid: one orange detail per illustration, black linework.
const artwork = {
  about: (
    <>
      <circle cx="32" cy="32" r="26" />
      <circle cx="32" cy="32" r="16" strokeWidth="1.7" />
      <path d="M32 6v5m26 21h-5M32 58v-5M6 32h5" />
      <path d="M32 32V6a26 26 0 0 1 22.52 13Z" fill="var(--section-hero-accent)" />
      <circle cx="32" cy="32" r="3" fill="currentColor" stroke="none" />
      <circle cx="24" cy="39" r="2.75" fill="currentColor" stroke="none" />
      <circle cx="45" cy="48" r="2.25" fill="currentColor" stroke="none" />
    </>
  ),
  programs: (
    <>
      <path d="M23 33C27 20 40 9 55 9c0 15-11 28-24 32zm1-2-9-1 7-8 10-1m1 19 1 9 8-7 1-10M21 37l6 6M13 39l-5 5m17 7-5 5" />
      <circle cx="41" cy="23" r="5" />
      <path d="M19 41c-7 0-8 7-11 15 8-3 15-4 15-11Z" fill="var(--section-hero-accent)" />
    </>
  ),
  services: (
    <>
      <path d="M29 5h6l1 4 3 1 4-2 4 4-2 4 1 3 4 1v6l-4 1-1 3 2 4-4 4-4-2-3 1-1 4h-6l-1-4-3-1-4 2-4-4 2-4-1-3-4-1v-6l4-1 1-3-2-4 4-4 4 2 3-1Z" transform="translate(5 0) scale(.85)" />
      <circle cx="32.2" cy="19.55" r="6" fill="var(--section-hero-accent)" />
      <path d="m6 44 6-4 10 14-6 4Zm8-1 8-5h11c6 0 6 7 0 7h-7m9 0 16-8c5-2 8 4 4 7L38 55H22" />
    </>
  ),
  resources: (
    <>
      <path d="M32 20Q22 12 6 15v34q14-3 26 5 12-8 26-5V15q-16-3-26 5Zm0 0v34M12 24q7-1 14 3m-14 5q7-1 14 3m-14 5q7-1 14 3m12-2q7-4 14-3" />
      <path d="M41 11h10v20l-5-4-5 4Z" fill="var(--section-hero-accent)" />
    </>
  ),
  news: (
    <>
      <path d="M7 13h42v36a6 6 0 0 0 6 6H13a6 6 0 0 1-6-6Zm42 10h10v27a5 5 0 0 1-5 5M14 21h27M33 29h8m-8 8h8m-27 9h27" />
      <rect x="14" y="28" width="13" height="10" rx="1" fill="var(--section-hero-accent)" />
    </>
  ),
  faq: (
    <>
      <path d="M34 38h-9L14 47v-9h-3a5 5 0 0 1-5-5V14a5 5 0 0 1 5-5h28a5 5 0 0 1 5 5v10" />
      <path d="M20 20a5 5 0 1 1 8 4q-3 2-3 4m0 4h.1" />
      <path d="M35 28h19a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4h-3v7l-9-7h-7a4 4 0 0 1-4-4V32a4 4 0 0 1 4-4Z" fill="var(--section-hero-accent)" />
      <path d="M39 39h.2m5.3 0h.2m5.3 0h.2" strokeWidth="3.5" />
    </>
  ),
  contact: (
    <>
      <path d="M10 10c-3 2-4 6-3 11 4 18 18 32 36 36 5 1 9 0 11-3l3-7a3 3 0 0 0-2-4l-11-5a3 3 0 0 0-4 1l-4 5a40 40 0 0 1-16-16l5-4a3 3 0 0 0 1-4L21 9a3 3 0 0 0-4-2Z" />
      <path d="M35 19v-7a4 4 0 0 1 4-4h15a4 4 0 0 1 4 4v11a4 4 0 0 1-4 4h-8l-8 6v-6a4 4 0 0 1-3-4Z" fill="var(--section-hero-accent)" />
      <path d="M41 15h11m-11 5h7" />
    </>
  ),
};

type SectionHeroProps = {
  /** Only landing pages have an illustration. */
  page?: keyof typeof artwork;
  title: string;
  meta?: ReactNode;
  children?: ReactNode;
};

export function SectionHero({ page, title, meta, children }: SectionHeroProps) {
  return (
    <section aria-labelledby="section-heading" className={styles.hero}>
      <div className={page ? styles.row : `${styles.row} ${styles.detail}`}>
        <div className={styles.heading}>
          {page ? (
            <svg aria-hidden="true" focusable="false" className={styles.icon} viewBox="0 0 64 64" fill="none"
              stroke="currentColor" strokeWidth="2.15" strokeLinecap="round" strokeLinejoin="round">
              {artwork[page]}
            </svg>
          ) : null}
          <div>
            <h1 id="section-heading">{title}</h1>
            {meta ? <div className={styles.meta}>{meta}</div> : null}
          </div>
        </div>
        {children ? <p>{children}</p> : null}
      </div>
    </section>
  );
}
