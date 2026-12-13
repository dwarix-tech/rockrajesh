import { useEffect, useState } from 'react';
import { testimonials } from '../data/siteData.js';
import { useSwipe } from '../hooks.js';
import Icon from './Icon.jsx';
import SampleTag from './SampleTag.jsx';

export function Stars({ n = 5 }) {
  return (
    <div className="stars" aria-label={`${n} out of 5 stars`}>
      {Array.from({ length: n }).map((_, i) => (
        <Icon key={i} name="star" size={16} />
      ))}
    </div>
  );
}

export default function TestimonialSlider() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return undefined;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return undefined;
    }
    const t = setInterval(() => setI((v) => (v + 1) % testimonials.length), 6000);
    return () => clearInterval(t);
  }, [paused]);

  const step = (delta) => setI((v) => (v + delta + testimonials.length) % testimonials.length);
  const swipe = useSwipe(() => step(1), () => step(-1));

  const t = testimonials[i];
  return (
    <div
      className="slider card"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => { setPaused(true); swipe.onTouchStart(e); }}
      onTouchEnd={(e) => { swipe.onTouchEnd(e); setPaused(false); }}
      aria-roledescription="carousel"
      aria-label="Student and parent testimonials"
    >
      <div className="quote-mark">“</div>
      <div key={i} className="slide-body">
        <Stars n={t.rating} />
        <p className="slide-text">{t.text}</p>
        <div className="slide-who">
          <div className="avatar">{t.name.charAt(0)}</div>
          <div>
            <strong>{t.name}</strong> {t.sample && <SampleTag />}
            <small>{t.role}</small>
          </div>
        </div>
      </div>
      <div className="slider-foot">
        <button
          type="button"
          className="slider-arrow"
          onClick={() => step(-1)}
          aria-label="Previous testimonial"
        >
          <Icon name="left" size={16} />
        </button>
        <div className="slider-dots">
          {testimonials.map((_, idx) => (
            <button
              type="button"
              key={idx}
              className={idx === i ? 'on' : ''}
              onClick={() => setI(idx)}
              aria-label={`Show testimonial ${idx + 1}`}
            />
          ))}
        </div>
        <button
          type="button"
          className="slider-arrow"
          onClick={() => step(1)}
          aria-label="Next testimonial"
        >
          <Icon name="right" size={16} />
        </button>
      </div>
    </div>
  );
}
