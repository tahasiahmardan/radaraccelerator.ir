'use client';

import { homeJourneySchema, type HomeContent } from '@radar/contracts';
import { useEffect, useRef, useState } from 'react';
import { journeyIcons } from './journey-icons';
import styles from './home-journey.module.css';

const focusY = () => window.innerHeight * 0.47;

export function HomeJourney({ journey }: { journey: HomeContent['journey'] }) {
  // A rolling deployment may still receive an artwork-only response from the previous API.
  const steps = journey.steps?.[0]?.icon ? journey.steps : homeJourneySchema.parse(journey).steps;
  const list = useRef<HTMLOListElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const root = list.current!;
    const thumb = marker.current!;
    const rows = Array.from(root.children);
    let frame = 0;
    let current = -1;
    function update() {
      frame = 0;
      const { top, height } = root.getBoundingClientRect();
      const position = focusY() - top;
      const inset = thumb.offsetTop;
      const travel = Math.max(0, height - thumb.offsetHeight - 2 * inset);
      const offset = Math.max(0, Math.min(travel, position - inset - thumb.offsetHeight / 2));
      // One coordinate for the thumb and the active row, including reverse scroll.
      const next = position < 0 || position > height ? -1 : rows.findIndex((row) => {
        const rect = row.getBoundingClientRect();
        return top + position >= rect.top && top + position < rect.bottom;
      });
      thumb.style.transform = 'translateY(' + offset + 'px)';
      if (current !== next) {
        current = next;
        setActive(next);
      }
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    const observer = new ResizeObserver(schedule);
    observer.observe(root);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, [steps.length]);

  return (
    <section aria-labelledby="journey-title" className="mx-auto max-w-[1200px] px-5 pt-20 md:px-8 md:pt-24">
      <h2 id="journey-title" className="text-[26px] font-black md:text-[34px]">{journey.title}</h2>
      <div className={styles.timeline}>
        <div aria-hidden className={styles.rail}>
          <span ref={marker} className={styles.marker} />
        </div>
        <ol ref={list} className={styles.steps}>
          {steps.map(({ title, text, icon }, index) => {
            const { Icon } = journeyIcons[icon];
            const open = active === index;
            const id = 'journey-detail-' + index;
            return (
              <li key={id} className={styles.step} data-active={open}>
                <span aria-hidden className={styles.connector} />
                <div className={styles.copy}>
                  <h3>
                    <button type="button" aria-expanded={open} aria-controls={id} className={styles.trigger}
                      onClick={(event) => {
                        const row = event.currentTarget.closest('li')!;
                        const rect = row.getBoundingClientRect();
                        window.scrollBy({ top: rect.top + rect.height / 2 - focusY(), behavior: 'instant' });
                      }}>
                      <span className={styles.icon} aria-hidden><Icon strokeWidth={1.6} /></span>
                      {title}
                    </button>
                  </h3>
                  <div className={styles.slot}>
                    {/* Reserve the expanded height so opening a step never moves the next scroll target. */}
                    <span aria-hidden className={styles.measure}>{text}</span>
                    <div className={styles.panel} id={id} aria-hidden={!open}>
                      <div><p>{text}</p></div>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
