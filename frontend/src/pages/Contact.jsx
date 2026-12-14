import { useState } from 'react';
import { Link } from 'react-router-dom';
import { branches, site, pageCovers, pageCoverPositions } from '../data/siteData.js';
import { apiFetch } from '../api/client.js';
import { usePageTitle } from '../hooks.js';
import PageHero from '../components/PageHero.jsx';
import Reveal from '../components/Reveal.jsx';
import Icon from '../components/Icon.jsx';

export default function Contact() {
  usePageTitle('Contact Us');
  const headBranch = branches.find((b) => b.id === 'bhimadolu') || branches[0];
  const [form, setForm] = useState({ name: '', phone: '', branch: '', message: '' });
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await apiFetch('/api/enquiries', { method: 'POST', body: form });
      setSent(true);
    } catch (err) {
      setError(err.message || 'Unable to send message');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <PageHero eyebrow="Get in touch" title="Contact Us" sub="Questions about admission, batches or fees? We’d love to hear from you." crumb="Contact" image={pageCovers.contact} pos={pageCoverPositions.contact} />
      <section className="section">
        <div className="container grid g2 contact-grid">
          <Reveal>
            <div className="contact-info">
              <h2 className="h2-left">Visit or Call Us</h2>
              <span className="gold-line left" />
              <ul className="info-list big">
                <li>
                  <span className="feat-icon sm"><Icon name="phone" size={20} /></span>
                  <div>
                    <strong>Phone</strong>
                    <span>
                      <a href={`tel:${site.phone.replace(/\s+/g, '')}`} className="phone-link">{site.phone}</a>
                      {site.altPhone && (
                        <>
                          {' / '}
                          <a href={`tel:${site.altPhone.replace(/\s+/g, '')}`} className="phone-link">{site.altPhone}</a>
                        </>
                      )}
                    </span>
                  </div>
                </li>
                <li><span className="feat-icon sm"><Icon name="mail" size={20} /></span><div><strong>Email</strong><span>{site.email}</span></div></li>
                <li>
                  <span className="feat-icon sm"><Icon name="pin" size={20} /></span>
                  <div>
                    <strong>Main Head Branch</strong>
                    <span>
                      <a href={site.headMapUrl} target="_blank" rel="noreferrer" className="info-link">
                        {site.address}
                      </a>
                    </span>
                  </div>
                </li>
                <li><span className="feat-icon sm"><Icon name="clock" size={20} /></span><div><strong>Class &amp; Office Hours</strong><span>Mon – Sun · 10:00 AM – 8:00 PM</span></div></li>
              </ul>
              <a className="btn btn-gold" href={`https://wa.me/${site.whatsapp}`} target="_blank" rel="noreferrer">
                <Icon name="chat" size={18} /> WhatsApp Us
              </a>
            </div>
          </Reveal>

          <Reveal delay={150}>
            {sent ? (
              <div className="success-box card">
                <span className="success-icon"><Icon name="check" size={34} /></span>
                <h2>Message Sent</h2>
                <p>Thank you, {form.name || 'friend'}! Your message has been received and our team will contact you shortly.</p>
                <button type="button" className="btn btn-outline" onClick={() => { setSent(false); setForm({ name: '', phone: '', branch: '', message: '' }); }}>Send Another</button>
              </div>
            ) : (
              <form className="form card pad" onSubmit={submit}>
                <h3 className="form-h">Send a Message</h3>
                <div className="field"><label htmlFor="cn">Your Name</label><input id="cn" required value={form.name} onChange={set('name')} /></div>
                <div className="field"><label htmlFor="cp">Phone Number</label><input id="cp" required inputMode="numeric" value={form.phone} onChange={set('phone')} /></div>
                <div className="field">
                  <label htmlFor="cb">Preferred Branch</label>
                  <select id="cb" value={form.branch} onChange={set('branch')}>
                    <option value="">Any branch</option>
                    {branches.map((b) => <option key={b.id}>{b.name}</option>)}
                  </select>
                </div>
                <div className="field"><label htmlFor="cm">Message</label><textarea id="cm" rows={4} required value={form.message} onChange={set('message')} /></div>
                {error && <div className="err-box">{error}</div>}
                <button className="btn btn-gold btn-block" type="submit" disabled={submitting}>
                  {submitting ? 'Sending...' : 'Send Message'}
                </button>
              </form>
            )}
          </Reveal>
        </div>

        <div className="container map-wrap">
          <Reveal>
            <div className="head-branch-map card">
              <div className="head-branch-info">
                <div className="branch-head-row">
                  <span className="eyebrow" style={{ marginBottom: 0 }}>Main Head Branch</span>
                  {headBranch?.badge && (
                    <span className="branch-badge head">
                      <Icon name={headBranch.badgeIcon || 'star'} size={13} /> {headBranch.badge}
                    </span>
                  )}
                </div>
                <h2 className="h2-left">{headBranch?.name || 'Bhimadolu'} Branch</h2>
                <span className="gold-line left" />
                <ul className="info-list">
                  <li>
                    <Icon name="pin" size={16} />
                    <a href={site.headMapUrl} target="_blank" rel="noreferrer" className="info-link">
                      {headBranch?.address || site.address}
                    </a>
                  </li>
                  <li>
                    <Icon name="phone" size={16} />
                    <span>
                      <a href={`tel:${site.phone.replace(/\s+/g, '')}`} className="info-link phone-link">{site.phone}</a>
                      {site.altPhone && (
                        <>
                          {' / '}
                          <a href={`tel:${site.altPhone.replace(/\s+/g, '')}`} className="info-link phone-link">{site.altPhone}</a>
                        </>
                      )}
                    </span>
                  </li>
                  <li><Icon name="clock" size={16} /> {headBranch?.timings || 'Mon – Sun · 10:00 AM – 8:00 PM'}</li>
                  {headBranch?.started && (
                    <li><Icon name="calendar" size={16} /> Started: <strong className="branch-date">{headBranch.started}</strong></li>
                  )}
                </ul>
                <div className="btn-row">
                  <a href={site.headMapUrl} target="_blank" rel="noreferrer" className="btn btn-gold btn-sm">
                    <Icon name="pin" size={15} /> Open Google Maps
                  </a>
                  <Link to="/register?branch=bhimadolu" className="btn btn-outline btn-sm">
                    Register at Head Branch
                  </Link>
                </div>
              </div>
              <div className="head-map-frame">
                <iframe
                  title="Rock Rajesh Academy — Main Head Branch Bhimadolu"
                  src="https://maps.google.com/maps?q=Rock%20Rajesh%20Academy%20Bhimadolu%20Andhra%20Pradesh&t=&z=15&ie=UTF8&iwloc=&output=embed"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                />
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
