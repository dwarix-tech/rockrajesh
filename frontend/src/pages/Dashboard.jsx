import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  apiFetch,
  clearSession,
  fetchCurrentUser,
  logoutSession,
  setStoredUser,
} from '../api/client.js';
import { courseCategories, events as siteEvents, site } from '../data/siteData.js';
import { usePageTitle } from '../hooks.js';
import Icon from '../components/Icon.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import ProgressCardModal from '../components/ProgressCardModal.jsx';
import { computeGrade, summarizeAwards } from '../utils/awardsSummary.js';
import natarajaBg from '../../images/hero/nataraja-stage-bg.jpg';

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

function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export default function Dashboard() {
  usePageTitle('Student & Parent Portal');
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [portalData, setPortalData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [receiptModal, setReceiptModal] = useState(null);
  const [portalAttendance, setPortalAttendance] = useState(null);
  const [progressCardOpen, setProgressCardOpen] = useState(false);
  const [qrUrl, setQrUrl] = useState('');
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwState, setPwState] = useState({ loading: false, error: '', success: '' });

  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    fullName: '',
    mobileNumber: '',
    email: '',
    bloodGroup: '',
    gender: '',
    dateOfBirth: '',
    guardianName: '',
    guardianRel: '',
    altMobile: '',
    address: '',
  });
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [profileState, setProfileState] = useState({ loading: false, error: '', success: '' });

  const loadPortal = useCallback(async () => {
    try {
      const [data, attRes] = await Promise.all([
        apiFetch('/api/portal/dashboard'),
        apiFetch('/api/portal/attendance').catch(() => null),
      ]);
      setPortalData(data);
      if (attRes) setPortalAttendance(attRes);
    } catch {
      // Branch admins / super admins viewing /portal directly may not have student portal record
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
        if (me.role === 'master') {
          navigate('/master/dashboard', { replace: true });
          return;
        }
        setUser(me);
        await loadPortal();
      } catch (err) {
        if (active) setError(err.message || 'Could not load your account');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [navigate, loadPortal]);

  const handleLogout = async () => {
    await logoutSession();
    clearSession();
    navigate('/login');
  };

  const handleOpenReceipt = async (paymentId) => {
    try {
      const res = await apiFetch(`/api/portal/fees/receipts/${paymentId}`);
      setReceiptModal(res.receipt);
    } catch (err) {
      setError(err.message || 'Could not load receipt');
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
        body: { currentPassword: pwForm.currentPassword, newPassword: pwForm.newPassword },
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwState({ loading: false, error: '', success: res.message || 'Password updated successfully.' });
    } catch (err) {
      setPwState({ loading: false, error: err.message || 'Failed to update password.', success: '' });
    }
  };

  const openProfileEdit = () => {
    const stu = portalData?.student || user || {};
    const prof = user?.profile || {};
    const rawDob = stu.dateOfBirth || prof.date_of_birth || '';
    const dobStr = rawDob ? String(rawDob).slice(0, 10) : '';
    setProfileForm({
      fullName: stu.fullName || user?.fullName || '',
      mobileNumber: stu.mobileNumber || user?.mobileNumber || '',
      email: stu.email ?? user?.email ?? '',
      bloodGroup: stu.bloodGroup ?? user?.bloodGroup ?? '',
      gender: stu.gender ?? prof.gender ?? '',
      dateOfBirth: dobStr,
      guardianName: stu.guardianName ?? prof.guardian_name ?? '',
      guardianRel: stu.guardianRel ?? prof.guardian_rel ?? '',
      altMobile: stu.altMobile ?? prof.alt_mobile ?? '',
      address: stu.address ?? prof.address ?? '',
    });
    setPhotoFile(null);
    setPhotoPreview(stu.photoUrl || user?.photoUrl || '');
    setProfileState({ loading: false, error: '', success: '' });
    setEditingProfile(true);
  };

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setProfileState({ loading: true, error: '', success: '' });
    try {
      const fd = new FormData();
      fd.append('full_name', profileForm.fullName.trim());
      fd.append('mobile_number', profileForm.mobileNumber.trim());
      fd.append('email', profileForm.email.trim());
      fd.append('blood_group', profileForm.bloodGroup);
      fd.append('gender', profileForm.gender);
      fd.append('date_of_birth', profileForm.dateOfBirth);
      fd.append('guardian_name', profileForm.guardianName.trim());
      fd.append('guardian_rel', profileForm.guardianRel.trim());
      fd.append('alt_mobile', profileForm.altMobile.trim());
      fd.append('address', profileForm.address.trim());
      if (photoFile) {
        fd.append('photo', photoFile);
      }

      const res = await apiFetch('/api/portal/profile', {
        method: 'PUT',
        body: fd,
      });
      if (res.user) {
        setUser(res.user);
        setStoredUser(res.user);
      }
      await loadPortal();
      setEditingProfile(false);
      setPhotoFile(null);
      setProfileState({ loading: false, error: '', success: 'Profile updated successfully.' });
    } catch (err) {
      setProfileState({ loading: false, error: err.message || 'Failed to update profile.', success: '' });
    }
  };

  const upcomingEvents = useMemo(
    () => siteEvents.filter((e) => e.upcoming).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4),
    []
  );

  const qrAcademyId = portalData?.student?.academyId || user?.academyId || '';
  const qrFullName = portalData?.student?.fullName || user?.fullName || '';
  const qrBranchName = portalData?.student?.branchName || user?.branchName || 'RRA';

  useEffect(() => {
    if (!qrAcademyId) {
      setQrUrl('');
      return undefined;
    }
    let active = true;
    const payload = `${qrAcademyId} | ${qrFullName} | ${qrBranchName} | Rock Rajesh Academy`;
    QRCode.toDataURL(payload, {
      width: 140,
      margin: 1,
      color: { dark: '#182a54', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [qrAcademyId, qrFullName, qrBranchName]);

  if (loading) {
    return (
      <div className="stu-loading-screen"><div className="stu-loading-box">Loading Student &amp; Parent Portal...</div></div>
    );
  }

  if (!user) {
    return (
      <div className="stu-loading-screen">
        <div className="stu-loading-box">
          <p>{error || 'Please sign in to access your portal.'}</p>
          <Link to="/login" className="stu-btn-navy">Go to Login</Link>
        </div>
      </div>
    );
  }

  const isAdmin = ['super_admin', 'branch_admin'].includes(user.role);
  const student = portalData?.student || user;
  const enrollments = portalData?.enrollments || [];
  const batches = portalData?.batches || [];
  const attendance = portalAttendance || portalData?.attendance || { attendedCount: 0, totalSessions: 0, excusedCount: 0, ratePct: 0, recentMarks: [] };
  const feeSummary = portalData?.feeSummary || { totalPaid: 0, totalPending: 0, pendingMonths: 0, plan: null };
  const invoices = portalData?.invoices || [];
  const payments = portalData?.payments || [];
  const evaluations = portalData?.evaluations || [];
  const awards = portalData?.awards || [];
  const competitionStats = (portalData?.competitionStats || []).filter((c) => c.participated || c.participations > 0 || c.won > 0);
  const awardStats = summarizeAwards(awards, portalData?.competitionStats || []);

  const profile = user.profile || {};
  const joinedDate = formatDate(student.joiningDate || profile.joining_date || user.createdAt);
  const guardianName = student.guardianName || profile.guardian_name;
  const guardianSub = guardianName ? `Parent: ${guardianName}` : ROLE_LABELS[user.role] || user.role;

  const navTo = (tab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  const ringStroke = `${Math.min(100, Math.round(attendance.ratePct || 0))} ${100 - Math.min(100, Math.round(attendance.ratePct || 0))}`;

  return (
    <div className="stu-shell">
      <header className="stu-topbar">
        <div className="stu-top-left">
          <button type="button" className="stu-burger" onClick={() => setMobileNavOpen((v) => !v)} aria-label="Toggle portal menu">
            <Icon name="menu" size={20} />
          </button>
          <Link to="/" className="stu-brand">
            <img src={site.logo} alt="Rock Rajesh Academy" />
            <div><strong>ROCK RAJESH ACADEMY <span>· Student &amp; Parent Portal</span></strong></div>
          </Link>
        </div>

        <div className="stu-top-right">
          {isAdmin && <Link to="/admin/dashboard" className="stu-admin-pill">Open Admin Dashboard →</Link>}
          {!isAdmin && (
            <button type="button" className="stu-btn-gold-sm stu-top-pc-btn" onClick={() => setProgressCardOpen(true)}>
              <Icon name="award" size={14} />
              <span>Generate Progress Card</span>
            </button>
          )}
          <div className="stu-header-pill">
            <Icon name="idcard" size={14} />
            <span>Student ID: <strong>{user.academyId}</strong></span>
          </div>
          {user.branchName && (
            <div className="stu-header-pill">
              <Icon name="pin" size={14} />
              <span>Branch: <strong>{user.branchName}</strong></span>
            </div>
          )}
          <button type="button" className="stu-bell-btn" onClick={() => navTo('id-card')} aria-label="Digital ID Card">
            <Icon name="bell" size={17} />
          </button>
          <div className="stu-user-chip">
            {user.photoUrl ? (
              <img src={user.photoUrl} alt={user.fullName} className="stu-top-avatar" />
            ) : (
              <div className="stu-top-avatar placeholder">{(user.fullName || 'R')[0].toUpperCase()}</div>
            )}
            <div className="stu-top-meta">
              <strong>{user.fullName}</strong>
              <small>{guardianSub}</small>
            </div>
            <button type="button" className="stu-top-logout" onClick={handleLogout}>Logout</button>
          </div>
        </div>
        <div className="mob-identity-strip stu" aria-label="Active account summary">
          <span className="mob-id-pill role">{ROLE_LABELS[user.role] || user.role}</span>
          <span className="mob-id-pill branch">{user.branchName || 'Main Branch'}</span>
          <span className="mob-id-pill code">{user.academyId}</span>
          {!isAdmin && (
            <button type="button" className="mob-id-action" onClick={() => setProgressCardOpen(true)}>
              Progress Card
            </button>
          )}
        </div>
      </header>

      <div className="stu-body-wrap">
        {mobileNavOpen && <div className="stu-backdrop" aria-hidden="true" onClick={() => setMobileNavOpen(false)} />}

        <aside className={`stu-sidebar ${mobileNavOpen ? 'open' : ''}`} aria-label="Portal navigation">
          <div className="mob-drawer-head stu">
            <div>
              <strong>{user.fullName}</strong>
              <small>{user.academyId} · {user.branchName || 'Main Branch'}</small>
            </div>
            <button type="button" className="mob-drawer-close stu" onClick={() => setMobileNavOpen(false)} aria-label="Close portal menu">
              <Icon name="close" size={20} />
            </button>
          </div>
          <nav className="stu-nav">
            <button type="button" className={`stu-nav-item ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => navTo('dashboard')}>
              <Icon name="home" size={16} /><span>Dashboard</span>
            </button>
            <button type="button" className={`stu-nav-item ${activeTab === 'attendance' ? 'active' : ''}`} onClick={() => navTo('attendance')}>
              <Icon name="calendar" size={16} /><span>Attendance &amp; Classes</span>
            </button>
            <button type="button" className={`stu-nav-item ${activeTab === 'fees' ? 'active' : ''}`} onClick={() => navTo('fees')}>
              <Icon name="award" size={16} /><span>Fees &amp; Payment History</span>
            </button>
            <button type="button" className={`stu-nav-item ${activeTab === 'awards' ? 'active' : ''}`} onClick={() => navTo('awards')}>
              <Icon name="trophy" size={16} /><span>My Performances &amp; Awards</span>
            </button>
            <button type="button" className={`stu-nav-item ${activeTab === 'feedback' ? 'active' : ''}`} onClick={() => navTo('feedback')}>
              <Icon name="chat" size={16} /><span>Master Feedback &amp; Notes</span>
            </button>
            <button type="button" className={`stu-nav-item two-line ${activeTab === 'id-card' ? 'active' : ''}`} onClick={() => navTo('id-card')}>
              <Icon name="idcard" size={16} />
              <div><span>Identity Card / QR Code</span><small>View Digital ID Card</small></div>
            </button>
            <button type="button" className={`stu-nav-item ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => navTo('settings')}>
              <Icon name="lock" size={16} /><span>Settings &amp; Password Reset</span>
            </button>
          </nav>
          <div className="stu-sidebar-foot"><Link to="/" className="stu-back-link">← Public Website</Link></div>
        </aside>

        <main className="stu-main">
          {error && <div className="stu-alert-err" style={{ marginBottom: 14 }}>{error}</div>}
          {user.status === 'pending_approval' && (
            <div className="stu-pending-banner">
              <strong>Account Pending Admin Approval:</strong> Your Academy ID <code>{user.academyId}</code> is saved in PostgreSQL and awaiting approval from {user.branchName || 'your branch'} admin.
            </div>
          )}

          {activeTab === 'dashboard' && (
            <>
              <section className="stu-kpi-grid" aria-label="Account summary">
                <div className="stu-card stu-profile-kpi">
                  <div className="stu-card-title"><Icon name="user" size={16} /><span>Student Profile Overview</span></div>
                  <div className="stu-profile-row">
                    {user.photoUrl ? (
                      <img src={user.photoUrl} alt={user.fullName} className="stu-profile-avatar" />
                    ) : (
                      <div className="stu-profile-avatar placeholder">{(user.fullName || 'R')[0].toUpperCase()}</div>
                    )}
                    <div className="stu-profile-lines">
                      <strong>{user.fullName}</strong>
                      <span>Joined: {joinedDate}</span>
                      <span>
                        Status: <em className={`stu-st st-${user.status}`}>{STATUS_LABELS[user.status] || user.status}</em>
                      </span>
                      <span>
                        Courses: {enrollments.length ? enrollments.map((e) => e.courseName).join(' & ') : 'Pending Allotment'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="stu-card">
                  <div className="stu-card-title"><Icon name="calendar" size={16} /><span>Attendance Rate</span></div>
                  <div className="stu-attendance-body">
                    <svg className="stu-donut" viewBox="0 0 42 42" aria-hidden="true">
                      <circle cx="21" cy="21" r="15.9" fill="none" stroke="#e2e8f0" strokeWidth="4.2" />
                      <circle
                        cx="21" cy="21" r="15.9" fill="none" stroke="#253b73" strokeWidth="4.2"
                        strokeDasharray={ringStroke} strokeDashoffset="25" strokeLinecap="round"
                      />
                    </svg>
                    <div>
                      <strong className="stu-big-num">{attendance.ratePct}%</strong>
                      <span>{attendance.attendedCount} / {attendance.totalSessions} Classes Attended</span>
                      <small>{attendance.excusedCount} Excused Absences</small>
                    </div>
                  </div>
                </div>

                <div className="stu-card">
                  <div className="stu-card-title"><Icon name="award" size={16} /><span>Fee Status</span></div>
                  <div className="stu-fee-kpi">
                    <div className="stu-fee-row">
                      <strong className="stu-big-num">
                        {feeSummary.totalPending > 0
                          ? `₹${feeSummary.totalPending.toLocaleString('en-IN')} Due`
                          : `₹${feeSummary.totalPaid.toLocaleString('en-IN')} Paid`}
                      </strong>
                      <span className={`stu-pill-soft ${feeSummary.totalPending > 0 ? 'red' : 'green'}`}>
                        {feeSummary.totalPending > 0 ? `${feeSummary.pendingMonths} Month(s) Pending` : 'Cycles Cleared'}
                      </span>
                    </div>
                    <span>
                      {feeSummary.plan
                        ? `Original Fee: ₹${feeSummary.plan.monthlyAmount.toLocaleString('en-IN')} · Fee After Concession: ₹${feeSummary.plan.netMonthly.toLocaleString('en-IN')} (Cycle Day: ${feeSummary.plan.cycleDay})`
                        : 'Fee plan configured upon approval'}
                    </span>
                    <button type="button" className="stu-link-btn" onClick={() => navTo('fees')}>
                      View Fee Receipt History →
                    </button>
                  </div>
                </div>

                <div className="stu-card">
                  <div className="stu-card-title"><Icon name="trophy" size={16} /><span>Awards &amp; Gifts Received</span></div>
                  <div className="stu-awards-kpi">
                    <strong className="stu-big-num">{awardStats.wonCount} Won · {awardStats.attendedCount} Attended</strong>
                    <div className="rra-award-mini-pills">
                      <span>🏆 Attended: <strong>{awardStats.attendedCount}</strong></span>
                      <span>🥇 Won: <strong>{awardStats.wonCount}</strong></span>
                      <span>🎁 Gifts: <strong>{awardStats.giftsCount}</strong></span>
                      <span>📜 Certs: <strong>{awardStats.certificatesCount}</strong></span>
                    </div>
                  </div>
                </div>
              </section>

              <div className="stu-lower-grid">
                <div className="stu-col-left">
                  <div className="stu-card">
                    <div className="stu-card-head">
                      <div className="stu-card-title"><Icon name="book" size={16} /><span>My Enrolled Courses &amp; Progress</span></div>
                    </div>

                    {enrollments.length === 0 ? (
                      <div className="stu-empty-phase">
                        <p>No active course allotments yet. Available at {user.branchName}: {Object.values(courseCategories).map((c) => c.eyebrow).join(', ')}.</p>
                      </div>
                    ) : (
                      <div className="stu-table-wrap">
                        <table className="stu-table rra-mob-cards">
                          <thead><tr><th>Course</th><th>Batch / Schedule</th><th>Enrolled Since</th><th>Status</th></tr></thead>
                          <tbody>
                            {enrollments.map((en) => {
                              const matchingBatch = batches.find((b) => b.courseName.toLowerCase() === en.courseName.toLowerCase());
                              return (
                                <tr key={en.id}>
                                  <td data-label="Course"><strong>{en.courseName}</strong></td>
                                  <td data-label="Batch / Schedule">
                                    {matchingBatch
                                      ? `${matchingBatch.name} (${matchingBatch.scheduleDays} · ${matchingBatch.startTime})`
                                      : 'Batch allotment in progress'}
                                  </td>
                                  <td data-label="Enrolled">{formatDate(en.enrolledAt)}</td>
                                  <td data-label="Status"><span className={`stu-pill-status st-${en.status}`}>{en.status}</span></td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div className="stu-card">
                    <div className="stu-card-head">
                      <div className="stu-card-title"><Icon name="trophy" size={16} /><span>Awards &amp; Gifts Received</span></div>
                      <Link to="/achievements" className="stu-inline-link">Academy Records →</Link>
                    </div>
                    <div className="rra-award-stats-strip">
                      <div className="rra-award-stat attended"><span>Attended</span><strong>{awardStats.attendedCount}</strong></div>
                      <div className="rra-award-stat won"><span>Won</span><strong>{awardStats.wonCount}</strong></div>
                      <div className="rra-award-stat gifts"><span>Gifts / Shawls</span><strong>{awardStats.giftsCount}</strong></div>
                      <div className="rra-award-stat certs"><span>Certificates</span><strong>{awardStats.certificatesCount}</strong></div>
                    </div>
                    {awards.length === 0 ? (
                      <div className="stu-empty-phase"><p>No individual awards recorded for {user.academyId} yet.</p></div>
                    ) : (
                      <div className="stu-award-cards">
                        {awards.slice(0, 3).map((a) => (
                          <div className="stu-award-tile" key={a.id}>
                            <span className="stu-pill-soft">{a.category.replace('_', ' ')}</span>
                            <strong>{a.title}</strong>
                            <small>{a.eventName || 'Academy Event'} {a.awardDate ? `· ${formatDate(a.awardDate)}` : ''}</small>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="stu-col-right">
                  <div className="stu-card">
                    <div className="stu-card-title"><Icon name="award" size={16} /><span>Fee Payment History</span></div>
                    {invoices.length === 0 ? (
                      <div className="stu-empty-phase compact"><p>No monthly invoices generated yet.</p></div>
                    ) : (
                      <ul className="stu-fee-mini-list">
                        {invoices.slice(0, 4).map((inv) => (
                          <li key={inv.id}>
                            <div>
                              <strong>{inv.periodLabel}: ₹{inv.amountDue.toLocaleString('en-IN')}</strong>
                              <small>{inv.bucket}</small>
                            </div>
                            <span className={`stu-fee-badge fee-${inv.status}`}>
                              {inv.status === 'advance' ? 'Advance' : inv.status === 'paid' ? 'Paid' : 'Pending'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <button type="button" className="stu-btn-outline full" onClick={() => navTo('fees')}>
                      View Full Ledger / Print Receipts
                    </button>
                  </div>

                  <div className="stu-card">
                    <div className="stu-card-title"><Icon name="calendar" size={16} /><span>Upcoming Academy Events &amp; Announcements</span></div>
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

          {activeTab === 'attendance' && (
            <div className="stu-card">
              <div className="stu-card-head">
                <div className="stu-card-title"><Icon name="calendar" size={16} /><span>Attendance History ({attendance.ratePct}%)</span></div>
                <span>{attendance.attendedCount} Attended / {attendance.totalSessions} Sessions</span>
              </div>
              {(attendance.byCourse || []).length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                  {attendance.byCourse.map((c) => (
                    <div
                      key={`${c.status}-${c.courseName}`}
                      style={{
                        padding: '8px 12px',
                        borderRadius: 10,
                        background: c.status === 'dropped' ? '#f8fafc' : '#f0fdf4',
                        border: `1px solid ${c.status === 'dropped' ? '#e2e8f0' : '#bbf7d0'}`,
                        fontSize: '0.84rem',
                      }}
                    >
                      <strong>{c.courseName}</strong>
                      <small style={{ marginLeft: 6, color: c.status === 'dropped' ? '#64748b' : '#15803d', fontWeight: 600 }}>
                        {c.status === 'dropped' ? 'Previous Course' : 'Active'}
                      </small>
                      <div style={{ marginTop: 2, color: '#334155' }}>
                        {c.ratePct}% ({c.presentCount}/{c.totalSessions} classes)
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {attendance.recentMarks.length === 0 ? (
                <div className="stu-empty-phase"><p>No class attendance marks recorded yet.</p></div>
              ) : (
                <div className="stu-table-wrap">
                  <table className="stu-table rra-mob-cards">
                    <thead><tr><th>Date</th><th>Marked Time</th><th>Batch</th><th>Course</th><th>Marked By</th><th>Status</th></tr></thead>
                    <tbody>
                      {attendance.recentMarks.map((m) => (
                        <tr key={m.id}>
                          <td data-label="Date">{formatDate(m.attendanceDate)}</td>
                          <td data-label="Marked Time">{formatTime(m.markedAt)}</td>
                          <td data-label="Batch">{m.batchName}</td>
                          <td data-label="Course">{m.courseName}</td>
                          <td data-label="Marked By">{m.markedByName || 'Master'}</td>
                          <td data-label="Status"><span className={`stu-pill-status att-${m.status}`}>{m.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'fees' && (
            <div className="stu-card">
              <div className="stu-card-head">
                <div className="stu-card-title"><Icon name="award" size={16} /><span>Color-Coded Fee Ledger &amp; Receipts</span></div>
              </div>
              {feeSummary.plan && (
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '10px 20px',
                    padding: '10px 14px',
                    marginBottom: 14,
                    borderRadius: 10,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    fontSize: '0.86rem',
                    color: '#334155',
                  }}
                >
                  <div>
                    <span>Original Monthly Fee: </span>
                    <strong>₹{feeSummary.plan.monthlyAmount.toLocaleString('en-IN')}</strong>
                  </div>
                  {feeSummary.plan.siblingConcession > 0 && (
                    <div>
                      <span>Concession: </span>
                      <strong style={{ color: '#15803d' }}>
                        -₹{feeSummary.plan.siblingConcession.toLocaleString('en-IN')}
                      </strong>
                    </div>
                  )}
                  <div>
                    <span>Fee After Concession: </span>
                    <strong style={{ color: '#0f172a' }}>
                      ₹{feeSummary.plan.netMonthly.toLocaleString('en-IN')}
                    </strong>
                  </div>
                  <div>
                    <span>Billing Cycle: </span>
                    <strong>Day {feeSummary.plan.cycleDay}</strong>
                  </div>
                </div>
              )}
              <div className="stu-table-wrap" style={{ marginBottom: 20 }}>
                <table className="stu-table rra-mob-cards">
                  <thead><tr><th>Period / Label</th><th>Cycle Date</th><th>Bucket</th><th>Amount</th><th>Status</th></tr></thead>
                  <tbody>
                    {invoices.length === 0 ? (
                      <tr><td colSpan={5} style={{ textAlign: 'center', color: '#64748b' }}>No invoices yet.</td></tr>
                    ) : (
                      invoices.map((inv) => {
                        const bal = Math.max(0, Number(inv.amountDue || 0) - Number(inv.amountPaid || 0));
                        return (
                        <tr key={inv.id}>
                          <td data-label="Period"><strong>{inv.periodLabel}</strong></td>
                          <td data-label="Cycle Date">{formatDate(inv.billingCycleDate)}</td>
                          <td data-label="Type">{inv.bucket}</td>
                          <td data-label="Amount">
                            <strong>₹{inv.amountDue.toLocaleString('en-IN')}</strong>
                            {inv.status === 'partial' && (
                              <small style={{ display: 'block', color: '#b45309', fontWeight: 600 }}>
                                Paid ₹{inv.amountPaid.toLocaleString('en-IN')} · Bal ₹{bal.toLocaleString('en-IN')}
                              </small>
                            )}
                          </td>
                          <td data-label="Status">
                            <span className={`stu-fee-badge fee-${inv.status}`}>
                              {inv.status === 'partial' ? `Partial (₹${bal.toLocaleString('en-IN')} Due)` : inv.status}
                            </span>
                          </td>
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <h3 style={{ fontSize: '0.95rem', marginBottom: 10 }}>Payment Receipts ({payments.length})</h3>
              <div className="stu-table-wrap">
                <table className="stu-table rra-mob-cards">
                  <thead><tr><th>Receipt No.</th><th>For</th><th>Method</th><th>Amount</th><th>Paid On</th><th>Receipt</th></tr></thead>
                  <tbody>
                    {payments.length === 0 ? (
                      <tr><td colSpan={6} style={{ textAlign: 'center', color: '#64748b' }}>No receipts recorded yet.</td></tr>
                    ) : (
                      payments.map((p) => (
                        <tr key={p.id}>
                          <td data-label="Receipt No."><code>{p.receiptNumber}</code></td>
                          <td data-label="For">{p.periodLabel}</td>
                          <td data-label="Method">{p.paymentMethod}</td>
                          <td data-label="Amount">₹{p.amountPaid.toLocaleString('en-IN')}</td>
                          <td data-label="Paid On">{formatDate(p.paidAt)}</td>
                          <td data-label="Action" className="rra-mob-action-cell">
                            <button type="button" className="stu-btn-navy sm" onClick={() => handleOpenReceipt(p.id)}>
                              Print Receipt
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'awards' && (
            <div className="stu-card">
              <div className="stu-card-head">
                <div className="stu-card-title"><Icon name="trophy" size={16} /><span>Awards &amp; Gifts Received ({awards.length})</span></div>
                {!isAdmin && (
                  <button type="button" className="stu-btn-gold-sm" onClick={() => setProgressCardOpen(true)}>
                    <Icon name="award" size={14} />
                    <span>Generate Progress Card</span>
                  </button>
                )}
              </div>
              <div className="rra-award-stats-strip" style={{ marginBottom: 14 }}>
                <div className="rra-award-stat attended"><span>Competitions Attended</span><strong>{awardStats.attendedCount}</strong></div>
                <div className="rra-award-stat won"><span>Prizes &amp; Medals Won</span><strong>{awardStats.wonCount}</strong></div>
                <div className="rra-award-stat gifts"><span>Gifts &amp; Shawls</span><strong>{awardStats.giftsCount}</strong></div>
                <div className="rra-award-stat certs"><span>Certificates</span><strong>{awardStats.certificatesCount}</strong></div>
              </div>
              {competitionStats.length > 0 && (
                <div
                  style={{
                    marginBottom: 14,
                    padding: '10px 14px',
                    borderRadius: 10,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    fontSize: '0.85rem',
                  }}
                >
                  <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: 6 }}>
                    Competition Participation Record — Total Participations: {awardStats.levelParticipations} / Total Won: {awardStats.levelWon}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', color: '#334155' }}>
                    {competitionStats.map((c) => (
                      <span key={c.level}>
                        <strong>{c.level}:</strong> {c.won} Won / {c.participations} Participated
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {awards.length === 0 && competitionStats.length === 0 ? (
                <div className="stu-empty-phase"><p>No awards or certificates logged yet for {user.academyId}.</p></div>
              ) : (
                <div className="stu-award-cards">
                  {awards.map((a) => (
                    <div className="stu-award-tile" key={a.id}>
                      <span className="stu-pill-soft">{a.category.replace('_', ' ')}</span>
                      <strong>{a.title}</strong>
                      <small>{a.eventName || 'Academy Event'} {a.awardDate ? `· ${formatDate(a.awardDate)}` : ''}</small>
                      {a.notes && <small>{a.notes}</small>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'feedback' && (
            <div className="stu-card">
              <div className="stu-card-head">
                <div className="stu-card-title"><Icon name="chat" size={16} /><span>Master Progress Card Evaluations</span></div>
              </div>
              {evaluations.length === 0 ? (
                <div className="stu-empty-phase"><p>Your instructor has not recorded a Progress Card rating yet.</p></div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {evaluations.map((ev) => {
                    const avg =
                      (Number(ev.stagePresence || 0) +
                        Number(ev.discipline || 0) +
                        Number(ev.expressions || 0) +
                        Number(ev.confidence || 0) +
                        Number(ev.uniformCompliance || 0)) *
                      2;
                    const overallScore = Math.max(0, Math.min(100, Math.round(avg - Number(ev.deductions || 0))));
                    const grade = computeGrade(overallScore);
                    return (
                    <div className="stu-eval-card" key={ev.id}>
                      <div className="stu-card-head" style={{ marginBottom: 8 }}>
                        <strong>
                          Evaluated by {ev.evaluatorName || 'Academy Master'} · {overallScore}% (Grade: {grade})
                        </strong>
                        <small>{formatDate(ev.evaluatedAt)}</small>
                      </div>
                      <div className="stu-eval-scores">
                        <span>Stage Presence: <strong>{ev.stagePresence}/10</strong></span>
                        <span>Discipline: <strong>{ev.discipline}/10</strong></span>
                        <span>Expressions: <strong>{ev.expressions}/10</strong></span>
                        <span>Confidence: <strong>{ev.confidence}/10</strong></span>
                        <span>Uniform Accuracy: <strong>{ev.uniformCompliance}/10</strong></span>
                        <span>Deductions: <strong>{ev.deductions}</strong></span>
                      </div>
                      {ev.notes && <p style={{ margin: '8px 0 0', fontSize: '0.83rem', color: '#334155' }}>{ev.notes}</p>}
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'id-card' && (
            <div className="stu-card stu-id-view">
              <div className="stu-card-head">
                <div className="stu-card-title"><Icon name="idcard" size={18} /><span>Digital Academy Identity Card</span></div>
                <button type="button" className="stu-btn-navy" onClick={() => window.print()}>Print ID Card</button>
              </div>
              <div className="stu-digital-id">
                <div className="stu-id-banner">
                  <img src={site.logo} alt="Rock Rajesh Academy" />
                  <div>
                    <strong>ROCK RAJESH ACADEMY</strong>
                    <span>{ROLE_LABELS[user.role] || user.role} Identity Card · {site.regNo} · Govt. Recognized</span>
                  </div>
                </div>
                <div className="stu-id-body">
                  <img src={natarajaBg} alt="" aria-hidden="true" className="stu-id-bg-watermark" />
                  {user.photoUrl ? (
                    <img src={user.photoUrl} alt={user.fullName} className="stu-id-photo" />
                  ) : (
                    <div className="stu-id-photo placeholder">{(user.fullName || 'R')[0].toUpperCase()}</div>
                  )}
                  <div className="stu-id-fields">
                    <h3>{user.fullName}</h3>
                    <div className="stu-id-code-badge">{user.academyId}</div>
                    <p><strong>Branch:</strong> {user.branchName || 'Central'}</p>
                    <p><strong>Courses:</strong> {enrollments.length ? enrollments.map((e) => e.courseName).join(', ') : 'Assigned at Branch'}</p>
                    <p><strong>Mobile:</strong> {user.mobileNumber}</p>
                    <p><strong>Blood Group:</strong> {student.bloodGroup || user.bloodGroup || '—'}</p>
                    {guardianName && <p><strong>Guardian:</strong> {guardianName}</p>}
                    <p><strong>Status:</strong> <span className={`stu-st st-${user.status}`}>{STATUS_LABELS[user.status] || user.status}</span></p>
                  </div>
                  <div className="stu-qr-box" aria-label={`QR Code for ${qrAcademyId}`}>
                    {qrUrl ? (
                      <img src={qrUrl} alt={`QR Code ${qrAcademyId}`} className="stu-qr-img" />
                    ) : (
                      <div className="stu-qr-img" style={{ display: 'grid', placeItems: 'center', fontSize: '0.72rem', color: '#475569' }}>
                        Generating QR...
                      </div>
                    )}
                    <small>{qrAcademyId}</small>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="stu-settings-grid">
              <div className="stu-card">
                <div className="stu-card-title" style={{ justifyContent: 'space-between' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <Icon name="user" size={16} /><span>Account &amp; Profile Details</span>
                  </span>
                  {!editingProfile && (
                    <button type="button" className="stu-btn-outline" onClick={openProfileEdit}>
                      Edit Profile &amp; Photo
                    </button>
                  )}
                </div>

                {profileState.success && !editingProfile && (
                  <div className="stu-alert-ok" style={{ marginBottom: 12 }}>{profileState.success}</div>
                )}

                {editingProfile ? (
                  <form className="stu-pw-form" onSubmit={handleProfileSave} noValidate>
                    <div className="profile-photo-edit-row">
                      {photoPreview ? (
                        <img src={photoPreview} alt={profileForm.fullName || 'Student'} />
                      ) : (
                        <div className="profile-photo-edit-placeholder">
                          {(profileForm.fullName || user.fullName || 'R')[0].toUpperCase()}
                        </div>
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <label style={{ gap: 6 }}>
                          <span>Profile Photo (JPG, PNG or WebP, max 3 MB)</span>
                          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoChange} />
                        </label>
                      </div>
                    </div>

                    <div className="profile-edit-grid">
                      <label>
                        <span>Full Name</span>
                        <input
                          type="text"
                          value={profileForm.fullName}
                          onChange={(e) => setProfileForm((f) => ({ ...f, fullName: e.target.value }))}
                          required
                        />
                      </label>
                      <label>
                        <span>Mobile Number</span>
                        <input
                          type="tel"
                          value={profileForm.mobileNumber}
                          onChange={(e) => setProfileForm((f) => ({ ...f, mobileNumber: e.target.value }))}
                          required
                        />
                      </label>
                      <label>
                        <span>Email</span>
                        <input
                          type="email"
                          value={profileForm.email}
                          onChange={(e) => setProfileForm((f) => ({ ...f, email: e.target.value }))}
                        />
                      </label>
                      <label>
                        <span>Blood Group</span>
                        <select
                          value={profileForm.bloodGroup}
                          onChange={(e) => setProfileForm((f) => ({ ...f, bloodGroup: e.target.value }))}
                        >
                          <option value="">Select Blood Group</option>
                          {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                            <option key={bg} value={bg}>{bg}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span>Gender</span>
                        <select
                          value={profileForm.gender}
                          onChange={(e) => setProfileForm((f) => ({ ...f, gender: e.target.value }))}
                        >
                          <option value="">Select Gender</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </label>
                      <label>
                        <span>Date of Birth</span>
                        <input
                          type="date"
                          value={profileForm.dateOfBirth}
                          onChange={(e) => setProfileForm((f) => ({ ...f, dateOfBirth: e.target.value }))}
                        />
                      </label>
                      <label>
                        <span>Guardian Name</span>
                        <input
                          type="text"
                          value={profileForm.guardianName}
                          onChange={(e) => setProfileForm((f) => ({ ...f, guardianName: e.target.value }))}
                        />
                      </label>
                      <label>
                        <span>Guardian Relation</span>
                        <input
                          type="text"
                          value={profileForm.guardianRel}
                          onChange={(e) => setProfileForm((f) => ({ ...f, guardianRel: e.target.value }))}
                        />
                      </label>
                      <label>
                        <span>Alternate Mobile</span>
                        <input
                          type="tel"
                          value={profileForm.altMobile}
                          onChange={(e) => setProfileForm((f) => ({ ...f, altMobile: e.target.value }))}
                        />
                      </label>
                    </div>

                    <label>
                      <span>Address</span>
                      <textarea
                        rows={2}
                        value={profileForm.address}
                        onChange={(e) => setProfileForm((f) => ({ ...f, address: e.target.value }))}
                      />
                    </label>

                    {profileState.error && <div className="stu-alert-err">{profileState.error}</div>}
                    <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="stu-btn-outline"
                        onClick={() => setEditingProfile(false)}
                        disabled={profileState.loading}
                      >
                        Cancel
                      </button>
                      <button type="submit" className="stu-btn-navy" disabled={profileState.loading}>
                        {profileState.loading ? 'Saving...' : 'Save Profile'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="stu-detail-rows">
                    <div><span>Academy ID</span><strong>{user.academyId}</strong></div>
                    <div><span>Full Name</span><strong>{user.fullName}</strong></div>
                    <div><span>Mobile Number</span><strong>{user.mobileNumber}</strong></div>
                    <div><span>Blood Group</span><strong>{student.bloodGroup || user.bloodGroup || '—'}</strong></div>
                    <div><span>Email</span><strong>{user.email || '—'}</strong></div>
                    <div><span>Gender</span><strong>{student.gender || profile.gender || '—'}</strong></div>
                    <div><span>Guardian</span><strong>{guardianName ? `${guardianName}${student.guardianRel || profile.guardian_rel ? ` (${student.guardianRel || profile.guardian_rel})` : ''}` : '—'}</strong></div>
                    <div><span>Address</span><strong>{student.address || profile.address || '—'}</strong></div>
                    <div><span>Branch</span><strong>{user.branchName || 'Central'}</strong></div>
                    <div><span>Status</span><strong>{STATUS_LABELS[user.status] || user.status}</strong></div>
                    <div><span>Joined Date</span><strong>{joinedDate}</strong></div>
                    <div><span>Enrolled Courses</span><strong>{enrollments.length ? enrollments.map((e) => e.courseName).join(', ') : '—'}</strong></div>
                  </div>
                )}
              </div>

              <div className="stu-card">
                <div className="stu-card-title"><Icon name="lock" size={16} /><span>Reset Password</span></div>
                <form className="stu-pw-form" onSubmit={handlePasswordSubmit} noValidate>
                  <label><span>Current Password</span><PasswordInput value={pwForm.currentPassword} onChange={(e) => setPwForm((f) => ({ ...f, currentPassword: e.target.value }))} /></label>
                  <label><span>New Password</span><PasswordInput value={pwForm.newPassword} onChange={(e) => setPwForm((f) => ({ ...f, newPassword: e.target.value }))} /></label>
                  <label><span>Confirm New Password</span><PasswordInput value={pwForm.confirmPassword} onChange={(e) => setPwForm((f) => ({ ...f, confirmPassword: e.target.value }))} /></label>
                  {pwState.error && <div className="stu-alert-err">{pwState.error}</div>}
                  {pwState.success && <div className="stu-alert-ok">{pwState.success}</div>}
                  <button type="submit" className="stu-btn-navy" disabled={pwState.loading}>{pwState.loading ? 'Updating...' : 'Update Password'}</button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* PRINTABLE FEE RECEIPT MODAL */}
      {receiptModal && (
        <div className="stu-modal-backdrop" onClick={() => setReceiptModal(null)}>
          <div className="stu-receipt-modal" onClick={(e) => e.stopPropagation()}>
            <div className="stu-id-banner">
              <img src={site.logo} alt="Rock Rajesh Academy" />
              <div><strong>ROCK RAJESH ACADEMY</strong><span>Official Fee Payment Receipt</span></div>
            </div>
            <div className="stu-receipt-body">
              <p><strong>Receipt Number:</strong> <code>{receiptModal.receiptNumber}</code></p>
              <p><strong>Student Name:</strong> {receiptModal.studentName} ({receiptModal.academyId})</p>
              <p><strong>Branch:</strong> {receiptModal.branchName}</p>
              <p><strong>Period / Description:</strong> {receiptModal.periodLabel} ({receiptModal.bucket})</p>
              <p><strong>Amount Paid:</strong> ₹{receiptModal.amountPaid.toLocaleString('en-IN')}</p>
              <p><strong>Payment Method:</strong> {receiptModal.paymentMethod}</p>
              <p><strong>Paid On:</strong> {formatDate(receiptModal.paidAt)}</p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 14 }}>
                <button type="button" className="stu-btn-outline" onClick={() => setReceiptModal(null)}>Close</button>
                <button type="button" className="stu-btn-navy" onClick={() => window.print()}>Print Receipt</button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ProgressCardModal
        open={progressCardOpen}
        onClose={() => setProgressCardOpen(false)}
        isSelfPortal
        viewerRole={user?.role || 'student_parent'}
      />
    </div>
  );
}
