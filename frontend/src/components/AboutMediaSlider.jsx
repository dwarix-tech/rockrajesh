import { useEffect, useState } from 'react';
import { useSwipe } from '../hooks.js';
import Icon from './Icon.jsx';

export default function AboutMediaSlider({ items = [], intervalMs = 3500 }) {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || items.length <= 1) return undefined;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return undefined;
    }
    const timer = setInterval(() => {
      setIdx((prev) => (prev + 1) % items.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [paused, items.length, intervalMs]);

  if (!items.length) return null;

  const step = (delta) => setIdx((prev) => (prev + delta + items.length) % items.length);
  const swipe = useSwipe(() => step(1), () => step(-1));
  const active = items[idx];

  return (
    <div
      className="about-slider"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onTouchStart={(e) => { setPaused(true); swipe.onTouchStart(e); }}
      onTouchEnd={(e) => { swipe.onTouchEnd(e); setPaused(false); }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') step(1);
        if (e.key === 'ArrowLeft') step(-1);
      }}
      tabIndex={0}
      aria-roledescription="carousel"
      aria-label="Founder and student performances"
    >
      <div className="about-slides">
        {items.map((item, i) => (
          <img
            key={item.src}
            src={item.src}
            alt={item.alt}
            loading={i === 0 ? 'eager' : 'lazy'}
            className={`about-slide-img ${i === idx ? 'on' : ''}`}
          />
        ))}
      </div>

      <button
        type="button"
        className="about-nav prev"
        onClick={() => step(-1)}
        aria-label="Previous photo"
      >
        <Icon name="left" size={18} />
      </button>
      <button
        type="button"
        className="about-nav next"
        onClick={() => step(1)}
        aria-label="Next photo"
      >
        <Icon name="right" size={18} />
      </button>

      <div className="about-slider-foot">
        <div className="about-caption">
          <small>{String(idx + 1).padStart(2, '0')} / {items.length}</small>
          <span>{active.caption}</span>
        </div>
        <div className="about-dots">
          {items.map((item, i) => (
            <button
              key={item.src}
              type="button"
              className={i === idx ? 'on' : ''}
              onClick={() => setIdx(i)}
              aria-label={`Show photo ${i + 1}: ${item.caption}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
