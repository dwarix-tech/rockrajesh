import Reveal from './Reveal.jsx';

export default function SectionTitle({ eyebrow, title, sub, align = 'center' }) {
  return (
    <Reveal className={`section-head ${align === 'center' ? 'center' : ''}`}>
      {eyebrow && <span className="eyebrow">{eyebrow}</span>}
      <h2>{title}</h2>
      <span className="gold-line" />
      {sub && <p className="section-sub">{sub}</p>}
    </Reveal>
  );
}
