import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  apiFetch,
  clearSession,
  fetchCurrentUser,
  logoutSession,
} from '../api/client.js';
import { events as siteEvents, site, tickerUpdates } from '../data/siteData.js';
import { usePageTitle } from '../hooks.js';
import Icon from '../components/Icon.jsx';

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function formatDuration(startIso, endIso) {
  if (!startIso) return '00:00 Hours';
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  const mins = Math.max(0, Math.floor((end - start) / 60_000));
  const hrs = String(Math.floor(mins / 60)).padStart(2, '0');
  const rem = String(mins % 60).padStart(2, '0');
  return `${hrs}:${rem} Hours`;
}

export default function MasterDashboard() {
  usePageTitle('Master Portal');
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [punchBusy, setPunchBusy] = useState(false);
  const [tickNow, setTickNow] = useState(Date.now());

  const [choreoModalOpen, setChoreoModalOpen] = useState(false);
  const [choreoForm, setChoreoForm] = useState({
    title: '',
    category: 'Classical / Stage',
    progressPct: '100',
    studentsCount: '0',
  });
  const [choreoBusy, setChoreoBusy] = useState(false);
  const [choreoError, setChoreoError] = useState('');

  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwState, setPwState] = useState({ loading: false, error: '', success: '' });

  const loadMasterData = useCallback(async () => {
    setError('');
    try {
      const res = await apiFetch('/api/master/dashboard');
      setData(res);
    } catch (err) {
      setError(err.message || 'Could not load Master Portal');
    }
  }, []);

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
        if (me.role !== 'master' && me.role !== 'super_admin') {
          navigate('/portal', { replace: true });
          return;
        }
        await loadMasterData();
      } catch (err) {
        if (active) setError(err.message || 'Failed to verify session');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [navigate, loadMasterData]);

  // Update live duty timer while punched in
  useEffect(() => {
    if (!data?.openPunch) return undefined;
    const t = setInterval(() => setTickNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [data?.openPunch]);

  const handleLogout = async () => {
    await logoutSession();
    clearSession();
    navigate('/login');
  };

  const handlePunchIn = async () => {
    setPunchBusy(true);
    setError('');
    try {
      await apiFetch('/api/master/attendance/punch-in', { method: 'POST', body: {} });
      await loadMasterData();
    } catch (err) {
      setError(err.message || 'Could not punch in.');
    } finally {
      setPunchBusy(false);
    }
  };

  const handlePunchOut = async () => {
    setPunchBusy(true);
    setError('');
    try {
      await apiFetch('/api/master/attendance/punch-out', { method: 'POST', body: {} });
      await loadMasterData();
    } catch (err) {
      setError(err.message || 'Could not punch out.');
    } finally {
      setPunchBusy(false);
    }
  };

  const handleAddChoreo = async (e) => {
    e.preventDefault();
    setChoreoError('');
    if (!choreoForm.title.trim()) {
      setChoreoError('Song or routine title is required.');
      return;
    }
    setChoreoBusy(true);
    try {
      await apiFetch('/api/master/choreographies', {
        method: 'POST',
        body: {
          title: choreoForm.title.trim(),
          category: choreoForm.category.trim(),
          progressPct: Number(choreoForm.progressPct),
          studentsCount: Number(choreoForm.studentsCount),
        },
      });
      setChoreoModalOpen(false);
      setChoreoForm({ title: '', category: 'Classical / Stage', progressPct: '100', studentsCount: '0' });
      await loadMasterData();
    } catch (err) {
      setChoreoError(err.message || 'Could not add song or routine.');
    } finally {
      setChoreoBusy(false);
    }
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
      setPwState({ loading: false, error: err.message || 'Could not update password.', success: '' });
    }
  };

  const upcomingEvents = useMemo(
    () => siteEvents.filter((e) => e.upcoming).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4),
    []
  );

  if (loading) {
    return (
      <div className="mst-loading-screen">
        <div className="mst-loading-box">Loading Master Portal...</div>
      </div>
    );
  }

  if (!data?.master) {
    return (
      <div className="mst-loading-screen">
        <div className="mst-loading-box">
          <p>{error || 'Please sign in as a Master to access this portal.'}</p>
          <Link to="/login" className="mst-btn-gold">Go to Login</Link>
        </div>
      </div>
    );
  }

  const { master, summary, openPunch, attendanceLogs, students, choreographies } = data;
  const navTo = (tab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };
  const hoursTarget = 72;
  const hoursBarPct = Math.min(100, Math.round((summary.monthlyHoursLogged / hoursTarget) * 100));
  const attendanceRingPct = Math.min(100, Math.round((summary.monthlyDaysPresent / 26) * 100));

  return (
    <div className="mst-shell">
      {mobileNavOpen && (
        <div
          className="mst-backdrop"
          aria-hidden="true"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* DARK NAVY LEFT SIDEBAR */}
      <aside className={`mst-sidebar ${mobileNavOpen ? 'open' : ''}`} aria-label="Master portal menu">
        <Link to="/" className="mst-brand">
          <img src={site.logo} alt="Rock Rajesh Academy" />
          <div>
            <strong>ROCK RAJESH</strong>
            <span>ACADEMY</span>
          </div>
        </Link>

        <nav className="mst-nav">
          <button
            type="button"
            className={`mst-nav-item ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => navTo('dashboard')}
          >
            <Icon name="home" size={16} />
            <span>Dashboard</span>
          </button>
          <button
            type="button"
            className={`mst-nav-item ${activeTab === 'batches' ? 'active' : ''}`}
            onClick={() => navTo('batches')}
          >
            <Icon name="calendar" size={16} />
            <span>My Schedule &amp; Batches</span>
          </button>
          <button
            type="button"
            className={`mst-nav-item ${activeTab === 'attendance' ? 'active' : ''}`}
            onClick={() => navTo('attendance')}
          >
            <Icon name="check" size={16} />
            <span>Daily Attendance (Punch In/Out)</span>
          </button>
          <button
            type="button"
            className={`mst-nav-item ${activeTab === 'ratings' ? 'active' : ''}`}
            onClick={() => navTo('ratings')}
          >
            <Icon name="star" size={16} />
            <span>Student Performance Ratings</span>
          </button>
          <button
            type="button"
            className={`mst-nav-item ${activeTab === 'choreography' ? 'active' : ''}`}
            onClick={() => navTo('choreography')}
          >
            <Icon name="music" size={16} />
            <span>Choreography &amp; Song Tracker</span>
          </button>
          <button
            type="button"
            className={`mst-nav-item ${activeTab === 'salary' ? 'active' : ''}`}
            onClick={() => navTo('salary')}
          >
            <Icon name="award" size={16} />
            <span>Salary &amp; Work Log</span>
          </button>
          <button
            type="button"
            className={`mst-nav-item ${activeTab === 'announcements' ? 'active' : ''}`}
            onClick={() => navTo('announcements')}
          >
            <Icon name="bell" size={16} />
            <span>Academy Announcements</span>
          </button>
          <button
            type="button"
            className={`mst-nav-item ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => navTo('settings')}
          >
            <Icon name="lock" size={16} />
            <span>Settings &amp; Profile</span>
          </button>
        </nav>

        <div className="mst-sidebar-foot">
          <Link to="/" className="mst-back-link">← Public Website</Link>
        </div>
      </aside>

      {/* MAIN COLUMN */}
      <div className="mst-main">
        {/* DARK NAVY TOP HEADER */}
        <header className="mst-topbar">
          <div className="mst-top-left">
            <button
              type="button"
              className="mst-burger"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Open menu"
            >
              <Icon name="menu" size={20} />
            </button>
            <span className="mst-portal-name">Master Portal</span>
          </div>

          <div className="mst-top-right">
            <div className="mst-meta-group">
              <div className="mst-meta-cell">
                <span>Master ID:</span>
                <strong>{master.academyId}</strong>
              </div>
              <div className="mst-meta-cell">
                <span>Branch:</span>
                <strong>{master.branchName || 'Central'}</strong>
              </div>
              <div className="mst-meta-cell">
                <span>Role:</span>
                <strong>{master.specialization}</strong>
              </div>
            </div>

            <button
              type="button"
              className="mst-bell-btn"
              onClick={() => navTo('announcements')}
              aria-label="Announcements"
            >
              <Icon name="bell" size={17} />
            </button>

            <div className="mst-user-chip">
              {master.photoUrl ? (
                <img src={master.photoUrl} alt={master.fullName} className="mst-avatar" />
              ) : (
                <div className="mst-avatar placeholder">
                  {(master.fullName || 'M')[0].toUpperCase()}
                </div>
              )}
              <div className="mst-user-meta">
                <strong>{master.fullName}</strong>
                <small>{master.specialization}</small>
              </div>
              <button type="button" className="mst-logout-btn" onClick={handleLogout}>
                Logout
              </button>
            </div>
          </div>
        </header>

        <main className="mst-content">
          {error && <div className="mst-err-banner">{error}</div>}
          {master.status === 'pending_approval' && (
            <div className="mst-warn-banner">
              Your Master ID <code>{master.academyId}</code> is saved in PostgreSQL and awaiting admin activation.
            </div>
          )}

          {activeTab === 'dashboard' && (
            <>
              {/* TOP 4 KPI CARDS */}
              <section className="mst-kpi-grid" aria-label="Master metrics">
                <div className="mst-card">
                  <div className="mst-card-top">
                    <span>My Class Attendance</span>
                    <Icon name="check" size={17} />
                  </div>
                  <div className="mst-att-row">
                    <div>
                      <strong className="mst-big-num">{summary.monthlyDaysPresent} Days</strong>
                      <small className="mst-muted">Logged this month</small>
                    </div>
                    <svg className="mst-donut" viewBox="0 0 42 42" aria-hidden="true">
                      <circle cx="21" cy="21" r="15.9" fill="none" stroke="#e2e8f0" strokeWidth="4.2" />
                      <circle
                        cx="21"
                        cy="21"
                        r="15.9"
                        fill="none"
                        stroke="#d4a644"
                        strokeWidth="4.2"
                        strokeDasharray={`${attendanceRingPct} ${100 - attendanceRingPct}`}
                        strokeDashoffset="25"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                  <small className="mst-foot-note">
                    {openPunch
                      ? `Checked in: ${formatTime(openPunch.punchInAt)} today`
                      : 'Not punched in yet today'}
                  </small>
                </div>

                <div className="mst-card">
                  <div className="mst-card-top">
                    <span>Students Under Supervision</span>
                    <Icon name="users" size={17} />
                  </div>
                  <strong className="mst-big-num">{summary.totalStudents} Students</strong>
                  <small className="mst-muted">{summary.activeStudents} Active at {master.branchName || 'Branch'}</small>
                  <small className="mst-foot-note">Live roster from PostgreSQL</small>
                </div>

                <div className="mst-card">
                  <div className="mst-card-top">
                    <span>Completed Songs / Routines</span>
                    <Icon name="music" size={17} />
                  </div>
                  <strong className="mst-big-num">{summary.totalChoreographies} Choreographies</strong>
                  <small className="mst-muted">{summary.completedChoreographies} Completed</small>
                  <span className="mst-pill-warn">{summary.inProgressChoreographies} In Progress</span>
                </div>

                <div className="mst-card">
                  <div className="mst-card-top">
                    <span>Monthly Hours Logged</span>
                    <Icon name="clock" size={17} />
                  </div>
                  <strong className="mst-big-num">{summary.monthlyHoursLogged} Hours</strong>
                  <small className="mst-muted">Target: {summary.monthlyHoursLogged}/{hoursTarget} Hrs</small>
                  <div className="mst-bar"><i style={{ width: `${hoursBarPct}%` }} /></div>
                  <small className="mst-foot-note">
                    {master.monthlySalary != null
                      ? `Salary base: ₹${master.monthlySalary.toLocaleString('en-IN')} / month`
                      : 'Salary base: Set by Admin in Phase 2'}
                  </small>
                </div>
              </section>

              {/* LOWER 2-COLUMN WORKSPACE */}
              <div className="mst-lower-grid">
                <div className="mst-col-left">
                  <div className="mst-card">
                    <div className="mst-card-head">
                      <h2>Branch Student Roster ({master.branchName || 'Academy'})</h2>
                      <button
                        type="button"
                        className="mst-btn-light sm"
                        onClick={() => navTo('batches')}
                      >
                        View All ({students.length})
                      </button>
                    </div>

                    {students.length === 0 ? (
                      <div className="mst-empty-box">
                        <p>No students registered in {master.branchName || 'your branch'} yet.</p>
                      </div>
                    ) : (
                      <div className="mst-table-wrap">
                        <table className="mst-table">
                          <thead>
                            <tr>
                              <th>Student</th>
                              <th>Academy ID</th>
                              <th>Mobile</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {students.slice(0, 5).map((s) => (
                              <tr key={s.id}>
                                <td>
                                  <div className="mst-stu-cell">
                                    {s.photoUrl ? (
                                      <img src={s.photoUrl} alt={s.fullName} />
                                    ) : (
                                      <span>{(s.fullName || 'S')[0].toUpperCase()}</span>
                                    )}
                                    <div>
                                      <strong>{s.fullName}</strong>
                                      {s.guardianName && <small>Guardian: {s.guardianName}</small>}
                                    </div>
                                  </div>
                                </td>
                                <td><code>{s.academyId}</code></td>
                                <td>{s.mobileNumber}</td>
                                <td>
                                  <span className={`mst-st st-${s.status}`}>
                                    {s.status === 'pending_approval' ? 'Pending' : s.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* RECENT CHOREOGRAPHY & SONGS ADDED */}
                  <div className="mst-card">
                    <div className="mst-card-head">
                      <h2>Recent Choreography &amp; Songs Added</h2>
                      <button
                        type="button"
                        className="mst-btn-gold sm"
                        onClick={() => setChoreoModalOpen(true)}
                      >
                        + Add Song / Routine
                      </button>
                    </div>

                    <div className="mst-choreo-grid">
                      {choreographies.slice(0, 3).map((c) => (
                        <div className="mst-choreo-card" key={c.id}>
                          <div className="mst-choreo-top">
                            <span className={`mst-choreo-icon ${c.progressPct >= 100 ? 'done' : ''}`}>
                              <Icon name="music" size={16} />
                            </span>
                            <div>
                              <strong>{c.title}</strong>
                              <small>{c.category} ({c.progressPct}%)</small>
                            </div>
                          </div>
                          <div className="mst-bar sm">
                            <i className={c.progressPct >= 100 ? 'done' : ''} style={{ width: `${c.progressPct}%` }} />
                          </div>
                          <div className="mst-choreo-meta">
                            <span>Added: {formatDate(c.createdAt)}</span>
                            <span>{c.studentsCount} Students Assigned</span>
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        className="mst-add-tile"
                        onClick={() => setChoreoModalOpen(true)}
                      >
                        <span>+</span>
                        <strong>Add New Song / Routine</strong>
                      </button>
                    </div>
                  </div>
                </div>

                {/* RIGHT COLUMN */}
                <div className="mst-col-right">
                  <div className="mst-card">
                    <h2 className="mst-right-h">Today&apos;s Attendance Punch-In / Punch-Out</h2>
                    <span className="mst-muted" style={{ display: 'block', marginBottom: 10 }}>
                      Daily Attendance Tracking
                    </span>

                    {openPunch ? (
                      <div className="mst-punch-active">
                        <div className="mst-punch-status-box on">
                          <span className="mst-live-dot" />
                          <strong>PUNCHED IN at {formatTime(openPunch.punchInAt)}</strong>
                          <em>{formatDuration(openPunch.punchInAt, tickNow)}</em>
                        </div>
                        <button
                          type="button"
                          className="mst-btn-punch-out"
                          disabled={punchBusy}
                          onClick={handlePunchOut}
                        >
                          {punchBusy ? 'Recording...' : 'Punch Out (End Duty)'}
                        </button>
                      </div>
                    ) : (
                      <div className="mst-punch-active">
                        <div className="mst-punch-status-box">
                          <strong>Not Punched In Yet</strong>
                          <span>Start your duty session below</span>
                        </div>
                        <button
                          type="button"
                          className="mst-btn-gold full"
                          disabled={punchBusy}
                          onClick={handlePunchIn}
                        >
                          {punchBusy ? 'Punching In...' : 'Punch In (Start Duty)'}
                        </button>
                      </div>
                    )}

                    <small className="mst-foot-note" style={{ marginTop: 12, display: 'block' }}>
                      Total Monthly Days: {summary.monthlyDaysPresent} Days Present
                    </small>
                  </div>

                  <div className="mst-card">
                    <h2 className="mst-right-h">Upcoming Performance Events &amp; Deadlines</h2>
                    <ul className="mst-events-list">
                      {upcomingEvents.map((ev) => (
                        <li key={ev.title}>
                          <Icon name="calendar" size={16} />
                          <div>
                            <strong>{ev.title}</strong>
                            <span>{formatDate(ev.date)}</span>
                            <small>{ev.venue} · {ev.desc}</small>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'batches' && (
            <div className="mst-card">
              <div className="mst-card-head">
                <h2>Branch Students &amp; Batch Supervision ({students.length})</h2>
              </div>
              {students.length === 0 ? (
                <div className="mst-empty-box"><p>No students registered in your branch yet.</p></div>
              ) : (
                <div className="mst-table-wrap">
                  <table className="mst-table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Academy ID</th>
                        <th>Mobile</th>
                        <th>Joined</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {students.map((s) => (
                        <tr key={s.id}>
                          <td>
                            <div className="mst-stu-cell">
                              {s.photoUrl ? (
                                <img src={s.photoUrl} alt={s.fullName} />
                              ) : (
                                <span>{(s.fullName || 'S')[0].toUpperCase()}</span>
                              )}
                              <div>
                                <strong>{s.fullName}</strong>
                                {s.guardianName && <small>Guardian: {s.guardianName}</small>}
                              </div>
                            </div>
                          </td>
                          <td><code>{s.academyId}</code></td>
                          <td>{s.mobileNumber}</td>
                          <td>{formatDate(s.createdAt)}</td>
                          <td>
                            <span className={`mst-st st-${s.status}`}>{s.status}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'attendance' && (
            <div className="mst-card">
              <div className="mst-card-head">
                <h2>Daily Duty Punch-In / Punch-Out Log</h2>
                {openPunch ? (
                  <button type="button" className="mst-btn-punch-out sm" disabled={punchBusy} onClick={handlePunchOut}>
                    Punch Out (End Duty)
                  </button>
                ) : (
                  <button type="button" className="mst-btn-gold sm" disabled={punchBusy} onClick={handlePunchIn}>
                    Punch In (Start Duty)
                  </button>
                )}
              </div>
              {attendanceLogs.length === 0 ? (
                <div className="mst-empty-box"><p>No attendance sessions recorded yet. Click Punch In above to start.</p></div>
              ) : (
                <div className="mst-table-wrap">
                  <table className="mst-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Punch In</th>
                        <th>Punch Out</th>
                        <th>Duration</th>
                      </tr>
                    </thead>
                    <tbody>
                      {attendanceLogs.map((log) => (
                        <tr key={log.id}>
                          <td>{formatDate(log.workDate || log.punchInAt)}</td>
                          <td>{formatTime(log.punchInAt)}</td>
                          <td>{log.punchOutAt ? formatTime(log.punchOutAt) : 'Active Now'}</td>
                          <td>{formatDuration(log.punchInAt, log.punchOutAt || tickNow)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'choreography' && (
            <div className="mst-card">
              <div className="mst-card-head">
                <h2>Choreography &amp; Song Tracker ({choreographies.length})</h2>
                <button type="button" className="mst-btn-gold sm" onClick={() => setChoreoModalOpen(true)}>
                  + Add New Song / Routine
                </button>
              </div>
              {choreographies.length === 0 ? (
                <div className="mst-empty-box"><p>No songs or routines logged yet.</p></div>
              ) : (
                <div className="mst-choreo-grid full">
                  {choreographies.map((c) => (
                    <div className="mst-choreo-card" key={c.id}>
                      <div className="mst-choreo-top">
                        <span className={`mst-choreo-icon ${c.progressPct >= 100 ? 'done' : ''}`}>
                          <Icon name="music" size={16} />
                        </span>
                        <div>
                          <strong>{c.title}</strong>
                          <small>{c.category} ({c.progressPct}%)</small>
                        </div>
                      </div>
                      <div className="mst-bar sm">
                        <i className={c.progressPct >= 100 ? 'done' : ''} style={{ width: `${c.progressPct}%` }} />
                      </div>
                      <div className="mst-choreo-meta">
                        <span>Added: {formatDate(c.createdAt)}</span>
                        <span>{c.studentsCount} Students Assigned</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'salary' && (
            <div className="mst-card mst-module-box">
              <h2>Salary &amp; Monthly Work Log</h2>
              <p>
                <strong>Monthly Hours Logged:</strong> {summary.monthlyHoursLogged} Hours across{' '}
                {summary.monthlyDaysPresent} active day(s).
              </p>
              <p>
                <strong>Monthly Salary Base:</strong>{' '}
                {master.monthlySalary != null
                  ? `₹${master.monthlySalary.toLocaleString('en-IN')} / month`
                  : 'Salary configuration & payslips activate in Phase 2.'}
              </p>
            </div>
          )}

          {activeTab === 'ratings' && (
            <div className="mst-card mst-module-box">
              <span className="mst-pill-warn">Phase 2 Module</span>
              <h2>Student Performance Ratings</h2>
              <p>
                Individual student grading, assessment rubrics, and progress feedback entries connect to your{' '}
                {students.length} branch student profile(s) in Phase 2.
              </p>
            </div>
          )}

          {activeTab === 'announcements' && (
            <div className="mst-card">
              <div className="mst-card-head">
                <h2>Academy Announcements &amp; Upcoming Events</h2>
              </div>
              <ul className="mst-events-list">
                {tickerUpdates.map((u, i) => (
                  <li key={i}>
                    <Icon name="bell" size={16} />
                    <div>
                      <strong>{u.text}</strong>
                    </div>
                  </li>
                ))}
                {upcomingEvents.map((ev) => (
                  <li key={ev.title}>
                    <Icon name="calendar" size={16} />
                    <div>
                      <strong>{ev.title} — {formatDate(ev.date)}</strong>
                      <small>{ev.venue} · {ev.desc}</small>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="mst-settings-grid">
              <div className="mst-card">
                <h2 className="mst-right-h">Master Account Details</h2>
                <div className="mst-detail-rows">
                  <div><span>Academy ID</span><strong>{master.academyId}</strong></div>
                  <div><span>Full Name</span><strong>{master.fullName}</strong></div>
                  <div><span>Branch</span><strong>{master.branchName || 'Central'}</strong></div>
                  <div><span>Specialization</span><strong>{master.specialization}</strong></div>
                  <div><span>Mobile</span><strong>{master.mobileNumber}</strong></div>
                  <div><span>Email</span><strong>{master.email || '—'}</strong></div>
                </div>
              </div>

              <div className="mst-card">
                <h2 className="mst-right-h">Reset Password</h2>
                <form className="mst-modal-form" onSubmit={handlePasswordSubmit} noValidate>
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
                  {pwState.error && <div className="mst-err-banner">{pwState.error}</div>}
                  {pwState.success && <div className="mst-ok-banner">{pwState.success}</div>}
                  <button type="submit" className="mst-btn-gold" disabled={pwState.loading}>
                    {pwState.loading ? 'Updating...' : 'Update Password'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ADD SONG / CHOREOGRAPHY MODAL */}
      {choreoModalOpen && (
        <div className="mst-modal-backdrop" onClick={() => setChoreoModalOpen(false)}>
          <div className="mst-modal" onClick={(e) => e.stopPropagation()}>
            <div className="mst-modal-head">
              <h3>Add New Song / Routine</h3>
              <button type="button" onClick={() => setChoreoModalOpen(false)} aria-label="Close">×</button>
            </div>
            <form className="mst-modal-form" onSubmit={handleAddChoreo} noValidate>
              <label>
                <span>Song / Routine Title *</span>
                <input
                  value={choreoForm.title}
                  onChange={(e) => setChoreoForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Telugu Folk Fusion (Stage Routine 1)"
                />
              </label>
              <label>
                <span>Style / Category</span>
                <input
                  value={choreoForm.category}
                  onChange={(e) => setChoreoForm((f) => ({ ...f, category: e.target.value }))}
                  placeholder="e.g. Western Dance, Kuchipudi, Karate Kata"
                />
              </label>
              <label>
                <span>Completion Progress (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={choreoForm.progressPct}
                  onChange={(e) => setChoreoForm((f) => ({ ...f, progressPct: e.target.value }))}
                />
              </label>
              <label>
                <span>Students Assigned</span>
                <input
                  type="number"
                  min={0}
                  value={choreoForm.studentsCount}
                  onChange={(e) => setChoreoForm((f) => ({ ...f, studentsCount: e.target.value }))}
                />
              </label>
              {choreoError && <div className="mst-err-banner">{choreoError}</div>}
              <div className="mst-modal-actions">
                <button type="button" className="mst-btn-light" onClick={() => setChoreoModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="mst-btn-gold" disabled={choreoBusy}>
                  {choreoBusy ? 'Saving...' : 'Save Routine'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
