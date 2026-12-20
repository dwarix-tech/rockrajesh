import { useEffect, useLayoutEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  site, stats, courseCategories, achievementHighlights, whyUs,
  galleryItems, events, heroSlides, heroTeacher, faculty, heroClassicalBackdrop, heroAudio, aboutSliderImages,
} from '../data/siteData.js';
import { usePageTitle, getEventDateParts, useSwipe } from '../hooks.js';
import Reveal from '../components/Reveal.jsx';
import CountUp from '../components/CountUp.jsx';
import Icon from '../components/Icon.jsx';
import Placeholder from '../components/Placeholder.jsx';
import AboutMediaSlider from '../components/AboutMediaSlider.jsx';
import SectionTitle from '../components/SectionTitle.jsx';
import TestimonialSlider from '../components/TestimonialSlider.jsx';

const SLIDE_MS = 1500;

const particles = Array.from({ length: 24 }, (_, i) => ({
  left: (i * 37) % 100,
  size: 3 + ((i * 7) % 5),
  delay: (i * 1.3) % 9,
  dur: 9 + ((i * 3) % 8),
}));

const musicalNotes = [
  { sym: '♪', left: 10, size: 19, delay: 0.4, dur: 11 },
  { sym: '♫', left: 22, size: 22, delay: 3.1, dur: 13 },
  { sym: '♩', left: 36, size: 17, delay: 5.8, dur: 10.5 },
  { sym: '♬', left: 48, size: 21, delay: 1.8, dur: 12.5 },
  { sym: '♪', left: 61, size: 18, delay: 4.5, dur: 11.5 },
  { sym: '♫', left: 74, size: 23, delay: 2.2, dur: 13.5 },
  { sym: '♩', left: 85, size: 18, delay: 6.4, dur: 12 },
  { sym: '♬', left: 93, size: 20, delay: 0.9, dur: 11 },
];

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export default function Home() {
  usePageTitle('');
  const upcoming = events.filter((e) => e.upcoming).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  const outletCtx = useOutletContext();
  const setHeroIntro = outletCtx?.setHeroIntro;
  const musicOn = Boolean(outletCtx?.musicOn);
  const awaitingGesture = Boolean(outletCtx?.awaitingGesture);
  const toggleMusic = outletCtx?.toggleMusic;

  const [slideIdx, setSlideIdx] = useState(0);
  const [masterIdx, setMasterIdx] = useState(0);
  const [masterAnim, setMasterAnim] = useState(true);
  const [masterPaused, setMasterPaused] = useState(false);
  const [settled, setSettled] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );

  useIsoLayoutEffect(() => {
    setHeroIntro?.(!settled);
    return () => setHeroIntro?.(false);
  }, [settled, setHeroIntro]);

  // Advance through all hero slides once, then stop on the split teacher finale
  useEffect(() => {
    if (settled) return undefined;
    const timer = setTimeout(() => {
      if (slideIdx < heroSlides.length - 1) {
        setSlideIdx((prev) => prev + 1);
      } else {
        setSettled(true);
      }
    }, SLIDE_MS);
    return () => clearTimeout(timer);
  }, [slideIdx, settled]);

  const mastersList = faculty.filter((f) => !f.founder);
  const masterTrack = mastersList.length > 3 ? [...mastersList, ...mastersList.slice(0, 3)] : mastersList;

  useEffect(() => {
    if (!settled || masterPaused || mastersList.length <= 3) return undefined;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return undefined;
    }
    const timer = setInterval(() => {
      setMasterAnim(true);
      setMasterIdx((prev) => (prev >= mastersList.length ? 1 : prev + 1));
    }, 3000);
    return () => clearInterval(timer);
  }, [settled, masterPaused, mastersList.length]);

  const stepMasters = (delta) => {
    if (mastersList.length <= 3) return;
    setMasterAnim(true);
    if (delta > 0) {
      setMasterIdx((prev) => (prev >= mastersList.length ? 1 : prev + 1));
    } else {
      setMasterIdx((prev) => (prev <= 0 ? mastersList.length - 1 : prev - 1));
    }
  };
  const mastersSwipe = useSwipe(() => stepMasters(1), () => stepMasters(-1));

  const skipIntro = () => {
    setSlideIdx(heroSlides.length - 1);
    setMasterAnim(false);
    setMasterIdx(0);
    setSettled(true);
  };

  const replayIntro = () => {
    setSlideIdx(0);
    setMasterAnim(false);
    setMasterIdx(0);
    setSettled(false);
  };

  const activeSlide = heroSlides[slideIdx];

  return (
    <>
      {/* HERO */}
      <section className={`hero ${settled ? 'is-settled' : 'is-playing'}`}>
        <div
          className="hero-bg"
          style={site.heroImage ? { backgroundImage: `url(${site.heroImage})` } : undefined}
        />

        {/* Nataraja & Classical Musical Rhythm Animation */}
        <div className={`hero-classical-bg ${settled ? 'settled' : ''}`} aria-hidden="true">
          <div
            className="hero-nataraja-layer"
            style={{ backgroundImage: `url(${heroClassicalBackdrop})` }}
          />
          <div className="nataraja-halo" />
          <span className="tala-ring r1" />
          <span className="tala-ring r2" />

          <div className="music-waves">
            <svg viewBox="0 0 1200 260" preserveAspectRatio="none">
              <defs>
                <linearGradient id="swaraWave1" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#d4af37" stopOpacity="0" />
                  <stop offset="30%" stopColor="#f6e27a" stopOpacity="0.45" />
                  <stop offset="70%" stopColor="#a78bfa" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#d4af37" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="swaraWave2" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#a78bfa" stopOpacity="0" />
                  <stop offset="45%" stopColor="#d4af37" stopOpacity="0.35" />
                  <stop offset="85%" stopColor="#f3d77b" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#a78bfa" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                className="wave-path w1"
                d="M0 155 Q 150 95 300 155 T 600 155 T 900 155 T 1200 155"
                fill="none"
                stroke="url(#swaraWave1)"
                strokeWidth="2"
              />
              <path
                className="wave-path w2"
                d="M0 185 Q 180 230 360 175 T 720 175 T 1080 175 T 1200 185"
                fill="none"
                stroke="url(#swaraWave2)"
                strokeWidth="1.6"
              />
            </svg>
          </div>

          {musicalNotes.map((n, i) => (
            <span
              key={i}
              className="music-note"
              style={{
                left: `${n.left}%`,
                '--ns': `${n.size}px`,
                animationDelay: `${n.delay}s`,
                animationDuration: `${n.dur}s`,
              }}
            >
              {n.sym}
            </span>
          ))}

          <div className="hero-temple-arch" />
          <span className="diya-glow d1" />
          <span className="diya-glow d2" />
        </div>

        {/* Video-style animated image showcase layer */}
        <div className={`hero-stage ${settled ? 'faded' : ''}`} aria-hidden={settled}>
          {heroSlides.map((slide, idx) => (
            <div
              key={slide.src}
              className={`hero-slide ${idx === slideIdx && !settled ? 'active' : ''} ${idx % 2 === 0 ? 'kb-a' : 'kb-b'}`}
            >
              <img src={slide.src} alt={slide.alt} />
            </div>
          ))}
          <div className="hero-vignette" />
        </div>

        <div className="hero-beam b1" />
        <div className="hero-beam b2" />
        {particles.map((p, i) => (
          <span
            key={i}
            className="particle"
            style={{ left: `${p.left}%`, width: p.size, height: p.size, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s` }}
          />
        ))}

        <div className="container hero-container">
          <div className="hero-left">
            <div className="hero-brand">
              <div className="hero-logo">
                <span className="hero-logo-halo" aria-hidden="true" />
                <span className="hero-logo-ring" aria-hidden="true" />
                <div className="hero-logo-core">
                  <img src={site.logo} alt="Rock Rajesh Academy logo" />
                  <span className="hero-logo-sheen" aria-hidden="true" />
                </div>
              </div>

              <h1 className="hero-title">
                <span>Rock Rajesh</span>
                <span className="sub">Academy</span>
              </h1>
            </div>

            <p className="hero-tagline">
              {site.tagline.map((t, i) => (
                <span key={t}>
                  {t}
                  {i < site.tagline.length - 1 && <i>|</i>}
                </span>
              ))}
            </p>

            <p className="hero-sub">
              A premium performing arts academy where passion meets discipline –
              training dancers, musicians and actors for the grandest stages.
            </p>

            <div className="hero-cta">
              <Link to="/register" className="btn btn-gold">Join the Academy <Icon name="arrow" size={18} /></Link>
              <Link to="/courses/dance" className="btn btn-outline">Explore Courses</Link>
            </div>

            <div className="hero-controls">
              <button
                type="button"
                data-music-toggle
                className={`music-pill ${musicOn ? 'on' : ''}`}
                onClick={toggleMusic}
                aria-pressed={musicOn}
              >
                <Icon name={musicOn ? 'volume' : 'mute'} size={15} />
                <span>
                  {musicOn
                    ? `${heroAudio.label}: Playing (Stop)`
                    : awaitingGesture
                      ? `Tap anywhere for ${heroAudio.label}`
                      : `Play ${heroAudio.label}`}
                </span>
                {musicOn && (
                  <span className="eq-bars" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                )}
              </button>

              {!settled ? (
                <>
                  <div className="slide-status" aria-live="polite">
                    <span className="slide-count">{String(slideIdx + 1).padStart(2, '0')} / {heroSlides.length}</span>
                    <span className="slide-caption">{activeSlide.caption}</span>
                  </div>
                  <button type="button" className="hero-ctrl-btn" onClick={skipIntro}>
                    <Icon name="skip" size={14} /> Skip Intro
                  </button>
                </>
              ) : (
                <button type="button" className="hero-ctrl-btn" onClick={replayIntro}>
                  <Icon name="replay" size={14} /> Replay Showcase
                </button>
              )}
            </div>
          </div>

          <div className={`hero-right ${settled ? 'visible' : ''}`} aria-hidden={!settled}>
            <div className="hero-right-stack">
              {/* FOUNDER SPOTLIGHT CARD */}
              <div className="hero-founder-spotlight">
                <div
                  className="hero-spotlight-backdrop"
                  style={{ backgroundImage: `url(${heroClassicalBackdrop})` }}
                  aria-hidden="true"
                />
                <div className="hero-spotlight-body">
                  <div className="hero-spotlight-copy">
                    <span className="hero-spotlight-pill">{heroTeacher.role}</span>
                    <h2 className="hero-spotlight-name">{heroTeacher.name}</h2>
                    <p className="hero-spotlight-sub">
                      {heroTeacher.award} · Visionary Founder
                    </p>
                  </div>

                  <div className="hero-spotlight-portrait">
                    <img
                      src={heroTeacher.src}
                      alt={heroTeacher.alt}
                      loading="eager"
                      style={{ objectPosition: heroTeacher.pos || '52% 14%' }}
                    />
                    <div className="hero-spotlight-fade" aria-hidden="true" />
                  </div>
                </div>

                <div className="hero-spotlight-strip">
                  Leading 5 Branches Across Andhra Pradesh · Established 2024
                </div>
              </div>

              {mastersList.length > 0 && (
                <div
                  className="hero-masters-slider"
                  onMouseEnter={() => setMasterPaused(true)}
                  onMouseLeave={() => setMasterPaused(false)}
                  onTouchStart={(e) => { setMasterPaused(true); mastersSwipe.onTouchStart(e); }}
                  onTouchEnd={(e) => { mastersSwipe.onTouchEnd(e); setMasterPaused(false); }}
                  aria-roledescription="carousel"
                  aria-label="Academy Masters and Leadership"
                >
                  <div className="hero-masters-viewport">
                    <div
                      className={`hero-masters-track ${masterAnim ? '' : 'no-anim'}`}
                      style={{ transform: `translate3d(-${masterIdx * (100 / 3)}%, 0, 0)` }}
                      onTransitionEnd={() => {
                        if (masterIdx >= mastersList.length) {
                          setMasterAnim(false);
                          setMasterIdx(0);
                        }
                      }}
                    >
                      {masterTrack.map((m, idx) => (
                        <div className="hero-master-slot" key={`${m.name}-${idx}`}>
                          <Link
                            to="/faculty"
                            className={`hero-master-tile ${idx === masterIdx ? 'lead' : ''}`}
                          >
                            <div className="hero-master-photo">
                              <img
                                src={m.image}
                                alt={m.name}
                                loading="lazy"
                                style={{ objectPosition: m.pos || 'center 12%' }}
                              />
                              <div className="hero-master-photo-fade" aria-hidden="true" />
                            </div>
                            <div className="hero-master-info">
                              <strong>{m.name}</strong>
                              <span>{m.role}</span>
                            </div>
                          </Link>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <button type="button" className="scroll-cue" aria-label="Scroll down" onClick={() => { const el = document.getElementById('stats'); if (el) el.scrollIntoView({ behavior: 'smooth' }); }}><Icon name="chevron" size={22} /></button>
      </section>

      {/* STATS */}
      <section className="stats" id="stats">
        <div className="container stats-grid">
          {stats.map((s) => (
            <Reveal className="stat" key={s.label}>
              <div className="stat-num"><CountUp end={s.value} suffix={s.suffix} /></div>
              <div className="stat-label">{s.label}</div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* DISCIPLINES */}
      <section className="section">
        <div className="container">
          <SectionTitle
            eyebrow="What we teach"
            title="Four Disciplines. One Academy."
            sub="Whatever your passion, our masters will guide you from the very first step to the final bow."
          />
          <div className="grid g4">
            {Object.entries(courseCategories).map(([key, c], i) => (
              <Reveal delay={i * 120} key={key}>
                <Link to={`/courses/${key}`} className="disc-card card">
                  <Placeholder src={c.homeImage || c.image} alt={c.eyebrow} icon={c.icon} label={`${c.eyebrow} – photo coming soon`} ratio="4 / 3" rounded={false} />
                  <div className="disc-body">
                    <span className="disc-icon"><Icon name={c.icon} size={24} /></span>
                    <h3>{c.eyebrow}</h3>
                    <p>{c.courses.map((x) => x.name).join(' · ')}</p>
                    <span className="link-arrow">View courses <Icon name="arrow" size={16} /></span>
                  </div>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ABOUT TEASER */}
      <section className="section section-alt">
        <div className="container split">
          <Reveal className="split-media">
            <AboutMediaSlider items={aboutSliderImages} />
            <div className="media-badge"><strong>5</strong><span>Branches</span></div>
          </Reveal>
          <Reveal delay={150}>
            <span className="eyebrow">About the academy</span>
            <h2 className="h2-left">Where Tradition Meets the Spotlight</h2>
            <span className="gold-line left" />
            <p>
              Rock Rajesh Academy is a premium performing arts institution led by its
              founder and director, <strong>{site.founder}</strong>{' '}
              <span className="founder-award-inline">({site.founderAward})</span>. We combine
              classical discipline with modern showmanship, giving every student the training, stage
              and confidence to shine.
            </p>
            <ul className="bullets">
              <li><Icon name="check" size={18} /> Classical and western dance, music, acting and karate under one roof</li>
              <li><Icon name="check" size={18} /> Five branches with trained masters and structured levels</li>
              <li><Icon name="check" size={18} /> Regular performances, competitions and annual day</li>
            </ul>
            <div className="btn-row">
              <Link to="/about" className="btn btn-gold">Our Story</Link>
              <Link to="/founder" className="btn btn-outline">Meet the Founder</Link>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ACHIEVEMENTS */}
      <section className="section achieve-band">
        <div className="container">
          <SectionTitle eyebrow="Our pride" title="A Record Worth Applauding" sub="Trophies, titles and memories earned on the biggest competition stages." />
          <div className="grid g4">
            {achievementHighlights.map((h, i) => (
              <Reveal delay={i * 100} key={h.title}>
                <div className="hl-card">
                  <Icon name={h.icon} size={34} />
                  <div className="hl-value">{h.value}</div>
                  <div className="hl-title">{h.title}</div>
                </div>
              </Reveal>
            ))}
          </div>
          <div className="center-row">
            <Link to="/achievements" className="btn btn-gold">See All Achievements</Link>
          </div>
        </div>
      </section>

      {/* WHY US */}
      <section className="section">
        <div className="container">
          <SectionTitle eyebrow="Why choose us" title="The Rock Rajesh Difference" />
          <div className="grid g3">
            {whyUs.map((w, i) => (
              <Reveal delay={(i % 3) * 100} key={w.title}>
                <div className="feat-card card">
                  <span className="feat-icon"><Icon name={w.icon} size={26} /></span>
                  <h3>{w.title}</h3>
                  <p>{w.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* GALLERY TEASER */}
      <section className="section section-alt">
        <div className="container">
          <SectionTitle eyebrow="Gallery" title="Moments on Stage" sub="A glimpse of our students in action – photos and videos from performances and events." />
          <div className="grid g3 mini-gal">
            {galleryItems.slice(0, 6).map((g, i) => (
              <Reveal delay={(i % 3) * 90} key={g.id}>
                <Link to="/gallery" className="gal-item">
                  <Placeholder src={g.image} icon={g.type === 'video' ? 'play' : 'image'} label={g.category} ratio="4 / 3" />
                  <span className="gal-cap">{g.category}</span>
                </Link>
              </Reveal>
            ))}
          </div>
          <div className="center-row">
            <Link to="/gallery" className="btn btn-outline">View Full Gallery</Link>
          </div>
        </div>
      </section>

      {/* EVENTS */}
      <section className="section">
        <div className="container">
          <SectionTitle eyebrow="Mark your calendar" title="Upcoming Events" />
          <div className="grid g3">
            {upcoming.map((e, i) => {
              const d = getEventDateParts(e);
              return (
                <Reveal delay={i * 100} key={e.id}>
                  <div className="ev-card card">
                    <div className={`ev-date ${d.compact ? 'compact' : ''}`}>
                      <strong>{d.primary}</strong>
                      {d.secondary && <span>{d.secondary}</span>}
                      <small>{d.year}</small>
                    </div>
                    <div>
                      <span className="tag">{e.type}</span>
                      <h3>{e.title}</h3>
                      <p><Icon name="pin" size={14} /> {e.place}</p>
                    </div>
                  </div>
                </Reveal>
              );
            })}
          </div>
          <div className="center-row">
            <Link to="/events" className="btn btn-outline">All Events</Link>
          </div>
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section className="section section-alt">
        <div className="container narrow">
          <SectionTitle eyebrow="Testimonials" title="Loved by Students & Parents" />
          <Reveal><TestimonialSlider /></Reveal>
        </div>
      </section>

      {/* CTA */}
      <section className="cta-band">
        <div className="container">
          <Reveal>
            <h2>Ready to Take the Stage?</h2>
            <p>Register online today and begin your journey in dance, music or acting.</p>
            <div className="btn-row center">
              <Link to="/register" className="btn btn-gold">Online Registration</Link>
              <Link to="/contact" className="btn btn-outline">Talk to Us</Link>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
