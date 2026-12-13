import { Link } from 'react-router-dom';
import { site, pageCovers, heroTeacher } from '../data/siteData.js';
import { usePageTitle } from '../hooks.js';
import PageHero from '../components/PageHero.jsx';
import Reveal from '../components/Reveal.jsx';
import Icon from '../components/Icon.jsx';
import Placeholder from '../components/Placeholder.jsx';
import SectionTitle from '../components/SectionTitle.jsx';
import SampleTag from '../components/SampleTag.jsx';

const milestones = [
  { title: 'Started teaching', text: 'Began training students in dance with a passion for classical and western forms.' },
  { title: 'Founded the academy', text: 'Established Rock Rajesh Academy to bring quality performing arts training to the region.' },
  { title: 'Expanded to five branches', text: 'Bhimadolu, Dwaraka Tirumala, Narayanapuram, Gundugolunu and Pulla.' },
  { title: 'State-level recognition', text: 'Led students to state-level competitions and trophy wins.' },
];

export default function Founder() {
  usePageTitle('Founder');
  return (
    <>
      <PageHero eyebrow="Founder & Director" title="Rock Rajesh Dance Master" sub="The vision, the teacher and the heart of the academy." crumb="Founder" image={pageCovers.founder} />

      <section className="section">
        <div className="container split">
          <Reveal className="split-media">
            <Placeholder
              src={heroTeacher.src}
              alt={heroTeacher.alt}
              icon="user"
              label="Founder portrait – coming soon"
              ratio="4 / 5"
            />
            <div className="media-badge"><strong>Founder</strong><span>& Director</span></div>
          </Reveal>
          <Reveal delay={150}>
            <span className="eyebrow">Biography</span>
            <h2 className="h2-left">{site.founder}</h2>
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
        <div className="container narrow">
          <Reveal>
            <blockquote className="big-quote">
              <Icon name="star" size={28} />
              <p>Every child has a stage inside them. Our job is to help them find it.</p>
              <cite>— {site.founder} <SampleTag label="Sample quote" /></cite>
            </blockquote>
          </Reveal>
        </div>
      </section>

      <section className="section">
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
    </>
  );
}
