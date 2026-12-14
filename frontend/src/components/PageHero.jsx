import { Link } from 'react-router-dom';

export default function PageHero({ eyebrow, title, sub, crumb, image, pos }) {
  return (
    <section className={`page-hero ${image ? 'has-bg' : ''}`}>
      {image && (
        <div
          className="page-hero-bg"
          style={{ backgroundImage: `url(${image})`, backgroundPosition: pos || undefined }}
        />
      )}
      <div className="page-hero-glow" />
      <div className="container page-hero-inner">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <span>{crumb || title}</span>
        </nav>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        <span className="gold-line" />
        {sub && <p className="page-sub">{sub}</p>}
      </div>
    </section>
  );
}
