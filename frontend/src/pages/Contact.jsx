import { useState } from 'react';
import { branches, site } from '../data/siteData.js';
import { usePageTitle } from '../hooks.js';
import PageHero from '../components/PageHero.jsx';
import Reveal from '../components/Reveal.jsx';
import Icon from '../components/Icon.jsx';
import Placeholder from '../components/Placeholder.jsx';

export default function Contact() {
  usePageTitle('Contact Us');
  const [form, setForm] = useState({ name: '', phone: '', branch: '', message: '' });
  const [sent, setSent] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = (e) => {
    e.preventDefault();
    setSent(true);
  };

  return (
    <>
      <PageHero eyebrow="Get in touch" title="Contact Us" sub="Questions about admission, batches or fees? We’d love to hear from you." crumb="Contact" />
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
                <li><span className="feat-icon sm"><Icon name="pin" size={20} /></span><div><strong>Head Office</strong><span>{site.address}</span></div></li>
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
                <p>Thank you, {form.name || 'friend'}! We will get back to you shortly.</p>
                <p className="muted">Demo only – the form is not yet connected to email or a database.</p>
                <button className="btn btn-outline" onClick={() => { setSent(false); setForm({ name: '', phone: '', branch: '', message: '' }); }}>Send Another</button>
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
                <button className="btn btn-gold btn-block" type="submit">Send Message</button>
              </form>
            )}
          </Reveal>
        </div>

        <div className="container map-wrap">
          <Placeholder icon="pin" label="Google Map will be embedded here" ratio="21 / 8" />
        </div>
      </section>
    </>
  );
}
