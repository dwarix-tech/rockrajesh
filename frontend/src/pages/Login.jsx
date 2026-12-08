import { useState } from 'react';
import { Link } from 'react-router-dom';
import { site } from '../data/siteData.js';
import { usePageTitle } from '../hooks.js';
import Icon from '../components/Icon.jsx';

const roles = [
  { id: 'student', label: 'Student', idLabel: 'Student ID', hint: 'e.g. RRA-2027-0001' },
  { id: 'parent', label: 'Parent', idLabel: 'Registered Mobile Number', hint: '10-digit number' },
  { id: 'master', label: 'Master', idLabel: 'Master ID', hint: 'Provided by the academy' },
  { id: 'branch', label: 'Branch Admin', idLabel: 'Admin ID', hint: 'Provided by the academy' },
  { id: 'admin', label: 'Super Admin', idLabel: 'Admin Email', hint: 'Founder login' },
];

export default function Login() {
  usePageTitle('Login');
  const [role, setRole] = useState('student');
  const [uid, setUid] = useState('');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState(false);
  const r = roles.find((x) => x.id === role);

  const submit = (e) => {
    e.preventDefault();
    setMsg(true);
  };

  return (
    <section className="login-wrap">
      <div className="hero-beam b1" />
      <div className="container login-grid">
        <div className="login-side">
          <img src={site.logo} alt="" className="login-logo" />
          <h1>Welcome Back</h1>
          <p>Access attendance, fee receipts, class schedules, progress and certificates in one secure place.</p>
          <ul className="bullets">
            <li><Icon name="check" size={18} /> Attendance &amp; class timetable</li>
            <li><Icon name="check" size={18} /> Fee history &amp; receipts</li>
            <li><Icon name="check" size={18} /> Progress, certificates &amp; awards</li>
          </ul>
        </div>

        <form className="card login-card" onSubmit={submit}>
          <h2>Portal Login</h2>
          <div className="role-tabs" role="tablist">
            {roles.map((x) => (
              <button
                type="button"
                key={x.id}
                role="tab"
                aria-selected={role === x.id}
                className={role === x.id ? 'on' : ''}
                onClick={() => { setRole(x.id); setMsg(false); }}
              >
                {x.label}
              </button>
            ))}
          </div>

          <div className="field">
            <label htmlFor="uid">{r.idLabel}</label>
            <input id="uid" value={uid} onChange={(e) => setUid(e.target.value)} placeholder={r.hint} autoComplete="username" />
          </div>
          <div className="field">
            <label htmlFor="pw">Password</label>
            <input id="pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••••" autoComplete="current-password" />
          </div>

          <button className="btn btn-gold btn-block" type="submit">Login as {r.label}</button>

          {msg && (
            <div className="info-box">
              <Icon name="lock" size={18} />
              <span>The secure portal is coming in the next phase. This is a preview of the login screen.</span>
            </div>
          )}

          <p className="form-note">New student? <Link to="/register">Register online</Link></p>
        </form>
      </div>
    </section>
  );
}
