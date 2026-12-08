import { Link } from 'react-router-dom';
import {
  site, stats, courseCategories, achievementHighlights, whyUs,
  galleryItems, events, SHOW_SAMPLE_TAGS,
} from '../data/siteData.js';
import { usePageTitle, formatDate } from '../hooks.js';
import Reveal from '../components/Reveal.jsx';
import CountUp from '../components/CountUp.jsx';
import Icon from '../components/Icon.jsx';
import Placeholder from '../components/Placeholder.jsx';
import SectionTitle from '../components/SectionTitle.jsx';
import TestimonialSlider from '../components/TestimonialSlider.jsx';

const particles = Array.from({ length: 24 }, (_, i) => ({
  left: (i * 37) % 100,
  size: 3 + ((i * 7) % 5),
  delay: (i * 1.3) % 9,
  dur: 9 + ((i * 3) % 8),
}));

export default function Home() {
  usePageTitle('');
  const upcoming = events.filter((e) => e.upcoming).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);

  return (
    <>
      {/* HERO */}
      <section className="hero">
        <div
          className="hero-bg"
          style={site.heroImage ? { backgroundImage: `url(${site.heroImage})` } : undefined}
        />
        <div className="hero-beam b1" />
        <div className="hero-beam b2" />
        {particles.map((p, i) => (
          <span
            key={i}
            className="particle"
            style={{ left: `${p.left}%`, width: p.size, height: p.size, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s` }}
          />
        ))}
        <div className="container hero-inner">
          <div className="hero-logo">
            <img src={site.logo} alt="Rock Rajesh Academy logo" />
          </div>
          <h1 className="hero-title">
            <span>Rock Rajesh</span>
            <span className="sub">Academy</span>
          </h1>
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
        </div>
        <button type="button" className="scroll-cue" aria-label="Scroll down" onClick={() => { const el = document.getElementById('stats'); if (el) el.scrollIntoView({ behavior: 'smooth' }); }}><Icon name="chevron" size={22} /></button>
      </section>

      {/* STATS */}
      <section className="stats" id="stats">
        <div className="container stats-grid">
          {stats.map((s) => (
            <Reveal className="stat" key={s.label}>
              <div className="stat-num"><CountUp end={s.value} suffix={s.suffix} /></div>
              <div className="stat-label">{s.label}{s.sample && SHOW_SAMPLE_TAGS ? ' *' : ''}</div>
            </Reveal>
          ))}
        </div>
        {SHOW_SAMPLE_TAGS && <p className="sample-note container">* Sample figures – to be replaced with real numbers.</p>}
      </section>

      {/* DISCIPLINES */}
      <section className="section">
        <div className="container">
          <SectionTitle
            eyebrow="What we teach"
            title="Three Arts. One Academy."
            sub="Whatever your passion, our masters will guide you from the very first step to the final bow."
          />
          <div className="grid g3">
            {Object.entries(courseCategories).map(([key, c], i) => (
              <Reveal delay={i * 120} key={key}>
                <Link to={`/courses/${key}`} className="disc-card card">
                  <Placeholder icon={c.icon} label={`${c.eyebrow} – photo coming soon`} ratio="4 / 3" rounded={false} />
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
            <Placeholder icon="dance" label="Founder / student performance photo" ratio="4 / 5" />
            <div className="media-badge"><strong>5</strong><span>Branches</span></div>
          </Reveal>
          <Reveal delay={150}>
            <span className="eyebrow">About the academy</span>
            <h2 className="h2-left">Where Tradition Meets the Spotlight</h2>
            <span className="gold-line left" />
            <p>
              Rock Rajesh Academy is a premium performing arts institution led by its
              founder and director, <strong>{site.founder}</strong>. We combine classical
              discipline with modern showmanship, giving every student the training, stage
              and confidence to shine.
            </p>
            <ul className="bullets">
              <li><Icon name="check" size={18} /> Classical and western dance, music and acting under one roof</li>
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
            {upcoming.map((e, i) => (
              <Reveal delay={i * 100} key={e.id}>
                <div className="ev-card card">
                  <div className="ev-date">
                    <strong>{formatDate(e.date, { day: '2-digit' })}</strong>
                    <span>{formatDate(e.date, { month: 'short' })}</span>
                    <small>{formatDate(e.date, { year: 'numeric' })}</small>
                  </div>
                  <div>
                    <span className="tag">{e.type}</span>
                    <h3>{e.title}</h3>
                    <p><Icon name="pin" size={14} /> {e.place}</p>
                  </div>
                </div>
              </Reveal>
            ))}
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
