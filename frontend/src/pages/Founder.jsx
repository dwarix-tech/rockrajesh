import { useState } from 'react';
import { Link } from 'react-router-dom';
import { site, pageCovers, pageCoverPositions, heroTeacher, founderCertificate } from '../data/siteData.js';
import { usePageTitle } from '../hooks.js';
import PageHero from '../components/PageHero.jsx';
import Reveal from '../components/Reveal.jsx';
import Icon from '../components/Icon.jsx';
import Placeholder from '../components/Placeholder.jsx';
import SectionTitle from '../components/SectionTitle.jsx';

const milestones = [
  { title: 'Started teaching', text: 'Began training students in dance with a passion for classical and western forms.' },
  { title: 'Founded the academy', text: 'Established Rock Rajesh Academy to bring quality performing arts training to the region.' },
  { title: 'Expanded to five branches', text: 'Bhimadolu, Pulla, Dwaraka Tirumala, Narayanapuram and Gundugolunu.' },
  { title: 'State-level recognition', text: 'Led students to state-level competitions and trophy wins.' },
];

export default function Founder() {
  usePageTitle('Founder');
  const [certZoom, setCertZoom] = useState(false);

  return (
    <>
      <PageHero
        eyebrow={`Founder & Director · ${site.founderAward}`}
        title="Rock Rajesh Dance Master"
        sub="The vision, the teacher and the heart of the academy."
        crumb="Founder"
        image={pageCovers.founder}
        pos={pageCoverPositions.founder}
      />

      <section className="section">
        <div className="container split">
          <Reveal className="split-media">
            <Placeholder
              src={heroTeacher.src}
              alt={heroTeacher.alt}
              icon="user"
              label="Founder portrait – coming soon"
              ratio="4 / 5"
              pos="center 12%"
            />
            <div className="media-badge"><strong>Founder</strong><span>& Director</span></div>
          </Reveal>
          <Reveal delay={150}>
            <span className="eyebrow">Biography</span>
            <h2 className="h2-left">{site.founder}</h2>
            <div className="founder-award-pill">
              <Icon name="award" size={16} />
              <span>{site.founderAward}</span>
            </div>
            <span className="gold-line left" />
            <p>
              A dancer, teacher and mentor, {site.founder} founded the academy to give young
              artists a place to learn, perform and grow. His approach blends strict
              fundamentals with the freedom to express – so every student finds their own style.
            </p>
            <p>
              Under his guidance the academy has grown to five branches and has taken its
              students to state-level stages and beyond.
            </p>
            <div className="btn-row">
              <Link to="/achievements" className="btn btn-gold">View Achievements</Link>
              <Link to="/faculty" className="btn btn-outline">Meet the Masters</Link>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <SectionTitle
            eyebrow="Honour & Certification"
            title="Award & Certified Dance Teacher Credential"
            sub={`${founderCertificate.award} · Official teaching certification presented to ${founderCertificate.recipient}.`}
          />
          <Reveal>
            <div className="founder-cert-card card">
              <button
                type="button"
                className="founder-cert-img-btn"
                onClick={() => setCertZoom(true)}
                aria-label="View full-size certificate"
              >
                <img
                  src={founderCertificate.image}
                  alt={`${founderCertificate.title} — ${founderCertificate.recipient}`}
                  className="founder-cert-img"
                />
                <span className="cert-zoom-hint">Click to enlarge certificate</span>
              </button>
              <div className="founder-cert-info">
                <span className="tag alt">{founderCertificate.award}</span>
                <h3>{founderCertificate.title}</h3>
                <p>
                  Awarded to <strong>{founderCertificate.recipient}</strong> for verified mastery in{' '}
                  {founderCertificate.skills.join(', ')}.
                </p>
                <div className="meta-row">
                  <span><Icon name="award" size={15} /> {founderCertificate.issuer}</span>
                  <span><Icon name="check" size={15} /> ID: {founderCertificate.certId}</span>
                  <span><Icon name="calendar" size={15} /> {founderCertificate.issuedDate}</span>
                </div>
                <div className="chip-row">
                  {founderCertificate.skills.map((skill) => (
                    <span className="chip" key={skill}>{skill}</span>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section">
        <div className="container narrow">
          <Reveal>
            <blockquote className="big-quote">
              <Icon name="star" size={28} />
              <p>Every child has a stage inside them. Our job is to help them find it.</p>
              <cite>— {site.founder} · {site.founderAward}</cite>
            </blockquote>
          </Reveal>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container narrow">
          <SectionTitle eyebrow="The journey" title="Milestones" />
          <div className="timeline">
            {milestones.map((m, i) => (
              <Reveal className="tl-item" delay={i * 100} key={m.title}>
                <span className="tl-dot" />
                <h3>{m.title}</h3>
                <p>{m.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {certZoom && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={founderCertificate.title} onClick={() => setCertZoom(false)}>
          <button type="button" className="lb-close" onClick={() => setCertZoom(false)} aria-label="Close">
            <Icon name="close" size={26} />
          </button>
          <div className="lb-stage" onClick={(e) => e.stopPropagation()}>
            <img src={founderCertificate.image} alt={founderCertificate.title} className="lb-media" />
            <div className="lb-caption">
              <strong>{founderCertificate.title}</strong>
              <span>{founderCertificate.issuer} · {founderCertificate.certId}</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
