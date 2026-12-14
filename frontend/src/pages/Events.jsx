import { useState } from 'react';
import { events, pageCovers, pageCoverPositions } from '../data/siteData.js';
import { usePageTitle, getEventDateParts } from '../hooks.js';
import PageHero from '../components/PageHero.jsx';
import Reveal from '../components/Reveal.jsx';
import Icon from '../components/Icon.jsx';
import SampleTag from '../components/SampleTag.jsx';

export default function Events() {
  usePageTitle('Events & Competitions');
  const [tab, setTab] = useState('upcoming');
  const list = events
    .filter((e) => (tab === 'upcoming' ? e.upcoming : !e.upcoming))
    .sort((a, b) => (tab === 'upcoming' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)));

  return (
    <>
      <PageHero eyebrow="What’s on" title="Events & Competitions" sub="Annual days, competitions, workshops and temple performances." crumb="Events" image={pageCovers.events} pos={pageCoverPositions.events} />
      <section className="section">
        <div className="container narrow">
          <div className="tabs">
            <button className={tab === 'upcoming' ? 'on' : ''} onClick={() => setTab('upcoming')}>Upcoming</button>
            <button className={tab === 'past' ? 'on' : ''} onClick={() => setTab('past')}>Past Events</button>
          </div>
          <div className="ev-list">
            {list.map((e, i) => {
              const d = getEventDateParts(e);
              return (
                <Reveal delay={i * 80} key={e.id}>
                  <div className="ev-card card wide">
                    <div className={`ev-date ${d.compact ? 'compact' : ''}`}>
                      <strong>{d.primary}</strong>
                      {d.secondary && <span>{d.secondary}</span>}
                      <small>{d.year}</small>
                    </div>
                    <div className="ev-info">
                      <div><span className="tag">{e.type}</span> {e.sample && <SampleTag />}</div>
                      <h3>{e.title}</h3>
                      <p>{e.desc}</p>
                      <p className="muted"><Icon name="pin" size={14} /> {e.place}</p>
                    </div>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
