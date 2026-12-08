import { useCallback, useEffect, useState } from 'react';
import { galleryCategories, galleryItems } from '../data/siteData.js';
import { usePageTitle } from '../hooks.js';
import PageHero from '../components/PageHero.jsx';
import Reveal from '../components/Reveal.jsx';
import Icon from '../components/Icon.jsx';
import Placeholder from '../components/Placeholder.jsx';
import SampleTag from '../components/SampleTag.jsx';

export default function Gallery() {
  usePageTitle('Gallery');
  const [cat, setCat] = useState('All');
  const [type, setType] = useState('all');
  const [open, setOpen] = useState(null); // index within `items`

  const items = galleryItems.filter(
    (g) => (cat === 'All' || g.category === cat) && (type === 'all' || g.type === type)
  );

  const close = useCallback(() => setOpen(null), []);
  const step = useCallback((d) => setOpen((i) => (i === null ? i : (i + d + items.length) % items.length)), [items.length]);

  useEffect(() => {
    if (open === null) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, close, step]);

  const current = open !== null ? items[open] : null;

  return (
    <>
      <PageHero eyebrow="Memories" title="Photo & Video Gallery" sub="Performances, competitions and celebrations from across our branches." crumb="Gallery" />
      <section className="section">
        <div className="container">
          <div className="filters">
            <div className="chip-row center">
              {galleryCategories.map((c) => (
                <button key={c} className={`chip btn-chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{c}</button>
              ))}
            </div>
            <div className="chip-row center">
              {[['all', 'All media'], ['photo', 'Photos'], ['video', 'Videos']].map(([k, l]) => (
                <button key={k} className={`chip btn-chip small ${type === k ? 'on' : ''}`} onClick={() => setType(k)}>{l}</button>
              ))}
            </div>
          </div>

          {items.length === 0 ? (
            <p className="center-text muted">Nothing here yet – check back soon.</p>
          ) : (
            <div className="gal-grid">
              {items.map((g, i) => (
                <Reveal key={g.id} delay={(i % 4) * 70}>
                  <button className="gal-item" onClick={() => setOpen(i)} aria-label={`Open ${g.title}`}>
                    <Placeholder src={g.image} icon={g.type === 'video' ? 'play' : 'image'} label={g.type === 'video' ? 'Video coming soon' : 'Photo coming soon'} ratio="4 / 3" />
                    {g.type === 'video' && <span className="play-badge"><Icon name="play" size={22} /></span>}
                    <span className="gal-cap">{g.title}</span>
                  </button>
                </Reveal>
              ))}
            </div>
          )}
          <p className="center-text muted gal-note"><SampleTag /> Placeholder tiles – real photographs and videos will replace these.</p>
        </div>
      </section>

      {current && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={current.title} onClick={close}>
          <button className="lb-close" onClick={close} aria-label="Close"><Icon name="close" size={26} /></button>
          <button className="lb-nav prev" onClick={(e) => { e.stopPropagation(); step(-1); }} aria-label="Previous"><Icon name="left" size={28} /></button>
          <div className="lb-stage" onClick={(e) => e.stopPropagation()}>
            {current.type === 'video' && current.video ? (
              <video src={current.video} controls autoPlay className="lb-media" />
            ) : (
              <Placeholder src={current.image} icon={current.type === 'video' ? 'play' : 'image'} label={current.type === 'video' ? 'Video coming soon' : 'Photo coming soon'} ratio="16 / 10" className="lb-media" />
            )}
            <div className="lb-caption">
              <strong>{current.title}</strong>
              <span>{current.category} · {open + 1} / {items.length}</span>
            </div>
          </div>
          <button className="lb-nav next" onClick={(e) => { e.stopPropagation(); step(1); }} aria-label="Next"><Icon name="right" size={28} /></button>
        </div>
      )}
    </>
  );
}
