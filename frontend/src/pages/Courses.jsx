import { Link } from 'react-router-dom';
import { courseCategories } from '../data/siteData.js';
import { usePageTitle } from '../hooks.js';
import PageHero from '../components/PageHero.jsx';
import Reveal from '../components/Reveal.jsx';
import Icon from '../components/Icon.jsx';
import Placeholder from '../components/Placeholder.jsx';
import SectionTitle from '../components/SectionTitle.jsx';

const levels = [
  { n: '01', t: 'Beginner', d: 'Foundations and first steps.' },
  { n: '02', t: 'Intermediate', d: 'Technique, rhythm and repertoire.' },
  { n: '03', t: 'Advanced', d: 'Mastery and expression.' },
  { n: '04', t: 'Performance', d: 'Stage, competitions and certificates.' },
];

export default function Courses({ category }) {
  const c = courseCategories[category];
  usePageTitle(c.title);
  const others = Object.entries(courseCategories).filter(([k]) => k !== category);

  return (
    <>
      <PageHero eyebrow={c.eyebrow} title={c.title} sub={c.intro} crumb={c.title} image={c.image} pos={c.coverPos} />

      <section className="section">
        <div className="container">
          <SectionTitle eyebrow="Programmes" title={`Our ${c.eyebrow} Programmes`} />
          <div className="grid g2">
            {c.courses.map((course, i) => (
              <Reveal delay={(i % 2) * 120} key={course.name}>
                <article className="course-card card">
                  <Placeholder src={course.image} alt={course.name} icon={c.icon} label={`${course.name} photo`} ratio="4 / 3" pos={course.pos} rounded={false} />
                  <div className="course-body">
                    <h3>{course.name}</h3>
                    <p>{course.desc}</p>
                    <div className="meta-row">
                      <span><Icon name="award" size={15} /> {course.level}</span>
                      <span><Icon name="clock" size={15} /> {course.duration}</span>
                      <span><Icon name="user" size={15} /> {course.age}</span>
                    </div>
                    <Link to={`/register?course=${encodeURIComponent(course.name)}`} className="btn btn-gold btn-sm">
                      Enroll in {course.name}
                    </Link>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <SectionTitle eyebrow="Your path" title="Levels & Progress" sub="Every student follows a clear path with regular assessments and certificates." />
          <div className="grid g4">
            {levels.map((l, i) => (
              <Reveal delay={i * 100} key={l.n}>
                <div className="level-card card">
                  <span className="level-n">{l.n}</span>
                  <h3>{l.t}</h3>
                  <p>{l.d}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <SectionTitle eyebrow="Also at the academy" title="Explore More Courses" />
          <div className="grid g3">
            {others.map(([key, o]) => (
              <Reveal key={key}>
                <Link to={`/courses/${key}`} className="feat-card card link-card">
                  <span className="feat-icon"><Icon name={o.icon} size={26} /></span>
                  <h3>{o.title}</h3>
                  <p>{o.courses.map((x) => x.name).join(' · ')}</p>
                  <span className="link-arrow">View <Icon name="arrow" size={16} /></span>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
