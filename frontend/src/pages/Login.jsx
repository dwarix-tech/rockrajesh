import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { site } from '../data/siteData.js';
import { apiFetch, fetchCurrentUser, getStoredUser, setStoredUser } from '../api/client.js';
import { usePageTitle } from '../hooks.js';
import Icon from '../components/Icon.jsx';
import PasswordInput from '../components/PasswordInput.jsx';

export default function Login() {
  usePageTitle('Portal Login');
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeUser, setActiveUser] = useState(() => getStoredUser());

  useEffect(() => {
    if (!getStoredUser()) return;
    fetchCurrentUser()
      .then((user) => setActiveUser(user))
      .catch(() => {});
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!identifier.trim() || !password) {
      setError('Please enter your Mobile Number or Academy ID and password.');
      return;
    }

    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: { identifier: identifier.trim(), password },
      });
      setStoredUser(data.user);
      navigate(data.user?.role === 'master' ? '/master/dashboard' : '/portal');
    } catch (err) {
      setError(err.message || 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="login-wrap">
      <div className="hero-beam b1" />
      <div className="container login-grid">
        <div className="login-side">
          <img src={site.logo} alt="Rock Rajesh Academy logo" className="login-logo" />
          <h1>Academy Portal Login</h1>
          <p>
            Sign in with your registered <strong>10-digit Mobile Number</strong> or your unique{' '}
            <strong>Academy ID</strong> (such as <code>RRA20261001</code> or <code>RRA2026M1001</code>).
          </p>
          <ul className="bullets">
            <li><Icon name="check" size={18} /> Unified access for Students, Parents &amp; Masters</li>
            <li><Icon name="check" size={18} /> Case-insensitive Academy ID lookup</li>
            <li><Icon name="check" size={18} /> Encrypted HTTP-only session security</li>
          </ul>
          {activeUser && (
            <div className="btn-row">
              <Link to="/portal" className="btn btn-gold btn-sm">
                Continue as {activeUser.fullName} →
              </Link>
            </div>
          )}
        </div>

        <form className="card login-card" onSubmit={submit}>
          <h2>Student, Parent &amp; Master Login</h2>
          <p className="muted" style={{ fontSize: '0.88rem', marginBottom: 18 }}>
            Enter your Mobile Number or generated Academy ID.
          </p>

          <div className="field">
            <label htmlFor="identifier">Mobile Number or Academy ID</label>
            <input
              id="identifier"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="e.g. 9876543210 or RRA20261001"
              autoComplete="username"
            />
          </div>

          <div className="field">
            <label htmlFor="pw">Password</label>
            <PasswordInput
              id="pw"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
            />
          </div>

          {error && <div className="err-box">{error}</div>}

          <button className="btn btn-gold btn-block" type="submit" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>

          <p className="form-note">
            New Student, Parent, or Master? <Link to="/register">Register here</Link>
          </p>
        </form>
      </div>
    </section>
  );
}
