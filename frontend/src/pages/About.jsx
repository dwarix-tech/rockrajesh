import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  site, whyUs, pageCovers, pageCoverPositions, aboutGroupPhoto, academyRegistrationCertificate,
} from '../data/siteData.js';
import { usePageTitle } from '../hooks.js';
import PageHero from '../components/PageHero.jsx';
import Reveal from '../components/Reveal.jsx';
import Icon from '../components/Icon.jsx';
import Placeholder from '../components/Placeholder.jsx';
import SectionTitle from '../components/SectionTitle.jsx';
import SampleTag from '../components/SampleTag.jsx';

const values = [
  { icon: 'star', title: 'Passion', text: 'We teach with heart, and we help every student discover theirs.' },
  { icon: 'check', title: 'Discipline', text: 'Practice, punctuality and respect are the foundation of every artist.' },
  { icon: 'award', title: 'Excellence', text: 'We aim high – in the classroom, on stage and in competitions.' },
  { icon: 'user', title: 'Inclusion', text: 'Every child and adult is welcome, whatever their starting point.' },
];

const journey = [
  { year: 'Year', title: 'The Beginning', text: 'The academy opens its doors with a handful of students and a big dream.' },
  { year: 'Year', title: 'Growing Branches', text: 'New branches open across the region as demand for quality training grows.' },
  { year: 'Year', title: 'State-Level Success', text: 'Students represent the academy on the state stage and bring home trophies.' },
  { year: 'Today', title: 'A Trusted Name', text: 'Five branches, dedicated masters and a growing family of performers.' },
];

export default function About() {
  usePageTitle('About Academy');
  const [certZoom, setCertZoom] = useState(false);
  return (
    <>
      <PageHero eyebrow="About us" title="About the Academy" sub="Dance. Music. Acting. One home for performing artists." crumb="About Academy" image={pageCovers.about} pos={pageCoverPositions.about} />

      <section className="section">
        <div className="container split">
          <Reveal className="split-media">
            <Placeholder
              src={aboutGroupPhoto}
              alt="Rock Rajesh Academy students, masters and guests on stage"
              icon="dance"
              label="Academy / group photo"
              ratio="16 / 9"
              pos="center 15%"
            />
          </Reveal>
          <Reveal delay={150}>
            <span className="eyebrow">Our story</span>
            <h2 className="h2-left">Building Performers, Building Confidence</h2>
            <span className="gold-line left" />
            <p>
              Rock Rajesh Academy was founded by <strong>{site.founder}</strong> with a single
              belief: the performing arts change lives. Today the academy teaches classical
              and western dance, music and acting across five branches.
            </p>
            <p>
              Our classes balance tradition with modern stagecraft. Students learn the
              fundamentals, perform regularly and compete at state level and beyond.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="section section-alt" id="registration">
        <div className="container">
          <SectionTitle
            eyebrow="Official Recognition"
            title="Government of Andhra Pradesh Registration"
            sub={site.regFull}
          />
          <Reveal>
            <div className="founder-cert-card card">
              <button
                type="button"
                className="founder-cert-img-btn"
                onClick={() => setCertZoom(true)}
                aria-label="View full-size Government Registration Certificate"
              >
                <img
                  src={academyRegistrationCertificate.image}
                  alt={`${academyRegistrationCertificate.title} — Reg. No ${academyRegistrationCertificate.regNo}`}
                  className="founder-cert-img"
                />
                <span className="cert-zoom-hint">Click to enlarge certificate</span>
              </button>
              <div className="founder-cert-info">
                <span className="tag alt">Reg. No: {academyRegistrationCertificate.regNo}</span>
                <h3>{academyRegistrationCertificate.title}</h3>
                <p>
                  Officially registered as <strong>{academyRegistrationCertificate.registeredName}</strong> under the{' '}
                  <strong>{academyRegistrationCertificate.act}</strong>.
                </p>
                <div className="meta-row">
                  <span><Icon name="shield" size={15} /> {academyRegistrationCertificate.authority}</span>
                  <span><Icon name="check" size={15} /> Application No: {academyRegistrationCertificate.applicationNo}</span>
                  <span><Icon name="calendar" size={15} /> Date of Registration: {academyRegistrationCertificate.issuedDate}</span>
                </div>
                <p className="muted" style={{ fontSize: '0.84rem', marginTop: 8 }}>
                  <Icon name="pin" size={14} /> {academyRegistrationCertificate.address}
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section">
        <div className="container grid g2">
          <Reveal><div className="card pad mv-card"><span className="feat-icon"><Icon name="star" size={26} /></span><h3>Our Mission</h3><p>To provide world-class training in dance, music and acting that builds skill, character and confidence in every student.</p></div></Reveal>
          <Reveal delay={120}><div className="card pad mv-card"><span className="feat-icon"><Icon name="trophy" size={26} /></span><h3>Our Vision</h3><p>To be South India’s most trusted performing arts academy – a place where talent is nurtured from the village stage to the national stage.</p></div></Reveal>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <SectionTitle eyebrow="What we stand for" title="Our Values" />
          <div className="grid g4">
            {values.map((v, i) => (
              <Reveal delay={i * 100} key={v.title}>
                <div className="feat-card card center-text">
                  <span className="feat-icon"><Icon name={v.icon} size={26} /></span>
                  <h3>{v.title}</h3>
                  <p>{v.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container narrow">
          <SectionTitle eyebrow="Our journey" title="Milestones" />
          <div className="timeline">
            {journey.map((j, i) => (
              <Reveal className="tl-item" delay={i * 100} key={j.title}>
                <span className="tl-dot" />
                <div className="tl-year">{j.year} <SampleTag /></div>
                <h3>{j.title}</h3>
                <p>{j.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <SectionTitle eyebrow="Why families choose us" title="Why Rock Rajesh Academy" />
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
          <div className="center-row">
            <Link to="/register" className="btn btn-gold">Enroll Now</Link>
          </div>
        </div>
      </section>

      {certZoom && (
        <div
          className="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={academyRegistrationCertificate.title}
          onClick={() => setCertZoom(false)}
        >
          <button type="button" className="lb-close" onClick={() => setCertZoom(false)} aria-label="Close">
            <Icon name="close" size={26} />
          </button>
          <div className="lb-stage" onClick={(e) => e.stopPropagation()}>
            <img
              src={academyRegistrationCertificate.image}
              alt={academyRegistrationCertificate.title}
              className="lb-media"
            />
            <div className="lb-caption">
              <strong>{academyRegistrationCertificate.title}</strong>
              <span>Reg. No: {academyRegistrationCertificate.regNo} · {academyRegistrationCertificate.authority}</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
