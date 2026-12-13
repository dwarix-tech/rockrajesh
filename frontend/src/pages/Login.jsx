import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { site } from '../data/siteData.js';
import { apiFetch, getToken, setStoredUser, setToken } from '../api/client.js';
import { usePageTitle } from '../hooks.js';
import Icon from '../components/Icon.jsx';

const roles = [
  { id: 'student', label: 'Student', idLabel: 'Student ID', hint: 'e.g. RRA-2026-0001', demoUid: 'RRA-2026-0001', demoPw: 'Student@2026' },
  { id: 'parent', label: 'Parent', idLabel: 'Registered Mobile Number', hint: '10-digit number', demoUid: '9063030366', demoPw: 'Parent@2026' },
  { id: 'master', label: 'Master', idLabel: 'Master ID', hint: 'e.g. MAS-001', demoUid: 'MAS-001', demoPw: 'Master@2026' },
  { id: 'branch', label: 'Branch Admin', idLabel: 'Admin ID', hint: 'e.g. BA-BHIMADOLU', demoUid: 'BA-BHIMADOLU', demoPw: 'Branch@2026' },
  { id: 'admin', label: 'Super Admin', idLabel: 'Admin Email', hint: 'rockrajeshacademy@gmail.com', demoUid: 'rockrajeshacademy@gmail.com', demoPw: 'Admin@2026' },
];

export default function Login() {
  usePageTitle('Login');
  const navigate = useNavigate();
  const [role, setRole] = useState('student');
  const [uid, setUid] = useState('');
  const [pw, setPw] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasSession, setHasSession] = useState(false);

  const r = roles.find((x) => x.id === role);

  useEffect(() => {
    setHasSession(Boolean(getToken()));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!uid.trim() || !pw) {
      setError(`Please enter your ${r.idLabel} and password.`);
      return;
    }
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: { role, uid: uid.trim(), password: pw },
      });
      setToken(data.token);
      setStoredUser(data.user);
      navigate('/portal');
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = () => {
    setUid(r.demoUid);
    setPw(r.demoPw);
    setError('');
  };

  return (
    <section className="login-wrap">
      <div className="hero-beam b1" />
      <div className="container login-grid">
        <div className="login-side">
          <img src={site.logo} alt="" className="login-logo" />
          <h1>Welcome Back</h1>
          <p>Access admissions, branch enquiries, class schedules, progress and certificates in one secure place.</p>
          <ul className="bullets">
            <li><Icon name="check" size={18} /> Live admissions &amp; enquiry tracking</li>
            <li><Icon name="check" size={18} /> Role-based student, master &amp; branch portals</li>
            <li><Icon name="check" size={18} /> Progress, certificates &amp; awards</li>
          </ul>
          {hasSession && (
            <div className="btn-row">
              <Link to="/portal" className="btn btn-gold btn-sm">Open Active Portal →</Link>
            </div>
          )}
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
                onClick={() => { setRole(x.id); setError(''); }}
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

          {error && <div className="err-box">{error}</div>}

          <button className="btn btn-gold btn-block" type="submit" disabled={loading}>
            {loading ? 'Signing in...' : `Login as ${r.label}`}
          </button>

          <div className="demo-fill">
            <button type="button" className="btn btn-outline btn-sm" onClick={fillDemo}>
              Fill Demo {r.label} Credentials
            </button>
          </div>

          <p className="form-note">New student? <Link to="/register">Register online</Link></p>
        </form>
      </div>
    </section>
  );
}
