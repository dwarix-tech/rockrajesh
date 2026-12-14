import { Link } from 'react-router-dom';
import { branches, pageCovers, pageCoverPositions } from '../data/siteData.js';
import { usePageTitle } from '../hooks.js';
import PageHero from '../components/PageHero.jsx';
import Reveal from '../components/Reveal.jsx';
import Icon from '../components/Icon.jsx';
import Placeholder from '../components/Placeholder.jsx';

export default function Branches() {
  usePageTitle('Branches');
  return (
    <>
      <PageHero eyebrow="Find us" title="Our Branches" sub="Five training centres, one standard of excellence. More branches coming soon." crumb="Branches" image={pageCovers.branches} pos={pageCoverPositions.branches} />

      <section className="section">
        <div className="container grid g3">
          {branches.map((b, i) => {
            const locationUrl = b.mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Rock Rajesh Academy ' + b.name)}`;
            return (
            <Reveal delay={(i % 3) * 100} key={b.id}>
              <article className={`branch-card card ${b.highlight || ''}`}>
                <Placeholder src={b.image} alt={`${b.name} branch`} icon="pin" label={`${b.name} branch photo`} ratio="16 / 9" rounded={false} />
                <div className="branch-body">
                  <div className="branch-head-row">
                    <h3>{b.name}</h3>
                    {b.badge && (
                      <span className={`branch-badge ${b.highlight || ''}`}>
                        <Icon name={b.badgeIcon || 'star'} size={13} /> {b.badge}
                      </span>
                    )}
                  </div>
                  <ul className="info-list">
                    <li>
                      <Icon name="pin" size={16} />{' '}
                      <a href={locationUrl} target="_blank" rel="noreferrer" className="info-link">
                        {b.address}
                      </a>
                    </li>
                    <li>
                      <Icon name="phone" size={16} />{' '}
                      <span>
                        {b.phone.split(' / ').map((num, idx) => (
                          <span key={num}>
                            {idx > 0 && ' / '}
                            <a href={`tel:${num.replace(/\s+/g, '')}`} className="info-link phone-link">{num}</a>
                          </span>
                        ))}
                      </span>
                    </li>
                    <li><Icon name="clock" size={16} /> {b.timings}</li>
                    {b.started && (
                      <li><Icon name="calendar" size={16} /> Started: <strong className="branch-date">{b.started}</strong></li>
                    )}
                  </ul>
                  <div className="chip-row">
                    {b.courses.map((c) => (
                      <Link to={`/courses/${c.toLowerCase()}`} className="chip chip-link" key={c}>
                        {c}
                      </Link>
                    ))}
                  </div>
                  <div className="btn-row">
                    <Link to={`/register?branch=${b.id}`} className="btn btn-gold btn-sm">Register Here</Link>
                    <a href={locationUrl} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                      <Icon name="pin" size={15} /> Location
                    </a>
                  </div>
                </div>
              </article>
            </Reveal>
            );
          })}
          <Reveal delay={200}>
            <div className="branch-card card soon">
              <Icon name="star" size={34} />
              <h3>New Branches Soon</h3>
              <p>We are growing! More branches will open across the region.</p>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
