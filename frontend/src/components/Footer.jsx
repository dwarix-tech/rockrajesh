import { Link } from 'react-router-dom';
import { branches, site } from '../data/siteData.js';
import Icon from './Icon.jsx';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container foot-grid">
        <div>
          <div className="foot-brand">
            <img src={site.logo} alt="" className="brand-logo" />
            <div>
              <strong>Rock Rajesh Academy</strong>
              <small>{site.tagline.join('  |  ').toUpperCase()}</small>
            </div>
          </div>
          <p className="foot-about">
            A premium performing arts academy nurturing the next generation of dancers,
            musicians and actors.
          </p>
          <Link to="/about#registration" className="foot-reg-badge" title="View Government Registration Certificate">
            <Icon name="shield" size={14} />
            <span>{site.regFull}</span>
          </Link>
          <div className="socials">
            <a href={site.social.instagram} target="_blank" rel="noreferrer" aria-label="Instagram">
              <Icon name="instagram" size={16} />
            </a>
            <a href={site.social.youtube} target="_blank" rel="noreferrer" aria-label="YouTube">
              <Icon name="youtube" size={16} />
            </a>
            <a href={`https://wa.me/${site.whatsapp}`} target="_blank" rel="noreferrer" aria-label="WhatsApp">
              <Icon name="whatsapp" size={16} />
            </a>
            <a href={`mailto:${site.email}`} aria-label="Email">
              <Icon name="mail" size={16} />
            </a>
          </div>
        </div>

        <div>
          <h4>Explore</h4>
          <ul>
            <li><Link to="/about">About Academy</Link></li>
            <li><Link to="/founder">Founder</Link></li>
            <li><Link to="/faculty">Masters &amp; Faculty</Link></li>
            <li><Link to="/achievements">Achievements</Link></li>
            <li><Link to="/gallery">Gallery</Link></li>
            <li><Link to="/events">Events</Link></li>
          </ul>
        </div>

        <div>
          <h4>Courses</h4>
          <ul>
            <li><Link to="/courses/dance">Dance</Link></li>
            <li><Link to="/courses/music">Music</Link></li>
            <li><Link to="/courses/acting">Acting</Link></li>
            <li><Link to="/courses/karate">Karate</Link></li>
            <li><Link to="/register">Online Registration</Link></li>
            <li><Link to="/login">Student Login</Link></li>
          </ul>
        </div>

        <div>
          <h4>Branches</h4>
          <ul>
            {branches.map((b) => (
              <li key={b.id}><Link to="/branches">{b.name}</Link></li>
            ))}
          </ul>
        </div>

        <div>
          <h4>Contact</h4>
          <ul className="foot-contact">
            <li>
              <Icon name="phone" size={16} />
              <span className="foot-phones">
                <a href={`tel:${site.phone.replace(/\s+/g, '')}`}>{site.phone}</a>
                {site.altPhone && (
                  <a href={`tel:${site.altPhone.replace(/\s+/g, '')}`}>{site.altPhone}</a>
                )}
              </span>
            </li>
            <li>
              <Icon name="mail" size={16} />
              <a href={`mailto:${site.email}`}>{site.email}</a>
            </li>
            <li>
              <Icon name="instagram" size={16} />
              <a href={site.social.instagram} target="_blank" rel="noreferrer">@rock_rajesh_academy</a>
            </li>
            <li>
              <Icon name="youtube" size={16} />
              <a href={site.social.youtube} target="_blank" rel="noreferrer">@RockRajeshAcademy</a>
            </li>
            <li>
              <Icon name="pin" size={16} />{' '}
              <a href={site.headMapUrl} target="_blank" rel="noreferrer">{site.address}</a>
            </li>
          </ul>
        </div>
      </div>
      <div className="foot-bottom">
        <div className="container">
          <span>© {new Date().getFullYear()} Rock Rajesh Academy. All rights reserved.</span>
          <span>{site.regFull}</span>
          <span>Founder &amp; Director: {site.founder}</span>
        </div>
      </div>
    </footer>
  );
}
