import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { site } from '../data/siteData.js';
import { apiFetch, fetchCurrentUser, getStoredUser, setStoredUser } from '../api/client.js';
import { usePageTitle } from '../hooks.js';
import Icon from '../components/Icon.jsx';
import PasswordInput from '../components/PasswordInput.jsx';

export default function AdminLogin() {
  usePageTitle('Admin Sign In');
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!getStoredUser()) return;
    fetchCurrentUser()
      .then((user) => {
        if (['super_admin', 'branch_admin'].includes(user?.role)) {
          navigate('/admin/dashboard');
        }
      })
      .catch(() => {});
  }, [navigate]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!identifier.trim() || !password) {
      setError('Admin email, mobile number or ID and password are required.');
      return;
    }

    setLoading(true);
    try {
      const data = await apiFetch('/api/admin/login', {
        method: 'POST',
        body: { identifier: identifier.trim(), password },
      });
      setStoredUser(data.user);
      navigate('/admin/dashboard');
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
          <span className="eyebrow">Restricted Access</span>
          <h1>Academy Administration</h1>
          <p>
            Isolated authentication portal for <strong>Super Admin</strong> and{' '}
            <strong>Branch Admin</strong> personnel only.
          </p>
          <ul className="bullets">
            <li><Icon name="lock" size={18} /> Dedicated admin-only sign-in gateway</li>
            <li><Icon name="check" size={18} /> Provision branch admin and super admin accounts</li>
            <li><Icon name="check" size={18} /> Rejects student, parent, and master accounts</li>
          </ul>
        </div>

        <form className="card login-card" onSubmit={submit}>
          <span className="tag alt">Admin Portal</span>
          <h2>Admin Sign In</h2>
          <p className="muted" style={{ fontSize: '0.86rem', marginBottom: 18 }}>
            Use your administrator email, mobile number, or admin ID.
          </p>

          <div className="field">
            <label htmlFor="admin-id">Admin Email / Mobile / ID</label>
            <input
              id="admin-id"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Enter admin email, mobile, or ID"
              autoComplete="username"
            />
          </div>

          <div className="field">
            <label htmlFor="admin-pw">Password</label>
            <PasswordInput
              id="admin-pw"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              autoComplete="current-password"
            />
          </div>

          {error && <div className="err-box">{error}</div>}

          <button className="btn btn-gold btn-block" type="submit" disabled={loading}>
            {loading ? 'Authenticating...' : 'Admin Sign In'}
          </button>
        </form>
      </div>
    </section>
  );
}
