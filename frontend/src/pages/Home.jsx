import { useEffect, useLayoutEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  site, stats, courseCategories, achievementHighlights, whyUs,
  galleryItems, events, heroSlides, heroShowcaseProfiles, heroClassicalBackdrop, heroAudio, aboutSliderImages,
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
  const [profileIdx, setProfileIdx] = useState(0);
  const [profilePaused, setProfilePaused] = useState(false);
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

  // Rotate Founder & Academy Leadership portraits once settled
  useEffect(() => {
    if (!settled || profilePaused || heroShowcaseProfiles.length <= 1) return undefined;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return undefined;
    }
    const timer = setInterval(() => {
      setProfileIdx((prev) => (prev + 1) % heroShowcaseProfiles.length);
    }, 3800);
    return () => clearInterval(timer);
  }, [settled, profilePaused]);

  const stepProfile = (delta) =>
    setProfileIdx((prev) => (prev + delta + heroShowcaseProfiles.length) % heroShowcaseProfiles.length);
  const profileSwipe = useSwipe(() => stepProfile(1), () => stepProfile(-1));

  const skipIntro = () => {
    setSlideIdx(heroSlides.length - 1);
    setProfileIdx(0);
    setSettled(true);
  };

  const replayIntro = () => {
    setSlideIdx(0);
    setProfileIdx(0);
    setSettled(false);
  };

  const activeSlide = heroSlides[slideIdx];
  const activeProfile = heroShowcaseProfiles[profileIdx];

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
            <div
              className="hero-teacher-frame"
              onMouseEnter={() => setProfilePaused(true)}
              onMouseLeave={() => setProfilePaused(false)}
              onTouchStart={(e) => { setProfilePaused(true); profileSwipe.onTouchStart(e); }}
              onTouchEnd={(e) => { profileSwipe.onTouchEnd(e); setProfilePaused(false); }}
            >
              <div className="hero-teacher-glow" aria-hidden="true" />
              <div className="hero-teacher-stage" aria-roledescription="carousel" aria-label="Founder and academy masters">
                {heroShowcaseProfiles.map((p, i) => (
                  <img
                    key={p.name}
                    src={p.src}
                    alt={p.alt}
                    loading={i === 0 ? 'eager' : 'lazy'}
                    style={{ objectPosition: p.pos || 'center 15%' }}
                    className={`hero-teacher-img ${i === profileIdx ? 'on' : ''}`}
                  />
                ))}
                <button
                  type="button"
                  className="hero-teacher-nav prev"
                  onClick={() => stepProfile(-1)}
                  aria-label="Previous leader photo"
                >
                  <Icon name="left" size={16} />
                </button>
                <button
                  type="button"
                  className="hero-teacher-nav next"
                  onClick={() => stepProfile(1)}
                  aria-label="Next leader photo"
                >
                  <Icon name="right" size={16} />
                </button>
              </div>
              <div className="hero-teacher-badge" aria-live="polite">
                <div className="teacher-badge-top">
                  <span className="teacher-role">{activeProfile.role}</span>
                  <span className="teacher-count">
                    {String(profileIdx + 1).padStart(2, '0')} / {heroShowcaseProfiles.length}
                  </span>
                </div>
                <strong>{activeProfile.name}</strong>
                {activeProfile.award && <span className="teacher-award">{activeProfile.award}</span>}
                <div className="hero-teacher-dots">
                  {heroShowcaseProfiles.map((p, i) => (
                    <button
                      type="button"
                      key={p.name}
                      className={i === profileIdx ? 'on' : ''}
                      onClick={() => setProfileIdx(i)}
                      aria-label={`Show ${p.name}`}
                    />
                  ))}
                </div>
              </div>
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
