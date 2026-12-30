import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { site, tickerUpdates } from '../data/siteData.js';
import { getStoredUser } from '../api/client.js';
import Icon from './Icon.jsx';

const NAV = [
  { label: 'Home', to: '/' },
  {
    label: 'About',
    children: [
      { label: 'About Academy', to: '/about' },
      { label: 'Founder', to: '/founder' },
      { label: 'Masters & Faculty', to: '/faculty' },
      { label: 'Testimonials', to: '/testimonials' },
    ],
  },
  {
    label: 'Courses',
    children: [
      { label: 'Dance Courses', to: '/courses/dance' },
      { label: 'Music Courses', to: '/courses/music' },
      { label: 'Acting Courses', to: '/courses/acting' },
      { label: 'Karate Courses', to: '/courses/karate' },
    ],
  },
  { label: 'Branches', to: '/branches' },
  { label: 'Achievements', to: '/achievements' },
  { label: 'Gallery', to: '/gallery' },
  { label: 'Events & Programs', to: '/events' },
  { label: 'Contact', to: '/contact' },
];

export default function Navbar({ introActive = false }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [user, setUser] = useState(() => getStoredUser());
  const { pathname } = useLocation();
  const [expandedGroup, setExpandedGroup] = useState(() => {
    const match = NAV.find((item) => item.children?.some((c) => pathname.startsWith(c.to)));
    return match ? match.label : 'About';
  });

  useEffect(() => {
    setOpen(false);
    setUser(getStoredUser());
    const match = NAV.find((item) => item.children?.some((c) => pathname.startsWith(c.to)));
    if (match) setExpandedGroup(match.label);
  }, [pathname]);

  useEffect(() => {
    const onAuthChange = () => setUser(getStoredUser());
    window.addEventListener('rra-auth-change', onAuthChange);
    return () => window.removeEventListener('rra-auth-change', onAuthChange);
  }, []);

  useEffect(() => {
    if (introActive) setOpen(false);
  }, [introActive]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <>
    <header className={`nav ${scrolled ? 'scrolled' : ''} ${introActive ? 'intro-only' : ''}`}>
      <div className="topbar">
        <div className="container nav-container topbar-inner">
          <div className="topbar-left">
            <span className="topbar-link">
              <Icon name="phone" size={14} />
              <a
                href={`https://wa.me/${site.whatsapp}`}
                target="_blank"
                rel="noreferrer"
                className="topbar-wa-btn"
                title={`WhatsApp ${site.phone}`}
                aria-label="Chat on WhatsApp"
              >
                <Icon name="whatsapp" size={14} />
              </a>
              <a href={`tel:${site.phone.replace(/\s+/g, '')}`}>{site.phone}</a>
              {site.altPhone && (
                <>
                  <span aria-hidden="true">/</span>
                  <a href={`tel:${site.altPhone.replace(/\s+/g, '')}`}>{site.altPhone}</a>
                </>
              )}
            </span>
            <a href={`mailto:${site.email}`} className="topbar-link">
              <Icon name="mail" size={14} />
              <span>{site.email}</span>
            </a>
            <a
              href={site.social.instagram}
              target="_blank"
              rel="noreferrer"
              className="topbar-link topbar-ig"
            >
              <Icon name="instagram" size={14} />
              <span>@rock_rajesh_academy</span>
            </a>
          </div>
          <div className="topbar-right">
            <Link to="/about#registration" className="topbar-pill topbar-reg-pill" title={site.regFull}>
              <i aria-hidden="true" />{site.regNo} · Govt. Recognized
            </Link>
            <span className="topbar-pill"><i aria-hidden="true" />5 Branches</span>
            <span className="topbar-pill"><i aria-hidden="true" />Dance · Music · Acting</span>
          </div>
        </div>
      </div>

      <div className="nav-main">
        <div className="container nav-container nav-inner">
        <Link to="/" className="brand" aria-label={`${site.name} home`}>
          <img src={site.logo} alt={`${site.name} logo`} className="brand-logo" />
          <span className="brand-text">
            <strong>Rock Rajesh</strong>
            <small>Academy</small>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Primary">
          {NAV.map((item) =>
            item.children ? (
              <div className="nav-item has-sub" key={item.label}>
                <button type="button" className="nav-btn">
                  {item.label} <Icon name="chevron" size={14} />
                </button>
                <div className="sub">
                  {item.children.map((c) => (
                    <NavLink key={c.to} to={c.to}>
                      {c.label}
                    </NavLink>
                  ))}
                </div>
              </div>
            ) : (
              <NavLink key={item.to} to={item.to} end={item.to === '/'} className="nav-item">
                {item.label}
              </NavLink>
            )
          )}
        </nav>

        <div className="nav-cta">
          <Link to={user ? '/portal' : '/login'} className="btn btn-outline btn-sm">
            <Icon name="lock" size={15} className="nav-cta-ico" /> <span>{user ? 'Portal' : 'Login'}</span>
          </Link>
          <Link to="/register" className="btn btn-gold btn-sm">
            Enroll Now
          </Link>
        </div>

        <button
          type="button"
          className="burger"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
        >
          <Icon name={open ? 'close' : 'menu'} size={26} />
        </button>
        </div>
      </div>

      {tickerUpdates.length > 0 && (
        <div className="ticker" role="region" aria-label="Latest academy updates">
          <div className="ticker-badge">⚡ UPDATES</div>
          <div className="ticker-viewport">
            <div className="ticker-track">
              {[0, 1].map((dup) => (
                <div className="ticker-group" key={dup} aria-hidden={dup === 1}>
                  {tickerUpdates.map((item, idx) => (
                    <Link
                      key={`${dup}-${idx}`}
                      to={item.to || '/register'}
                      tabIndex={dup === 1 ? -1 : undefined}
                      className="ticker-item"
                    >
                      <span>{item.text}</span>
                      <span className="ticker-sep" aria-hidden="true">✦</span>
                    </Link>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
      {open && (
        <div
          className="drawer-backdrop"
          aria-hidden="true"
          onClick={() => setOpen(false)}
        />
      )}
      <div
        className={`drawer ${open ? 'open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation"
        aria-hidden={!open}
      >
        <div className="drawer-head">
          <Link to="/" className="brand" onClick={() => setOpen(false)}>
            <img src={site.logo} alt="" className="brand-logo drawer-logo" />
            <span className="brand-text">
              <strong>Rock Rajesh</strong>
              <small>Academy</small>
            </span>
          </Link>
          <button
            type="button"
            className="drawer-close"
            onClick={() => setOpen(false)}
            aria-label="Close navigation menu"
          >
            <Icon name="close" size={22} />
          </button>
        </div>

        <nav className="drawer-nav" aria-label="Mobile menu">
          {NAV.map((item) =>
            item.children ? (
              <div className={`drawer-group ${expandedGroup === item.label ? 'open' : ''}`} key={item.label}>
                <button
                  type="button"
                  className="drawer-label-btn"
                  aria-expanded={expandedGroup === item.label}
                  onClick={() => setExpandedGroup((g) => (g === item.label ? null : item.label))}
                >
                  <span>{item.label}</span>
                  <Icon name="chevron" size={16} />
                </button>
                <div className="drawer-sub">
                  {item.children.map((c) => (
                    <NavLink key={c.to} to={c.to} tabIndex={open ? undefined : -1}>
                      {c.label}
                    </NavLink>
                  ))}
                </div>
              </div>
            ) : (
              <NavLink key={item.to} to={item.to} end={item.to === '/'} tabIndex={open ? undefined : -1}>
                {item.label}
              </NavLink>
            )
          )}
        </nav>

        <div className="drawer-cta">
          <Link to={user ? '/portal' : '/login'} className="btn btn-outline" tabIndex={open ? undefined : -1}>
            {user ? 'Open Portal' : 'Student Login'}
          </Link>
          <Link to="/register" className="btn btn-gold" tabIndex={open ? undefined : -1}>Enroll Now</Link>
        </div>
      </div>
    </>
  );
}
