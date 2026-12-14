import { achievementHighlights, achievementRecords, studentAchievements, certificates, pageCovers, pageCoverPositions } from '../data/siteData.js';
import { usePageTitle } from '../hooks.js';
import PageHero from '../components/PageHero.jsx';
import Reveal from '../components/Reveal.jsx';
import Icon from '../components/Icon.jsx';
import Placeholder from '../components/Placeholder.jsx';
import SectionTitle from '../components/SectionTitle.jsx';
import SampleTag from '../components/SampleTag.jsx';

export default function Achievements() {
  usePageTitle('Achievements');
  return (
    <>
      <PageHero eyebrow="Our pride" title="Achievements" sub="State-level wins, a hat-trick of trophies and records across South India." image={pageCovers.achievements} pos={pageCoverPositions.achievements} />

      <section className="section achieve-band">
        <div className="container">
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
        </div>
      </section>

      <section className="section">
        <div className="container">
          <SectionTitle eyebrow="Competition record" title="Trophies & Titles" sub="Every record below will be backed by photographs, certificates and official evidence." />
          <div className="record-list">
            {achievementRecords.map((r, i) => (
              <Reveal delay={(i % 3) * 80} key={r.title + r.year}>
                <article className="record card">
                  <div className="record-photo">
                    <Placeholder src={r.image} icon="trophy" label="Competition photo" ratio="4 / 3" rounded={false} />
                  </div>
                  <div className="record-body">
                    <div className="record-top">
                      <span className="year-badge">{r.year}</span>
                      <span className="tag">{r.level}</span>
                      <span className="tag alt">{r.category}</span>
                      <SampleTag />
                    </div>
                    <h3>{r.title}</h3>
                    <p className="muted"><Icon name="pin" size={14} /> {r.location}</p>
                    <p>{r.note}</p>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <SectionTitle eyebrow="Our stars" title="Individual Student Achievements" />
          <div className="grid g4">
            {studentAchievements.map((s, i) => (
              <Reveal delay={i * 90} key={s.student}>
                <div className="person-card card">
                  <Placeholder src={s.image} icon="user" label="Student photo" ratio="1 / 1" rounded={false} />
                  <div className="person-body">
                    <h3>{s.student} <SampleTag /></h3>
                    <p className="gold-text">{s.title}</p>
                    <small>{s.event}</small>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <SectionTitle eyebrow="Recognition" title="Certificates & Badges" />
          <div className="grid g4">
            {certificates.map((c, i) => (
              <Reveal delay={i * 90} key={c.title}>
                <div className="cert-card">
                  <div className="cert-seal"><Icon name="award" size={28} /></div>
                  <h3>{c.title}</h3>
                  <p>{c.issuer}</p>
                  <span className="year-badge">{c.year}</span>
                  <SampleTag />
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
