import { Link } from 'react-router-dom';
import { testimonials, pageCovers, pageCoverPositions } from '../data/siteData.js';
import { usePageTitle } from '../hooks.js';
import PageHero from '../components/PageHero.jsx';
import Reveal from '../components/Reveal.jsx';
import SampleTag from '../components/SampleTag.jsx';
import { Stars } from '../components/TestimonialSlider.jsx';

export default function Testimonials() {
  usePageTitle('Testimonials');
  return (
    <>
      <PageHero eyebrow="Kind words" title="Testimonials" sub="What our students and parents say about the academy." image={pageCovers.testimonials} pos={pageCoverPositions.testimonials} />
      <section className="section">
        <div className="container grid g3">
          {testimonials.map((t, i) => (
            <Reveal delay={(i % 3) * 100} key={t.name}>
              <figure className="tcard card">
                <Stars n={t.rating} />
                <blockquote>{t.text}</blockquote>
                <figcaption>
                  <div className="avatar">{t.name.charAt(0)}</div>
                  <div>
                    <strong>{t.name}</strong> {t.sample && <SampleTag />}
                    <small>{t.role}</small>
                  </div>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
        <div className="center-row">
          <Link to="/register" className="btn btn-gold">Join Our Family</Link>
        </div>
      </section>
    </>
  );
}
