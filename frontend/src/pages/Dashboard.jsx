import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  apiFetch,
  clearSession,
  fetchCurrentUser,
  logoutSession,
} from '../api/client.js';
import { courseCategories, events as siteEvents, site } from '../data/siteData.js';
import { usePageTitle } from '../hooks.js';
import Icon from '../components/Icon.jsx';

const STATUS_LABELS = {
  pending_approval: 'Pending Approval',
  active: 'Active',
  inactive: 'Inactive',
};

const ROLE_LABELS = {
  super_admin: 'Super Admin',
  branch_admin: 'Branch Admin',
  master: 'Master / Instructor',
  student_parent: 'Student / Parent',
};

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// Deterministic decorative matrix pattern derived from academyId for visual ID verification
function buildQrCells(code) {
  const str = String(code || 'RRA20261001');
  const cells = [];
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      const isCorner =
        (r < 2 && c < 2) ||
        (r < 2 && c > 4) ||
        (r > 4 && c < 2);
      const hash = str.charCodeAt((r * 7 + c) % str.length) + r * 3 + c * 5;
      if (isCorner || hash % 2 === 0) {
        cells.push({ x: c * 10 + 5, y: r * 10 + 5 });
      }
    }
  }
  return cells;
}

export default function Dashboard() {
  usePageTitle('Student & Parent Portal');
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwState, setPwState] = useState({ loading: false, error: '', success: '' });

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const me = await fetchCurrentUser();
        if (!active) return;
        if (!me) {
          navigate('/login', { replace: true });
          return;
        }
        if (me.role === 'master') {
          navigate('/master/dashboard', { replace: true });
          return;
        }
        setUser(me);
      } catch (err) {
        if (!active) return;
        setError(err.message || 'Could not load your account');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [navigate]);

  const handleLogout = async () => {
    await logoutSession();
    clearSession();
    navigate('/login');
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPwState({ loading: false, error: '', success: '' });
    if (!pwForm.currentPassword || !pwForm.newPassword) {
      setPwState({ loading: false, error: 'Current and new password are required.', success: '' });
      return;
    }
    if (pwForm.newPassword.length < 6) {
      setPwState({ loading: false, error: 'New password must be at least 6 characters.', success: '' });
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwState({ loading: false, error: 'New password and confirmation do not match.', success: '' });
      return;
    }

    setPwState({ loading: true, error: '', success: '' });
    try {
      const res = await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: {
          currentPassword: pwForm.currentPassword,
          newPassword: pwForm.newPassword,
        },
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwState({ loading: false, error: '', success: res.message || 'Password updated successfully.' });
    } catch (err) {
      setPwState({ loading: false, error: err.message || 'Failed to update password.', success: '' });
    }
  };

  const upcomingEvents = useMemo(
    () => siteEvents.filter((e) => e.upcoming).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4),
    []
  );

  const branchDisciplines = useMemo(
    () =>
      Object.entries(courseCategories).map(([key, cat]) => ({
        key,
        name: cat.eyebrow,
        image: cat.homeImage || cat.image,
        subLabel: cat.courses.map((c) => c.name).slice(0, 2).join(', '),
      })),
    []
  );

  const qrCells = useMemo(() => buildQrCells(user?.academyId), [user?.academyId]);

  if (loading) {
    return (
      <div className="stu-loading-screen">
        <div className="stu-loading-box">Loading Student &amp; Parent Portal...</div>
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className="stu-loading-screen">
        <div className="stu-loading-box">
          <p>{error || 'Please sign in to access your portal.'}</p>
          <Link to="/login" className="stu-btn-navy">Go to Login</Link>
        </div>
      </div>
    );
  }

  const isMaster = user.role === 'master';
  const isAdmin = ['super_admin', 'branch_admin'].includes(user.role);
  const profile = user.profile || {};
  const joinedDate = formatDate(profile.joining_date || user.createdAt);
  const guardianSub = profile.guardian_name
    ? `Parent: ${profile.guardian_name}`
    : ROLE_LABELS[user.role] || user.role;

  const navTo = (tab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  return (
    <div className="stu-shell">
      {/* FULL-WIDTH ROYAL NAVY HEADER BAR */}
      <header className="stu-topbar">
        <div className="stu-top-left">
          <button
            type="button"
            className="stu-burger"
            onClick={() => setMobileNavOpen((v) => !v)}
            aria-label="Toggle portal menu"
          >
            <Icon name="menu" size={20} />
          </button>
          <Link to="/" className="stu-brand">
            <img src={site.logo} alt="Rock Rajesh Academy" />
            <div>
              <strong>
                ROCK RAJESH ACADEMY{' '}
                <span>· {isMaster ? 'Master Portal' : 'Student & Parent Portal'}</span>
              </strong>
            </div>
          </Link>
        </div>

        <div className="stu-top-right">
          {isAdmin && (
            <Link to="/admin/dashboard" className="stu-admin-pill">
              Open Admin Dashboard →
            </Link>
          )}
          <div className="stu-header-pill">
            <Icon name="idcard" size={14} />
            <span>{isMaster ? 'Master ID' : 'Student ID'}: <strong>{user.academyId}</strong></span>
          </div>
          {user.branchName && (
            <div className="stu-header-pill">
              <Icon name="pin" size={14} />
              <span>Branch: <strong>{user.branchName}</strong></span>
            </div>
          )}
          <button
            type="button"
            className="stu-bell-btn"
            onClick={() => navTo('id-card')}
            title="View Digital ID Card"
            aria-label="View Notifications / Digital ID"
          >
            <Icon name="bell" size={17} />
          </button>
          <div className="stu-user-chip">
            {user.photoUrl ? (
              <img src={user.photoUrl} alt={user.fullName} className="stu-top-avatar" />
            ) : (
              <div className="stu-top-avatar placeholder">
                {(user.fullName || 'R')[0].toUpperCase()}
              </div>
            )}
            <div className="stu-top-meta">
              <strong>{user.fullName}</strong>
              <small>{guardianSub}</small>
            </div>
            <button type="button" className="stu-top-logout" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </div>
      </header>

      <div className="stu-body-wrap">
        {mobileNavOpen && (
          <div
            className="stu-backdrop"
            aria-hidden="true"
            onClick={() => setMobileNavOpen(false)}
          />
        )}

        {/* WHITE LEFT SIDEBAR */}
        <aside className={`stu-sidebar ${mobileNavOpen ? 'open' : ''}`} aria-label="Portal navigation">
          <nav className="stu-nav">
            <button
              type="button"
              className={`stu-nav-item ${activeTab === 'dashboard' ? 'active' : ''}`}
              onClick={() => navTo('dashboard')}
            >
              <Icon name="home" size={16} />
              <span>Dashboard</span>
            </button>
            <button
              type="button"
              className={`stu-nav-item ${activeTab === 'attendance' ? 'active' : ''}`}
              onClick={() => navTo('attendance')}
            >
              <Icon name="calendar" size={16} />
              <span>Attendance &amp; Classes</span>
            </button>
            <button
              type="button"
              className={`stu-nav-item ${activeTab === 'fees' ? 'active' : ''}`}
              onClick={() => navTo('fees')}
            >
              <Icon name="award" size={16} />
              <span>Fees &amp; Payment History</span>
            </button>
            <button
              type="button"
              className={`stu-nav-item ${activeTab === 'awards' ? 'active' : ''}`}
              onClick={() => navTo('awards')}
            >
              <Icon name="trophy" size={16} />
              <span>My Performances &amp; Awards</span>
            </button>
            <button
              type="button"
              className={`stu-nav-item ${activeTab === 'feedback' ? 'active' : ''}`}
              onClick={() => navTo('feedback')}
            >
              <Icon name="chat" size={16} />
              <span>Master Feedback &amp; Notes</span>
            </button>
            <button
              type="button"
              className={`stu-nav-item two-line ${activeTab === 'id-card' ? 'active' : ''}`}
              onClick={() => navTo('id-card')}
            >
              <Icon name="idcard" size={16} />
              <div>
                <span>Identity Card / QR Code</span>
                <small>View Digital ID Card</small>
              </div>
            </button>
            <button
              type="button"
              className={`stu-nav-item ${activeTab === 'settings' ? 'active' : ''}`}
              onClick={() => navTo('settings')}
            >
              <Icon name="lock" size={16} />
              <span>Settings &amp; Password Reset</span>
            </button>
          </nav>

          <div className="stu-sidebar-foot">
            <Link to="/" className="stu-back-link">← Public Website</Link>
          </div>
        </aside>

        {/* MAIN PORTAL WORKSPACE */}
        <main className="stu-main">
          {user.status === 'pending_approval' && (
            <div className="stu-pending-banner">
              <strong>Account Pending Admin Approval:</strong> Your Academy ID{' '}
              <code>{user.academyId}</code> is saved in PostgreSQL and awaiting review from{' '}
              {user.branchName || 'your branch'} administration.
            </div>
          )}

          {activeTab === 'dashboard' && (
            <>
              {/* TOP 4 KPI SUMMARY CARDS */}
              <section className="stu-kpi-grid" aria-label="Account summary">
                <div className="stu-card stu-profile-kpi">
                  <div className="stu-card-title">
                    <Icon name="user" size={16} />
                    <span>{isMaster ? 'Master Profile Overview' : 'Student Profile Overview'}</span>
                  </div>
                  <div className="stu-profile-row">
                    {user.photoUrl ? (
                      <img src={user.photoUrl} alt={user.fullName} className="stu-profile-avatar" />
                    ) : (
                      <div className="stu-profile-avatar placeholder">
                        {(user.fullName || 'R')[0].toUpperCase()}
                      </div>
                    )}
                    <div className="stu-profile-lines">
                      <strong>{user.fullName}</strong>
                      <span>Joined: {joinedDate}</span>
                      <span>
                        Status:{' '}
                        <em className={`stu-st st-${user.status}`}>
                          {STATUS_LABELS[user.status] || user.status}
                        </em>
                      </span>
                      {profile.specialization && <span>Discipline: {profile.specialization}</span>}
                      {profile.guardian_name && <span>Guardian: {profile.guardian_name}</span>}
                    </div>
                  </div>
                </div>

                <div className="stu-card">
                  <div className="stu-card-title">
                    <Icon name="calendar" size={16} />
                    <span>Attendance Rate</span>
                  </div>
                  <div className="stu-attendance-body">
                    <svg className="stu-donut" viewBox="0 0 42 42" aria-hidden="true">
                      <circle cx="21" cy="21" r="15.9" fill="none" stroke="#e2e8f0" strokeWidth="4.2" />
                      <circle
                        cx="21"
                        cy="21"
                        r="15.9"
                        fill="none"
                        stroke="#253b73"
                        strokeWidth="4.2"
                        strokeDasharray="0 100"
                        strokeLinecap="round"
                      />
                    </svg>
                    <div>
                      <strong className="stu-big-num">Phase 2</strong>
                      <span>0 Classes Recorded</span>
                      <small>Live tracking enables in Phase 2</small>
                    </div>
                  </div>
                </div>

                <div className="stu-card">
                  <div className="stu-card-title">
                    <Icon name="award" size={16} />
                    <span>Fee Status</span>
                  </div>
                  <div className="stu-fee-kpi">
                    <div className="stu-fee-row">
                      <strong className="stu-big-num">Phase 2</strong>
                      <span className="stu-pill-soft">Not Active Yet</span>
                    </div>
                    <span>Monthly billing cycle starts in Phase 2</span>
                    <button
                      type="button"
                      className="stu-link-btn"
                      onClick={() => navTo('fees')}
                    >
                      View Fee Receipt History →
                    </button>
                  </div>
                </div>

                <div className="stu-card">
                  <div className="stu-card-title">
                    <Icon name="trophy" size={16} />
                    <span>Awards &amp; Achievements</span>
                  </div>
                  <div className="stu-awards-kpi">
                    <strong className="stu-big-num">Phase 2</strong>
                    <span>Personal award certificates &amp; stage medals sync here in Phase 2.</span>
                  </div>
                </div>
              </section>

              {/* LOWER 2-COLUMN WORKSPACE */}
              <div className="stu-lower-grid">
                <div className="stu-col-left">
                  <div className="stu-card">
                    <div className="stu-card-head">
                      <div className="stu-card-title">
                        <Icon name="book" size={16} />
                        <span>
                          {isMaster
                            ? 'Assigned Branch & Disciplines'
                            : `My Enrolled Courses & Branch Disciplines (${user.branchName || 'Academy'})`}
                        </span>
                      </div>
                    </div>

                    <div className="stu-table-wrap">
                      <table className="stu-table">
                        <thead>
                          <tr>
                            <th>Discipline</th>
                            <th>Programs</th>
                            <th>Branch</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {branchDisciplines.map((d) => (
                            <tr key={d.key}>
                              <td>
                                <div className="stu-course-cell">
                                  <img src={d.image} alt={d.name} />
                                  <div>
                                    <strong>{d.name}</strong>
                                    <small>{d.subLabel}</small>
                                  </div>
                                </div>
                              </td>
                              <td>
                                <Link to={`/courses/${d.key}`} className="stu-inline-link">
                                  Explore Syllabus
                                </Link>
                              </td>
                              <td>{user.branchName || 'All Branches'}</td>
                              <td>
                                <span className={`stu-pill-status st-${user.status}`}>
                                  {user.status === 'active' ? 'Eligible' : 'Awaiting Approval'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="stu-card">
                    <div className="stu-card-head">
                      <div className="stu-card-title">
                        <Icon name="trophy" size={16} />
                        <span>Awards, Medals &amp; Performance History</span>
                      </div>
                      <Link to="/achievements" className="stu-inline-link">
                        Academy Records →
                      </Link>
                    </div>
                    <div className="stu-empty-phase">
                      <p>
                        Personal certificates, performance photos, and competition trophies earned under
                        Academy ID <strong>{user.academyId}</strong> will appear here in Phase 2.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="stu-col-right">
                  <div className="stu-card">
                    <div className="stu-card-title">
                      <Icon name="award" size={16} />
                      <span>Fee Payment History</span>
                    </div>
                    <div className="stu-empty-phase compact">
                      <p>No fee invoices generated yet. Monthly fee cycles &amp; printable receipts activate in Phase 2.</p>
                    </div>
                    <button
                      type="button"
                      className="stu-btn-outline full"
                      onClick={() => navTo('fees')}
                    >
                      View Full Ledger / Print Receipts
                    </button>
                  </div>

                  <div className="stu-card">
                    <div className="stu-card-title">
                      <Icon name="calendar" size={16} />
                      <span>Upcoming Academy Events &amp; Announcements</span>
                    </div>
                    <ul className="stu-events-list">
                      {upcomingEvents.map((ev) => (
                        <li key={ev.title}>
                          <strong>{ev.title} — {formatDate(ev.date)}</strong>
                          <small>{ev.venue} · {ev.desc}</small>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'id-card' && (
            <div className="stu-card stu-id-view">
              <div className="stu-card-head">
                <div className="stu-card-title">
                  <Icon name="idcard" size={18} />
                  <span>Digital Academy Identity Card</span>
                </div>
                <button type="button" className="stu-btn-navy" onClick={() => window.print()}>
                  Print ID Card
                </button>
              </div>

              <div className="stu-digital-id">
                <div className="stu-id-banner">
                  <img src={site.logo} alt="Rock Rajesh Academy" />
                  <div>
                    <strong>ROCK RAJESH ACADEMY</strong>
                    <span>{ROLE_LABELS[user.role] || user.role} Identity Card</span>
                  </div>
                </div>

                <div className="stu-id-body">
                  {user.photoUrl ? (
                    <img src={user.photoUrl} alt={user.fullName} className="stu-id-photo" />
                  ) : (
                    <div className="stu-id-photo placeholder">
                      {(user.fullName || 'R')[0].toUpperCase()}
                    </div>
                  )}

                  <div className="stu-id-fields">
                    <h3>{user.fullName}</h3>
                    <div className="stu-id-code-badge">{user.academyId}</div>
                    <p><strong>Branch:</strong> {user.branchName || 'Central'}</p>
                    <p><strong>Mobile:</strong> {user.mobileNumber}</p>
                    {profile.guardian_name && (
                      <p><strong>Guardian:</strong> {profile.guardian_name}</p>
                    )}
                    {profile.specialization && (
                      <p><strong>Specialization:</strong> {profile.specialization}</p>
                    )}
                    <p>
                      <strong>Status:</strong>{' '}
                      <span className={`stu-st st-${user.status}`}>
                        {STATUS_LABELS[user.status] || user.status}
                      </span>
                    </p>
                  </div>

                  <div className="stu-qr-box" aria-label={`Verification code for ${user.academyId}`}>
                    <svg viewBox="0 0 80 80" width="96" height="96">
                      <rect width="80" height="80" rx="6" fill="#ffffff" />
                      {qrCells.map((c, idx) => (
                        <rect key={idx} x={c.x} y={c.y} width="8" height="8" rx="1.2" fill="#182a54" />
                      ))}
                    </svg>
                    <small>{user.academyId}</small>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="stu-settings-grid">
              <div className="stu-card">
                <div className="stu-card-title">
                  <Icon name="user" size={16} />
                  <span>Account &amp; Profile Details</span>
                </div>
                <div className="stu-detail-rows">
                  <div><span>Academy ID</span><strong>{user.academyId}</strong></div>
                  <div><span>Full Name</span><strong>{user.fullName}</strong></div>
                  <div><span>Role</span><strong>{ROLE_LABELS[user.role] || user.role}</strong></div>
                  <div><span>Mobile Number</span><strong>{user.mobileNumber}</strong></div>
                  <div><span>Email</span><strong>{user.email || '—'}</strong></div>
                  <div><span>Branch</span><strong>{user.branchName || 'Central'}</strong></div>
                  <div><span>Status</span><strong>{STATUS_LABELS[user.status] || user.status}</strong></div>
                  <div><span>Joined Date</span><strong>{joinedDate}</strong></div>
                </div>
              </div>

              <div className="stu-card">
                <div className="stu-card-title">
                  <Icon name="lock" size={16} />
                  <span>Reset Password</span>
                </div>
                <form className="stu-pw-form" onSubmit={handlePasswordSubmit} noValidate>
                  <label>
                    <span>Current Password</span>
                    <input
                      type="password"
                      value={pwForm.currentPassword}
                      onChange={(e) => setPwForm((f) => ({ ...f, currentPassword: e.target.value }))}
                      placeholder="Enter current password"
                    />
                  </label>
                  <label>
                    <span>New Password</span>
                    <input
                      type="password"
                      value={pwForm.newPassword}
                      onChange={(e) => setPwForm((f) => ({ ...f, newPassword: e.target.value }))}
                      placeholder="Minimum 6 characters"
                    />
                  </label>
                  <label>
                    <span>Confirm New Password</span>
                    <input
                      type="password"
                      value={pwForm.confirmPassword}
                      onChange={(e) => setPwForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                      placeholder="Re-enter new password"
                    />
                  </label>

                  {pwState.error && <div className="stu-alert-err">{pwState.error}</div>}
                  {pwState.success && <div className="stu-alert-ok">{pwState.success}</div>}

                  <button type="submit" className="stu-btn-navy" disabled={pwState.loading}>
                    {pwState.loading ? 'Updating Password...' : 'Update Password'}
                  </button>
                </form>
              </div>
            </div>
          )}

          {['attendance', 'fees', 'awards', 'feedback'].includes(activeTab) && (
            <div className="stu-card stu-module-card">
              <span className="stu-pill-soft">Phase 2 Portal Module</span>
              <h2>
                {activeTab === 'attendance'
                  ? 'Attendance & Class Schedule'
                  : activeTab === 'fees'
                    ? 'Fees & Payment History'
                    : activeTab === 'awards'
                      ? 'My Performances & Awards'
                      : 'Master Feedback & Progress Notes'}
              </h2>
              <p>
                Your account <strong>{user.academyId}</strong> at <strong>{user.branchName || 'Rock Rajesh Academy'}</strong>{' '}
                is registered and ready. Live attendance logs, fee receipts, performance certificates, and instructor
                feedback notes will populate here in Phase 2.
              </p>
              <button type="button" className="stu-btn-outline" onClick={() => navTo('dashboard')}>
                ← Back to Portal Dashboard
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
