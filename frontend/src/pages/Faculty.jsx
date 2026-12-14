import { faculty, pageCovers, pageCoverPositions } from '../data/siteData.js';
import { usePageTitle } from '../hooks.js';
import PageHero from '../components/PageHero.jsx';
import Reveal from '../components/Reveal.jsx';
import Placeholder from '../components/Placeholder.jsx';
import SampleTag from '../components/SampleTag.jsx';

export default function Faculty() {
  usePageTitle('Masters & Faculty');
  return (
    <>
      <PageHero eyebrow="Our teachers" title="Masters & Faculty" sub="Experienced masters who inspire, correct and celebrate every student." crumb="Masters & Faculty" image={pageCovers.faculty} pos={pageCoverPositions.faculty} />
      <section className="section">
        <div className="container grid g4">
          {faculty.map((f, i) => (
            <Reveal delay={(i % 4) * 90} key={f.name}>
              <div className={`person-card card ${f.founder ? 'founder' : ''}`}>
                <Placeholder src={f.image} icon="user" label="Photo coming soon" ratio="4 / 5" rounded={false} />
                <div className="person-body">
                  <span className="tag">{f.field}</span>
                  <h3>{f.name} {!f.founder && <SampleTag />}</h3>
                  <p className="gold-text">{f.role}</p>
                  <small>{f.bio}</small>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>
    </>
  );
}
