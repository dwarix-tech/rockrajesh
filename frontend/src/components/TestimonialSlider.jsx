import { useEffect, useState } from 'react';
import { testimonials } from '../data/siteData.js';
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

  useEffect(() => {
    const t = setInterval(() => setI((v) => (v + 1) % testimonials.length), 6000);
    return () => clearInterval(t);
  }, []);

  const t = testimonials[i];
  return (
    <div className="slider card">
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
      <div className="slider-dots">
        {testimonials.map((_, idx) => (
          <button
            key={idx}
            className={idx === i ? 'on' : ''}
            onClick={() => setI(idx)}
            aria-label={`Show testimonial ${idx + 1}`}
          />
        ))}
      </div>
    </div>
  );
}
