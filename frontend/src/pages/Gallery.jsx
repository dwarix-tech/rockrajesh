import { useCallback, useEffect, useRef, useState } from 'react';
import {
  galleryCategoryCards,
  galleryHighlights,
  galleryItems,
  pageCovers,
  pageCoverPositions,
} from '../data/siteData.js';
import { usePageTitle, useSwipe } from '../hooks.js';
import PageHero from '../components/PageHero.jsx';
import Reveal from '../components/Reveal.jsx';
import Icon from '../components/Icon.jsx';
import Placeholder from '../components/Placeholder.jsx';
import SectionTitle from '../components/SectionTitle.jsx';

export default function Gallery() {
  usePageTitle('Gallery');
  const [selectedCat, setSelectedCat] = useState(null); // null = prompt to click a category card
  const [lightbox, setLightbox] = useState(null); // { list, index }
  const resultsRef = useRef(null);

  const displayedItems = selectedCat
    ? selectedCat === 'All'
      ? galleryItems
      : galleryItems.filter((g) => g.category === selectedCat)
    : [];

  const selectCategory = (name) => {
    setSelectedCat(name);
    setTimeout(() => {
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const close = useCallback(() => setLightbox(null), []);
  const step = useCallback((d) => {
    setLightbox((prev) => {
      if (!prev || !prev.list.length) return prev;
      return {
        ...prev,
        index: (prev.index + d + prev.list.length) % prev.list.length,
      };
    });
  }, []);

  useEffect(() => {
    if (!lightbox) return undefined;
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
  }, [lightbox, close, step]);

  const current = lightbox ? lightbox.list[lightbox.index] : null;
  const lbSwipe = useSwipe(() => step(1), () => step(-1));

  return (
    <>
      <PageHero
        eyebrow="Memories"
        title="Photo & Video Gallery"
        sub="Performances, competitions and celebrations from across our branches."
        crumb="Gallery"
        image={pageCovers.gallery}
        pos={pageCoverPositions.gallery}
      />

      {/* 1. Featured images immediately after cover */}
      <section className="section">
        <div className="container">
          <SectionTitle
            eyebrow="Featured moments"
            title="Highlights on Stage"
            sub="Glimpses of our founder, state-level trophy winners, temple performances and classical recitals."
          />
          <div className="gal-grid">
            {galleryHighlights.map((g, i) => (
              <Reveal key={g.id} delay={(i % 4) * 70}>
                <button
                  type="button"
                  className="gal-item"
                  onClick={() => setLightbox({ list: galleryHighlights, index: i })}
                  aria-label={`Open ${g.title}`}
                >
                  <Placeholder src={g.image} alt={g.title} icon="image" label={g.title} ratio="4 / 3" />
                  <span className="gal-cap">
                    <small className="gal-cat-tag">{g.category}</small>
                    {g.title}
                  </span>
                </button>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Category cards */}
      <section className="section section-alt">
        <div className="container">
          <SectionTitle
            eyebrow="Explore collections"
            title="Gallery Categories"
            sub="Click any category card below to view all photographs from that collection."
          />
          <div className="grid g4">
            {galleryCategoryCards.map((c, i) => {
              const isSelected = selectedCat === c.name;
              return (
                <Reveal key={c.name} delay={(i % 4) * 70}>
                  <button
                    type="button"
                    className={`cat-card card ${isSelected ? 'on' : ''}`}
                    onClick={() => selectCategory(c.name)}
                    aria-pressed={isSelected}
                  >
                    <div className="cat-media">
                      <Placeholder src={c.image} alt={c.name} icon="image" label={c.name} ratio="16 / 10" rounded={false} />
                      <span className="cat-count">{c.count} Photos</span>
                    </div>
                    <div className="cat-body">
                      <h3>{c.name}</h3>
                      <p>{c.subtitle}</p>
                      <span className="link-arrow">
                        {isSelected ? 'Viewing photos' : 'View photos'} <Icon name="arrow" size={15} />
                      </span>
                    </div>
                  </button>
                </Reveal>
              );
            })}
          </div>
          <div className="center-row">
            <button
              type="button"
              className={`btn ${selectedCat === 'All' ? 'btn-gold' : 'btn-outline'}`}
              onClick={() => selectCategory('All')}
            >
              View All Photos ({galleryItems.length})
            </button>
          </div>
        </div>
      </section>

      {/* 3. Selected category images */}
      {selectedCat && (
        <section className="section" id="gallery-results" ref={resultsRef}>
          <div className="container">
            <div className="gal-results-head">
              <div>
                <span className="eyebrow">Collection</span>
                <h2 className="h2-left">
                  {selectedCat === 'All' ? 'All Gallery Photos' : selectedCat} ({displayedItems.length})
                </h2>
                <span className="gold-line left" />
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setSelectedCat(null)}
              >
                <Icon name="close" size={15} /> Close Collection
              </button>
            </div>

            <div className="gal-grid">
              {displayedItems.map((g, i) => (
                <Reveal key={g.id} delay={(i % 4) * 60}>
                  <button
                    type="button"
                    className="gal-item"
                    onClick={() => setLightbox({ list: displayedItems, index: i })}
                    aria-label={`Open ${g.title}`}
                  >
                    <Placeholder
                      src={g.image}
                      alt={g.title}
                      icon={g.type === 'video' ? 'play' : 'image'}
                      label={g.type === 'video' ? 'Video coming soon' : 'Photo coming soon'}
                      ratio="4 / 3"
                    />
                    {g.type === 'video' && <span className="play-badge"><Icon name="play" size={22} /></span>}
                    <span className="gal-cap">{g.title}</span>
                  </button>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {current && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={current.title} onClick={close}>
          <button type="button" className="lb-close" onClick={close} aria-label="Close"><Icon name="close" size={26} /></button>
          <button type="button" className="lb-nav prev" onClick={(e) => { e.stopPropagation(); step(-1); }} aria-label="Previous"><Icon name="left" size={28} /></button>
          <div className="lb-stage" onClick={(e) => e.stopPropagation()} {...lbSwipe}>
            {current.type === 'video' && current.video ? (
              <video src={current.video} controls autoPlay className="lb-media" />
            ) : (
              <Placeholder
                src={current.image}
                alt={current.title}
                icon={current.type === 'video' ? 'play' : 'image'}
                label={current.type === 'video' ? 'Video coming soon' : 'Photo coming soon'}
                ratio="auto"
                className="lb-media"
              />
            )}
            <div className="lb-caption">
              <strong>{current.title}</strong>
              <span>{current.category} · {lightbox.index + 1} / {lightbox.list.length}</span>
            </div>
          </div>
          <button type="button" className="lb-nav next" onClick={(e) => { e.stopPropagation(); step(1); }} aria-label="Next"><Icon name="right" size={28} /></button>
        </div>
      )}
    </>
  );
}
