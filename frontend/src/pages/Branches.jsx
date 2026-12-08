import { Link } from 'react-router-dom';
import { branches } from '../data/siteData.js';
import { usePageTitle } from '../hooks.js';
import PageHero from '../components/PageHero.jsx';
import Reveal from '../components/Reveal.jsx';
import Icon from '../components/Icon.jsx';
import Placeholder from '../components/Placeholder.jsx';
import SampleTag from '../components/SampleTag.jsx';

export default function Branches() {
  usePageTitle('Branches');
  return (
    <>
      <PageHero eyebrow="Find us" title="Our Branches" sub="Five training centres, one standard of excellence. More branches coming soon." crumb="Branches" />

      <section className="section">
        <div className="container grid g3">
          {branches.map((b, i) => (
            <Reveal delay={(i % 3) * 100} key={b.id}>
              <article className="branch-card card">
                <Placeholder icon="pin" label={`${b.name} branch photo`} ratio="16 / 9" rounded={false} />
                <div className="branch-body">
                  <h3>{b.name}</h3>
                  <ul className="info-list">
                    <li><Icon name="pin" size={16} /> {b.address}</li>
                    <li><Icon name="phone" size={16} /> {b.phone}</li>
                    <li><Icon name="clock" size={16} /> {b.timings}</li>
                  </ul>
                  <div className="chip-row">
                    {b.courses.map((c) => <span className="chip" key={c}>{c}</span>)}
                  </div>
                  <div className="btn-row">
                    <Link to={`/register?branch=${b.id}`} className="btn btn-gold btn-sm">Register Here</Link>
                    <a href={`https://www.google.com/maps/search/${encodeURIComponent('Rock Rajesh Academy ' + b.name)}`} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">Directions</a>
                  </div>
                </div>
              </article>
            </Reveal>
          ))}
          <Reveal delay={200}>
            <div className="branch-card card soon">
              <Icon name="star" size={34} />
              <h3>New Branches Soon</h3>
              <p>We are growing! More branches will open across the region.</p>
            </div>
          </Reveal>
        </div>
        <p className="container muted center-text"><SampleTag /> Addresses, phone numbers and timings are placeholders.</p>
      </section>
    </>
  );
}
