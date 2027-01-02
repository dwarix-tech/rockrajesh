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
import { events as siteEvents, site, tickerUpdates } from '../data/siteData.js';
import { COURSE_OPTIONS } from '../data/specializations.js';
import { usePageTitle } from '../hooks.js';
import Icon from '../components/Icon.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import natarajaBg from '../../images/hero/nataraja-stage-bg.jpg';

function toLocalDateString(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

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
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatDuration(startIso, endIso) {
  if (!startIso) return '00:00:00 Hours';
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  const secs = Math.max(0, Math.floor((end - start) / 1000));
  const hrs = String(Math.floor(secs / 3600)).padStart(2, '0');
  const mins = String(Math.floor((secs % 3600) / 60)).padStart(2, '0');
  const remSecs = String(secs % 60).padStart(2, '0');
  return `${hrs}:${mins}:${remSecs} Hours`;
}

export default function MasterDashboard() {
  usePageTitle('Master Portal');
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [okMsg, setOkMsg] = useState('');
  const [data, setData] = useState(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [punchBusy, setPunchBusy] = useState(false);
  const [tickNow, setTickNow] = useState(Date.now());

  // Take Attendance Modal (Module 3)
  const [attBatch, setAttBatch] = useState(null);
  const [attDate, setAttDate] = useState(() => toLocalDateString());
  const [attMarks, setAttMarks] = useState({});
  const [attLoading, setAttLoading] = useState(false);
  const [attBusy, setAttBusy] = useState(false);

  // Dedicated Universal Student Attendance Maker Tab State
  const [makerBranchId, setMakerBranchId] = useState('ALL');
  const [makerCourse, setMakerCourse] = useState('ALL');
  const [makerBranches, setMakerBranches] = useState([]);
  const [makerDate, setMakerDate] = useState(() => toLocalDateString());
  const [makerSearch, setMakerSearch] = useState('');
  const [makerRoster, setMakerRoster] = useState([]);
  const [makerMarks, setMakerMarks] = useState({});
  const [makerNotes, setMakerNotes] = useState({});
  const [makerLoading, setMakerLoading] = useState(false);
  const [makerSaving, setMakerSaving] = useState(false);
  const [makerInitBusy, setMakerInitBusy] = useState(false);
  const [lastMarkedAt, setLastMarkedAt] = useState('');
  const [masterQrUrl, setMasterQrUrl] = useState('');

  // Add Song / Choreography Modal (Module 4)
  const [choreoModalOpen, setChoreoModalOpen] = useState(false);
  const [choreoForm, setChoreoForm] = useState({
    title: '',
    category: 'Classical / Stage',
    progressPct: '100',
    studentsCount: '0',
  });
  const [choreoBusy, setChoreoBusy] = useState(false);
  const [choreoError, setChoreoError] = useState('');

  // Progress Card Evaluation Form (Module 4)
  const [evalForm, setEvalForm] = useState({
    studentUserId: '',
    courseName: '',
    stagePresence: '9',
    discipline: '9',
    expressions: '8',
    confidence: '9',
    uniformCompliance: '10',
    deductions: '0',
    notes: '',
  });
  const [evalBusy, setEvalBusy] = useState(false);

  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwState, setPwState] = useState({ loading: false, error: '', success: '' });

  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    fullName: '',
    mobileNumber: '',
    email: '',
    bloodGroup: '',
    specialization: '',
  });
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [profileState, setProfileState] = useState({ loading: false, error: '', success: '' });

  const loadMasterData = useCallback(async () => {
    setError('');
    try {
      const res = await apiFetch('/api/master/dashboard');
      setData(res);
      if (res?.students?.[0] && !evalForm.studentUserId) {
        setEvalForm((f) => ({ ...f, studentUserId: String(res.students[0].id) }));
      }
    } catch (err) {
      setError(err.message || 'Could not load Master Portal');
    }
  }, [evalForm.studentUserId]);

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

  useEffect(() => {
    const t = setInterval(() => setTickNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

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

  useEffect(() => {
    const m = data?.master;
    if (!m?.academyId) {
      setMasterQrUrl('');
      return undefined;
    }
    let active = true;
    const payload = `${m.academyId} | ${m.fullName} | ${m.branchName || 'RRA'} | ${m.specialization || 'Master'}${m.bloodGroup ? ` | Blood: ${m.bloodGroup}` : ''}`;
    QRCode.toDataURL(payload, {
      width: 140,
      margin: 1,
      color: { dark: '#152136', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setMasterQrUrl(url);
      })
      .catch(() => {
        if (active) setMasterQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [data?.master]);

  const loadMakerRoster = useCallback(async (branchId, course, dateStr) => {
    if (!dateStr) {
      setMakerRoster([]);
      return;
    }
    setMakerLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        branchId: branchId || 'ALL',
        course: course || 'ALL',
        date: dateStr,
      });
      const res = await apiFetch(`/api/master/attendance/roster?${qs.toString()}`);
      const roster = res.students || [];
      const marks = {};
      const notes = {};
      for (const s of roster) {
        marks[s.id] = s.status || 'present';
        notes[s.id] = s.notes || '';
      }
      setMakerBranches(res.branches || []);
      setMakerRoster(roster);
      setMakerMarks(marks);
      setMakerNotes(notes);
    } catch (err) {
      setError(err.message || 'Could not load Student Attendance Maker roster');
    } finally {
      setMakerLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'student-attendance' && makerDate) {
      loadMakerRoster(makerBranchId, makerCourse, makerDate);
    }
  }, [activeTab, makerBranchId, makerCourse, makerDate, loadMakerRoster]);

  const handleInitDefaultBatch = async () => {
    setMakerInitBusy(true);
    setError('');
    setOkMsg('');
    try {
      const res = await apiFetch('/api/master/batches/ensure-default', { method: 'POST', body: {} });
      await loadMasterData();
      setOkMsg(`Initialized ${res.batch?.name || 'your class roster'} cleanly.`);
    } catch (err) {
      setError(err.message || 'Could not initialize class roster');
    } finally {
      setMakerInitBusy(false);
    }
  };

  const handleBulkMakerStatus = (status) => {
    const next = { ...makerMarks };
    for (const s of makerRoster) {
      next[s.id] = status;
    }
    setMakerMarks(next);
  };

  const handleSaveMakerAttendance = async (e) => {
    e.preventDefault();
    if (makerRoster.length === 0) return;
    setMakerSaving(true);
    setError('');
    setOkMsg('');
    try {
      const visibleRoster = makerRoster.filter((s) => {
        const q = makerSearch.trim().toLowerCase();
        if (!q) return true;
        return (
          String(s.fullName || '').toLowerCase().includes(q) ||
          String(s.academyId || '').toLowerCase().includes(q)
        );
      });
      const targetRoster = visibleRoster.length > 0 ? visibleRoster : makerRoster;
      const entries = targetRoster.map((s) => ({
        studentUserId: s.id,
        status: makerMarks[s.id] || 'present',
        notes: makerNotes[s.id] || '',
        courseName: s.enrolledCourse,
      }));
      const res = await apiFetch('/api/master/attendance/mark', {
        method: 'POST',
        body: {
          attendanceDate: makerDate,
          branchId: makerBranchId,
          course: makerCourse,
          entries,
        },
      });
      const savedStamp = res.markedAt || new Date().toISOString();
      const targetIdSet = new Set(targetRoster.map((s) => s.id));
      const recMap = new Map((res.records || []).map((r) => [r.student_user_id, r]));
      setMakerRoster((prev) =>
        prev.map((s) => {
          if (!targetIdSet.has(s.id)) return s;
          const rec = recMap.get(s.id);
          return {
            ...s,
            status: makerMarks[s.id] || 'present',
            markedAt: rec?.marked_at || savedStamp,
          };
        })
      );
      setLastMarkedAt(savedStamp);
      setOkMsg(`Saved attendance for ${res.savedCount} student(s) on ${makerDate} at ${formatTime(savedStamp)}.`);
      loadMasterData();
    } catch (err) {
      setError(err.message || 'Could not save student attendance');
    } finally {
      setMakerSaving(false);
    }
  };

  const loadBatchAttendanceRoster = useCallback(async (batch, dateStr) => {
    if (!batch?.id) return;
    setAttLoading(true);
    try {
      const res = await apiFetch(
        `/api/master/batches/${batch.id}/attendance?date=${encodeURIComponent(dateStr)}`
      );
      const nextMarks = {};
      for (const s of res.roster || []) {
        nextMarks[s.id] = s.status || 'present';
      }
      setAttMarks(nextMarks);
      setAttBatch((prev) =>
        prev && prev.id === batch.id
          ? { ...prev, students: res.roster || prev.students || [] }
          : { ...batch, students: res.roster || batch.students || [] }
      );
    } catch (err) {
      setError(err.message || 'Could not load batch roster for selected date');
    } finally {
      setAttLoading(false);
    }
  }, []);

  const openBatchAttendance = (batch) => {
    const today = toLocalDateString();
    const initial = {};
    for (const s of batch.students || []) {
      initial[s.id] = s.todayStatus || 'present';
    }
    setAttDate(today);
    setAttMarks(initial);
    setAttBatch(batch);
    loadBatchAttendanceRoster(batch, today);
  };

  const groupedBatches = useMemo(() => {
    const map = new Map();
    for (const bt of data?.batches || []) {
      const key = `${bt.branchName || 'Branch'} · ${bt.courseName}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(bt);
    }
    return Array.from(map.entries());
  }, [data?.batches]);

  const handleSaveBatchAttendance = async (e) => {
    e.preventDefault();
    if (!attBatch) return;
    setAttBusy(true);
    setError('');
    try {
      const entries = (attBatch.students || []).map((s) => ({
        studentUserId: s.id,
        status: attMarks[s.id] || 'present',
      }));
      const res = await apiFetch(`/api/master/batches/${attBatch.id}/attendance`, {
        method: 'POST',
        body: { attendanceDate: attDate, entries },
      });
      const savedStamp = res.markedAt || new Date().toISOString();
      setLastMarkedAt(savedStamp);
      setAttBatch(null);
      setOkMsg(`Saved attendance for ${res.savedCount} student(s) in ${attBatch.name} at ${formatTime(savedStamp)}.`);
      loadMasterData();
    } catch (err) {
      setError(err.message || 'Could not save batch attendance');
    } finally {
      setAttBusy(false);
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

  const handleCompleteChoreo = async (id) => {
    try {
      await apiFetch(`/api/master/choreographies/${id}`, {
        method: 'PATCH',
        body: { progressPct: 100 },
      });
      await loadMasterData();
    } catch (err) {
      setError(err.message || 'Could not update progress');
    }
  };

  const handleSaveEvaluation = async (e) => {
    e.preventDefault();
    if (!evalForm.studentUserId) return;
    setEvalBusy(true);
    setOkMsg('');
    setError('');
    try {
      await apiFetch('/api/master/evaluations', {
        method: 'POST',
        body: {
          studentUserId: Number(evalForm.studentUserId),
          courseName: evalForm.courseName || null,
          stagePresence: Number(evalForm.stagePresence),
          discipline: Number(evalForm.discipline),
          expressions: Number(evalForm.expressions),
          confidence: Number(evalForm.confidence),
          uniformCompliance: Number(evalForm.uniformCompliance),
          deductions: Number(evalForm.deductions),
          notes: evalForm.notes,
        },
      });
      setEvalForm((f) => ({ ...f, notes: '' }));
      setOkMsg('Student Progress Card rating saved cleanly.');
      await loadMasterData();
    } catch (err) {
      setError(err.message || 'Failed to save student rating');
    } finally {
      setEvalBusy(false);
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
      setPwState({ loading: false, error: err.message || 'Could not update password.', success: '' });
    }
  };

  const openProfileEdit = () => {
    const m = data?.master || {};
    setProfileForm({
      fullName: m.fullName || '',
      mobileNumber: m.mobileNumber || '',
      email: m.email ?? '',
      bloodGroup: m.bloodGroup ?? '',
      specialization: m.specialization ?? '',
    });
    setPhotoFile(null);
    setPhotoPreview(m.photoUrl || '');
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
      fd.append('specialization', profileForm.specialization.trim());
      if (photoFile) {
        fd.append('photo', photoFile);
      }

      const res = await apiFetch('/api/master/profile', {
        method: 'PUT',
        body: fd,
      });
      if (res.user) {
        setStoredUser(res.user);
      }
      await loadMasterData();
      setEditingProfile(false);
      setPhotoFile(null);
      setProfileState({ loading: false, error: '', success: 'Profile updated successfully.' });
    } catch (err) {
      setProfileState({ loading: false, error: err.message || 'Could not update profile.', success: '' });
    }
  };

  const upcomingEvents = useMemo(
    () => siteEvents.filter((e) => e.upcoming).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4),
    []
  );

  if (loading) {
    return (
      <div className="mst-loading-screen"><div className="mst-loading-box">Loading Master Portal...</div></div>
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

  const { master, summary, openPunch, attendanceLogs, students, batches = [], evaluations = [], awards = [], choreographies } = data;
  const navTo = (tab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };
  const hoursTarget = 72;
  const hoursBarPct = Math.min(100, Math.round((summary.monthlyHoursLogged / hoursTarget) * 100));
  const attendanceRingPct = Math.min(100, Math.round((summary.monthlyDaysPresent / 26) * 100));

  return (
    <div className="mst-shell">
      {mobileNavOpen && <div className="mst-backdrop" aria-hidden="true" onClick={() => setMobileNavOpen(false)} />}

      {/* DARK NAVY LEFT SIDEBAR */}
      <aside className={`mst-sidebar ${mobileNavOpen ? 'open' : ''}`} aria-label="Master portal menu">
        <div className="mst-brand-row">
          <Link to="/" className="mst-brand">
            <img src={site.logo} alt="Rock Rajesh Academy" />
            <div><strong>ROCK RAJESH</strong><span>ACADEMY</span></div>
          </Link>
          <button type="button" className="mob-drawer-close dark" onClick={() => setMobileNavOpen(false)} aria-label="Close master menu">
            <Icon name="close" size={20} />
          </button>
        </div>

        <nav className="mst-nav">
          <button type="button" className={`mst-nav-item ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => navTo('dashboard')}>
            <Icon name="home" size={16} /><span>Dashboard</span>
          </button>
          <button type="button" className={`mst-nav-item ${activeTab === 'student-attendance' ? 'active' : ''}`} onClick={() => navTo('student-attendance')}>
            <Icon name="users" size={16} /><span>Mark Student Attendance</span>
          </button>
          <button type="button" className={`mst-nav-item ${activeTab === 'batches' ? 'active' : ''}`} onClick={() => navTo('batches')}>
            <Icon name="calendar" size={16} /><span>My Schedule &amp; Batches</span>
          </button>
          <button type="button" className={`mst-nav-item ${activeTab === 'attendance' ? 'active' : ''}`} onClick={() => navTo('attendance')}>
            <Icon name="check" size={16} /><span>Daily Duty Punch-In/Out</span>
          </button>
          <button type="button" className={`mst-nav-item ${activeTab === 'ratings' ? 'active' : ''}`} onClick={() => navTo('ratings')}>
            <Icon name="star" size={16} /><span>Student Performance Ratings</span>
          </button>
          <button type="button" className={`mst-nav-item ${activeTab === 'choreography' ? 'active' : ''}`} onClick={() => navTo('choreography')}>
            <Icon name="music" size={16} /><span>Choreography &amp; Song Tracker</span>
          </button>
          <button type="button" className={`mst-nav-item ${activeTab === 'salary' ? 'active' : ''}`} onClick={() => navTo('salary')}>
            <Icon name="award" size={16} /><span>Salary &amp; Work Log</span>
          </button>
          <button type="button" className={`mst-nav-item ${activeTab === 'announcements' ? 'active' : ''}`} onClick={() => navTo('announcements')}>
            <Icon name="bell" size={16} /><span>Academy Announcements</span>
          </button>
          <button type="button" className={`mst-nav-item ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => navTo('settings')}>
            <Icon name="lock" size={16} /><span>Settings &amp; Profile</span>
          </button>
        </nav>

        <div className="mst-sidebar-foot">
          <Link to="/" className="mst-back-link">← Public Website</Link>
        </div>
      </aside>

      {/* MAIN COLUMN */}
      <div className="mst-main">
        <header className="mst-topbar">
          <div className="mst-top-left">
            <button type="button" className="mst-burger" onClick={() => setMobileNavOpen((v) => !v)} aria-label="Open menu">
              <Icon name="menu" size={20} />
            </button>
            <span className="mst-portal-name">Master Portal</span>
          </div>

          <div className="mst-top-right">
            <div className="mst-clock-pill" title="Current Academy Time">
              <Icon name="clock" size={14} />
              <span>{formatDate(tickNow)} · {formatTime(tickNow)}</span>
            </div>
            <div className="mst-meta-group">
              <div className="mst-meta-cell"><span>Master ID:</span><strong>{master.academyId}</strong></div>
              <div className="mst-meta-cell"><span>Branch:</span><strong>{master.branchName || 'Central'}</strong></div>
              <div className="mst-meta-cell"><span>Role:</span><strong>{master.specialization}</strong></div>
            </div>

            <button type="button" className="mst-bell-btn" onClick={() => navTo('announcements')} aria-label="Announcements">
              <Icon name="bell" size={17} />
            </button>

            <div className="mst-user-chip">
              {master.photoUrl ? (
                <img src={master.photoUrl} alt={master.fullName} className="mst-avatar" />
              ) : (
                <div className="mst-avatar placeholder">{(master.fullName || 'M')[0].toUpperCase()}</div>
              )}
              <div className="mst-user-meta">
                <strong>{master.fullName}</strong>
                <small>{master.specialization}</small>
              </div>
              <button type="button" className="mst-logout-btn" onClick={handleLogout}>Logout</button>
            </div>
          </div>
          <div className="mob-identity-strip mst" aria-label="Master identity summary">
            <span className="mob-id-pill role">Master · {master.specialization || 'Instructor'}</span>
            <span className="mob-id-pill branch">{master.branchName || 'Central'}</span>
            <span className="mob-id-pill code">{master.academyId}</span>
          </div>
        </header>

        <main className="mst-content">
          {error && <div className="mst-err-banner">{error}</div>}
          {okMsg && <div className="mst-ok-banner">{okMsg}</div>}
          {master.status === 'pending_approval' && (
            <div className="mst-warn-banner">
              Your Master ID <code>{master.academyId}</code> is saved in PostgreSQL and awaiting admin activation.
            </div>
          )}

          {activeTab === 'dashboard' && (
            <>
              <section className="mst-kpi-grid" aria-label="Master metrics">
                <div className="mst-card">
                  <div className="mst-card-top"><span>My Class Attendance</span><Icon name="check" size={17} /></div>
                  <div className="mst-att-row">
                    <div>
                      <strong className="mst-big-num">{summary.monthlyDaysPresent} Days</strong>
                      <small className="mst-muted">Logged this month</small>
                    </div>
                    <svg className="mst-donut" viewBox="0 0 42 42" aria-hidden="true">
                      <circle cx="21" cy="21" r="15.9" fill="none" stroke="#e2e8f0" strokeWidth="4.2" />
                      <circle
                        cx="21" cy="21" r="15.9" fill="none" stroke="#d4a644" strokeWidth="4.2"
                        strokeDasharray={`${attendanceRingPct} ${100 - attendanceRingPct}`}
                        strokeDashoffset="25" strokeLinecap="round"
                      />
                    </svg>
                  </div>
                  <small className="mst-foot-note">
                    {openPunch ? `Checked in: ${formatTime(openPunch.punchInAt)} today` : 'Not punched in yet today'}
                  </small>
                </div>

                <div className="mst-card">
                  <div className="mst-card-top"><span>Students Under Supervision</span><Icon name="users" size={17} /></div>
                  <strong className="mst-big-num">{summary.totalStudents} Students</strong>
                  <small className="mst-muted">{summary.activeStudents} Active · {batches.length} Assigned Batch(es)</small>
                  <small className="mst-foot-note">Live roster from PostgreSQL</small>
                </div>

                <div className="mst-card">
                  <div className="mst-card-top"><span>Completed Songs / Routines</span><Icon name="music" size={17} /></div>
                  <strong className="mst-big-num">{summary.totalChoreographies} Choreographies</strong>
                  <small className="mst-muted">{summary.completedChoreographies} Completed</small>
                  <span className="mst-pill-warn">{summary.inProgressChoreographies} In Progress</span>
                </div>

                <div className="mst-card">
                  <div className="mst-card-top"><span>Monthly Hours Logged</span><Icon name="clock" size={17} /></div>
                  <strong className="mst-big-num">{summary.monthlyHoursLogged} Hours</strong>
                  <small className="mst-muted">Target: {summary.monthlyHoursLogged}/{hoursTarget} Hrs</small>
                  <div className="mst-bar"><i style={{ width: `${hoursBarPct}%` }} /></div>
                  <small className="mst-foot-note">
                    {master.monthlySalary != null
                      ? `Salary base: ₹${master.monthlySalary.toLocaleString('en-IN')} / month`
                      : 'Salary base: Set by Super Admin'}
                  </small>
                </div>
              </section>

              <div className="mst-lower-grid">
                <div className="mst-col-left">
                  {/* MY TEACHING SCHEDULE & QUICK ATTENDANCE ENTRY */}
                  <div className="mst-card">
                    <div className="mst-card-head">
                      <h2>My Teaching Schedule &amp; Quick Attendance Entry</h2>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="mst-btn-gold sm" onClick={() => navTo('student-attendance')}>
                          Open Attendance Maker
                        </button>
                        <button type="button" className="mst-btn-light sm" onClick={() => navTo('batches')}>
                          Manage Batches
                        </button>
                      </div>
                    </div>

                    {batches.length === 0 ? (
                      <div className="mst-empty-box">
                        <p>No teaching batches assigned to you yet. Initialize your {master.branchName || 'branch'} {master.specialization} roster to start marking student attendance immediately.</p>
                        <button
                          type="button"
                          className="mst-btn-gold sm"
                          disabled={makerInitBusy}
                          onClick={async () => {
                            await handleInitDefaultBatch();
                            navTo('student-attendance');
                          }}
                        >
                          {makerInitBusy ? 'Initializing...' : `Create ${master.specialization} Roster`}
                        </button>
                      </div>
                    ) : (
                      <div className="mst-table-wrap">
                        <table className="mst-table rra-mob-cards">
                          <thead>
                            <tr><th>Batch</th><th>Timetable</th><th>Students</th><th>Action</th></tr>
                          </thead>
                          <tbody>
                            {batches.map((bt) => (
                              <tr key={bt.id}>
                                <td data-label="Batch"><strong>{bt.name}</strong></td>
                                <td data-label="Timetable">
                                  <div>
                                    <strong>{bt.courseName}</strong>
                                    <small style={{ display: 'block', color: '#64748b' }}>
                                      {bt.startTime} - {bt.endTime} · {bt.scheduleDays}
                                    </small>
                                  </div>
                                </td>
                                <td data-label="Students">{bt.students?.length || 0} Students</td>
                                <td data-label="Action" className="rra-mob-action-cell">
                                  <button type="button" className="mst-btn-gold sm" onClick={() => openBatchAttendance(bt)}>
                                    Take Attendance ({bt.students?.length || 0})
                                  </button>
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
                      <button type="button" className="mst-btn-gold sm" onClick={() => setChoreoModalOpen(true)}>+ Add Song / Routine</button>
                    </div>

                    <div className="mst-choreo-grid">
                      {choreographies.slice(0, 3).map((c) => (
                        <div className="mst-choreo-card" key={c.id}>
                          <div className="mst-choreo-top">
                            <span className={`mst-choreo-icon ${c.progressPct >= 100 ? 'done' : ''}`}><Icon name="music" size={16} /></span>
                            <div><strong>{c.title}</strong><small>{c.category} ({c.progressPct}%)</small></div>
                          </div>
                          <div className="mst-bar sm"><i className={c.progressPct >= 100 ? 'done' : ''} style={{ width: `${c.progressPct}%` }} /></div>
                          <div className="mst-choreo-meta">
                            <span>Added: {formatDate(c.createdAt)}</span>
                            <span>{c.studentsCount} Students Assigned</span>
                          </div>
                          {c.progressPct < 100 && (
                            <button type="button" className="mst-btn-light sm" onClick={() => handleCompleteChoreo(c.id)}>
                              Mark 100% Done
                            </button>
                          )}
                        </div>
                      ))}

                      <button type="button" className="mst-add-tile" onClick={() => setChoreoModalOpen(true)}>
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
                    <span className="mst-muted" style={{ display: 'block', marginBottom: 10 }}>Daily Attendance Tracking</span>

                    {openPunch ? (
                      <div className="mst-punch-active">
                        <div className="mst-punch-status-box on">
                          <span className="mst-live-dot" />
                          <strong>PUNCHED IN at {formatTime(openPunch.punchInAt)}</strong>
                          <em>{formatDuration(openPunch.punchInAt, tickNow)}</em>
                        </div>
                        <button type="button" className="mst-btn-punch-out" disabled={punchBusy} onClick={handlePunchOut}>
                          {punchBusy ? 'Recording...' : 'Punch Out (End Duty)'}
                        </button>
                      </div>
                    ) : (
                      <div className="mst-punch-active">
                        <div className="mst-punch-status-box">
                          <strong>Not Punched In Yet</strong>
                          <span>Start your duty session below</span>
                        </div>
                        <button type="button" className="mst-btn-gold full" disabled={punchBusy} onClick={handlePunchIn}>
                          {punchBusy ? 'Punching In...' : 'Punch In (Start Duty)'}
                        </button>
                      </div>
                    )}

                    <small className="mst-foot-note" style={{ marginTop: 12, display: 'block' }}>
                      Today: {summary.todaySessionsCount || 0} Session(s) · {Math.floor((summary.todayMinutes || 0) / 60)}h {(summary.todayMinutes || 0) % 60}m | Monthly: {summary.monthlyDaysPresent} Days Present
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
                <h2>My Schedule, Batches &amp; Branch Student Roster</h2>
              </div>
              {groupedBatches.length > 0 && (
                <div style={{ marginBottom: 18 }}>
                  {groupedBatches.map(([groupLabel, groupBatches]) => (
                    <div key={groupLabel} style={{ marginBottom: 16 }}>
                      <h3 style={{ fontSize: '0.92rem', marginBottom: 8 }}>{groupLabel}</h3>
                      <div className="mst-table-wrap">
                        <table className="mst-table rra-mob-cards">
                          <thead>
                            <tr><th>Batch Name</th><th>Discipline</th><th>Branch</th><th>Schedule</th><th>Students</th><th>Action</th></tr>
                          </thead>
                          <tbody>
                            {groupBatches.map((b) => (
                              <tr key={b.id}>
                                <td data-label="Batch"><strong>{b.name}</strong></td>
                                <td data-label="Discipline">{b.courseName}</td>
                                <td data-label="Branch">{b.branchName || '—'}</td>
                                <td data-label="Schedule">{b.scheduleDays} · {b.startTime} - {b.endTime}</td>
                                <td data-label="Students">{b.students?.length || 0}</td>
                                <td data-label="Action" className="rra-mob-action-cell">
                                  <button type="button" className="mst-btn-gold sm" onClick={() => openBatchAttendance(b)}>
                                    Take Attendance ({b.students?.length || 0})
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <h3 style={{ fontSize: '0.92rem', marginBottom: 10 }}>Branch Students ({students.length})</h3>
              <div className="mst-table-wrap">
                <table className="mst-table rra-mob-cards">
                  <thead><tr><th>Student</th><th>Academy ID</th><th>Mobile</th><th>Status</th></tr></thead>
                  <tbody>
                    {students.map((s) => (
                      <tr key={s.id}>
                        <td data-label="Student">
                          <div className="mst-stu-cell">
                            {s.photoUrl ? <img src={s.photoUrl} alt={s.fullName} /> : <span>{(s.fullName || 'S')[0].toUpperCase()}</span>}
                            <div><strong>{s.fullName}</strong>{s.guardianName && <small>Guardian: {s.guardianName}</small>}</div>
                          </div>
                        </td>
                        <td data-label="Academy ID"><code>{s.academyId}</code></td>
                        <td data-label="Mobile">{s.mobileNumber}</td>
                        <td data-label="Status"><span className={`mst-st st-${s.status}`}>{s.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'student-attendance' && (
            <div className="mst-card">
              <div className="mst-card-head">
                <div>
                  <h2>
                    Student Attendance Maker (
                    {master.role === 'super_admin'
                      ? 'All Branches & Courses'
                      : `${master.specialization || 'Your Course'} · All Branches`}
                    )
                  </h2>
                  <small className="mst-muted">
                    {master.role === 'super_admin'
                      ? 'Select any branch and course (or All Branches / All Courses) to mark student attendance.'
                      : `Showing students enrolled in ${master.specialization || 'your course'} across all branches.`}
                  </small>
                </div>
              </div>

              <form onSubmit={handleSaveMakerAttendance}>
                <div className="mst-maker-controls">
                  <label>
                    <span>Branch</span>
                    <select
                      value={makerBranchId}
                      onChange={(e) => setMakerBranchId(e.target.value)}
                    >
                      <option value="ALL">All Branches</option>
                      {makerBranches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.base_code})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Course / Discipline</span>
                    {master.role === 'super_admin' ? (
                      <select
                        value={makerCourse}
                        onChange={(e) => setMakerCourse(e.target.value)}
                      >
                        <option value="ALL">All Courses</option>
                        <option value="Dance">Dance (All Styles)</option>
                        <option value="Music">Music (All)</option>
                        <option value="Acting">Acting (All)</option>
                        <option value="Shotokan Karate">Shotokan Karate</option>
                        {COURSE_OPTIONS.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        readOnly
                        value={master.specialization || 'Assigned Course'}
                        aria-label="Master Course Scope"
                        style={{ background: '#f8fafc', fontWeight: 600 }}
                      />
                    )}
                  </label>
                  <label>
                    <span>Attendance Date</span>
                    <input
                      type="date"
                      value={makerDate}
                      onChange={(e) => setMakerDate(e.target.value)}
                    />
                  </label>
                  <label>
                    <span>Find Student</span>
                    <input
                      type="search"
                      value={makerSearch}
                      onChange={(e) => setMakerSearch(e.target.value)}
                      placeholder="Search name or RRA ID..."
                    />
                  </label>
                </div>

                <div className="mst-maker-bar">
                  <div className="mst-maker-stats">
                    <span>Roster: <strong>{makerRoster.length}</strong></span>
                    <span className="p">Present: <strong>{makerRoster.filter((s) => (makerMarks[s.id] || 'present') === 'present').length}</strong></span>
                    <span className="a">Absent: <strong>{makerRoster.filter((s) => makerMarks[s.id] === 'absent').length}</strong></span>
                    <span className="e">Excused: <strong>{makerRoster.filter((s) => makerMarks[s.id] === 'excused').length}</strong></span>
                    <span>Time: <strong>{formatTime(tickNow)}</strong></span>
                    {lastMarkedAt && <span>Last Saved: <strong>{formatTime(lastMarkedAt)}</strong></span>}
                  </div>
                  <div className="mst-maker-bulk">
                    <button type="button" className="mst-btn-light sm" onClick={() => handleBulkMakerStatus('present')}>Mark All Present</button>
                    <button type="button" className="mst-btn-light sm" onClick={() => handleBulkMakerStatus('absent')}>Mark All Absent</button>
                    <button type="button" className="mst-btn-light sm" onClick={() => handleBulkMakerStatus('excused')}>Mark All Excused</button>
                  </div>
                </div>

                {makerLoading ? (
                  <div className="mst-empty-box"><p>Loading students for {makerDate}...</p></div>
                ) : makerRoster.length === 0 ? (
                  <div className="mst-empty-box">
                    <p>No active students match the selected branch &amp; course filter.</p>
                  </div>
                ) : (
                  <>
                    <div className="mst-table-wrap">
                      <table className="mst-table rra-mob-cards">
                        <thead>
                          <tr>
                            <th>Student</th>
                            <th>Academy ID</th>
                            <th>Branch</th>
                            <th>Course</th>
                            <th>Attendance Mark</th>
                            <th>Marked Time</th>
                            <th>Remarks / Notes</th>
                          </tr>
                        </thead>
                        <tbody>
                          {makerRoster
                            .filter((s) => {
                              const q = makerSearch.trim().toLowerCase();
                              if (!q) return true;
                              return (
                                String(s.fullName || '').toLowerCase().includes(q) ||
                                String(s.academyId || '').toLowerCase().includes(q)
                              );
                            })
                            .map((s) => (
                              <tr key={s.id}>
                                <td data-label="Student">
                                  <div className="mst-stu-cell">
                                    {s.photoUrl ? (
                                      <img src={s.photoUrl} alt={s.fullName} />
                                    ) : (
                                      <span>{(s.fullName || 'S')[0].toUpperCase()}</span>
                                    )}
                                    <div><strong>{s.fullName}</strong></div>
                                  </div>
                                </td>
                                <td data-label="Academy ID"><code>{s.academyId}</code></td>
                                <td data-label="Branch"><small>{s.branchName || '—'}</small></td>
                                <td data-label="Course"><small>{s.courses?.length ? s.courses.join(', ') : (s.enrolledCourse || 'General')}</small></td>
                                <td data-label="Attendance" className="rra-mob-action-cell">
                                  <div className="mst-att-btns">
                                    {['present', 'absent', 'excused'].map((st) => (
                                      <button
                                        type="button"
                                        key={st}
                                        className={`mst-mark-btn ${st} ${makerMarks[s.id] === st ? 'on' : ''}`}
                                        onClick={() => setMakerMarks((prev) => ({ ...prev, [s.id]: st }))}
                                      >
                                        {st}
                                      </button>
                                    ))}
                                  </div>
                                </td>
                                <td data-label="Marked Time">
                                  {s.markedAt ? (
                                    <span className="mst-marked-time">{formatTime(s.markedAt)}</span>
                                  ) : (
                                    <small className="mst-muted">Not marked</small>
                                  )}
                                </td>
                                <td data-label="Remarks">
                                  <input
                                    type="text"
                                    className="mst-maker-note"
                                    value={makerNotes[s.id] || ''}
                                    onChange={(e) => setMakerNotes((prev) => ({ ...prev, [s.id]: e.target.value }))}
                                    placeholder="Optional note..."
                                  />
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="mst-maker-submit-row">
                      <button type="submit" className="mst-btn-gold" disabled={makerSaving}>
                        {makerSaving ? 'Saving Attendance...' : `Save Attendance (${makerDate})`}
                      </button>
                    </div>
                  </>
                )}
              </form>
            </div>
          )}

          {activeTab === 'attendance' && (
            <div className="mst-card">
              <div className="mst-card-head">
                <h2>Daily Duty Punch-In / Punch-Out Log</h2>
                {openPunch ? (
                  <button type="button" className="mst-btn-punch-out sm" disabled={punchBusy} onClick={handlePunchOut}>Punch Out (End Duty)</button>
                ) : (
                  <button type="button" className="mst-btn-gold sm" disabled={punchBusy} onClick={handlePunchIn}>Punch In (Start Duty)</button>
                )}
              </div>
              {attendanceLogs.length === 0 ? (
                <div className="mst-empty-box"><p>No attendance sessions recorded yet. Click Punch In above to start.</p></div>
              ) : (
                <div className="mst-table-wrap">
                  <table className="mst-table rra-mob-cards">
                    <thead><tr><th>Date</th><th>Punch In</th><th>Punch Out</th><th>Duration</th></tr></thead>
                    <tbody>
                      {attendanceLogs.map((log) => (
                        <tr key={log.id}>
                          <td data-label="Date">{formatDate(log.workDate || log.punchInAt)}</td>
                          <td data-label="Punch In">{formatTime(log.punchInAt)}</td>
                          <td data-label="Punch Out">{log.punchOutAt ? formatTime(log.punchOutAt) : 'Active Now'}</td>
                          <td data-label="Duration">{formatDuration(log.punchInAt, log.punchOutAt || tickNow)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* MODULE 4: STUDENT PROGRESS CARD EVALUATION FORM */}
          {activeTab === 'ratings' && (
            <div className="mst-settings-grid">
              <div className="mst-card">
                <h2 className="mst-right-h">Rate Student Performance (Progress Card)</h2>
                {students.length === 0 ? (
                  <p className="mst-muted">No students registered in your branch yet.</p>
                ) : (
                  <form className="mst-modal-form" onSubmit={handleSaveEvaluation}>
                    <div className="mst-two-col">
                      <label>
                        <span>Select Student *</span>
                        <select value={evalForm.studentUserId} onChange={(e) => setEvalForm((f) => ({ ...f, studentUserId: e.target.value }))}>
                          {students.map((s) => (
                            <option key={s.id} value={s.id}>{s.fullName} ({s.academyId})</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span>Course (Optional)</span>
                        <select value={evalForm.courseName} onChange={(e) => setEvalForm((f) => ({ ...f, courseName: e.target.value }))}>
                          <option value="">Overall / All Enrolled Courses</option>
                          {COURSE_OPTIONS.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="mst-two-col">
                      <label><span>Stage Presence (1–10)</span><input type="number" min={1} max={10} value={evalForm.stagePresence} onChange={(e) => setEvalForm((f) => ({ ...f, stagePresence: e.target.value }))} /></label>
                      <label><span>Discipline (1–10)</span><input type="number" min={1} max={10} value={evalForm.discipline} onChange={(e) => setEvalForm((f) => ({ ...f, discipline: e.target.value }))} /></label>
                      <label><span>Expressions (1–10)</span><input type="number" min={1} max={10} value={evalForm.expressions} onChange={(e) => setEvalForm((f) => ({ ...f, expressions: e.target.value }))} /></label>
                      <label><span>Confidence (1–10)</span><input type="number" min={1} max={10} value={evalForm.confidence} onChange={(e) => setEvalForm((f) => ({ ...f, confidence: e.target.value }))} /></label>
                      <label><span>Uniform Accuracy (1–10)</span><input type="number" min={1} max={10} value={evalForm.uniformCompliance} onChange={(e) => setEvalForm((f) => ({ ...f, uniformCompliance: e.target.value }))} /></label>
                      <label><span>Recklessness Deductions</span><input type="number" min={0} value={evalForm.deductions} onChange={(e) => setEvalForm((f) => ({ ...f, deductions: e.target.value }))} /></label>
                    </div>
                    <label>
                      <span>Master Feedback &amp; Notes</span>
                      <textarea rows={3} value={evalForm.notes} onChange={(e) => setEvalForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Stage feedback, posture & rhythm notes..." />
                    </label>
                    <button type="submit" className="mst-btn-gold" disabled={evalBusy}>
                      {evalBusy ? 'Saving Evaluation...' : 'Save Progress Card Rating'}
                    </button>
                  </form>
                )}
              </div>

              <div className="mst-card">
                <h2 className="mst-right-h">Recent Evaluations Submitted</h2>
                {evaluations.length === 0 ? (
                  <p className="mst-muted">No evaluations submitted yet.</p>
                ) : (
                  <ul className="mst-events-list">
                    {evaluations.map((ev) => (
                      <li key={ev.id}>
                        <Icon name="star" size={16} />
                        <div>
                          <strong>{ev.studentName} ({ev.academyId})</strong>
                          <span>Stage: {ev.stagePresence}/10 · Discipline: {ev.discipline}/10 · Expressions: {ev.expressions}/10</span>
                          {ev.notes && <small>{ev.notes}</small>}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {activeTab === 'choreography' && (
            <div className="mst-card">
              <div className="mst-card-head">
                <h2>Choreography &amp; Song Tracker ({choreographies.length})</h2>
                <button type="button" className="mst-btn-gold sm" onClick={() => setChoreoModalOpen(true)}>+ Add New Song / Routine</button>
              </div>
              {choreographies.length === 0 ? (
                <div className="mst-empty-box"><p>No songs or routines logged yet.</p></div>
              ) : (
                <div className="mst-choreo-grid full">
                  {choreographies.map((c) => (
                    <div className="mst-choreo-card" key={c.id}>
                      <div className="mst-choreo-top">
                        <span className={`mst-choreo-icon ${c.progressPct >= 100 ? 'done' : ''}`}><Icon name="music" size={16} /></span>
                        <div><strong>{c.title}</strong><small>{c.category} ({c.progressPct}%)</small></div>
                      </div>
                      <div className="mst-bar sm"><i className={c.progressPct >= 100 ? 'done' : ''} style={{ width: `${c.progressPct}%` }} /></div>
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
              <h2>Salary, Work Log &amp; Master Awards</h2>
              <p><strong>Monthly Hours Logged:</strong> {summary.monthlyHoursLogged} Hours across {summary.monthlyDaysPresent} active day(s).</p>
              <p>
                <strong>Monthly Salary Base:</strong>{' '}
                {master.monthlySalary != null ? `₹${master.monthlySalary.toLocaleString('en-IN')} / month` : 'Not assigned yet by Super Admin.'}
              </p>
              {awards.length > 0 && (
                <p><strong>Recorded Awards ({awards.length}):</strong> {awards.map((a) => a.title).join(', ')}</p>
              )}
            </div>
          )}

          {activeTab === 'announcements' && (
            <div className="mst-card">
              <div className="mst-card-head"><h2>Academy Announcements &amp; Upcoming Events</h2></div>
              <ul className="mst-events-list">
                {tickerUpdates.map((u, i) => (
                  <li key={i}><Icon name="bell" size={16} /><div><strong>{u.text}</strong></div></li>
                ))}
                {upcomingEvents.map((ev) => (
                  <li key={ev.title}>
                    <Icon name="calendar" size={16} />
                    <div><strong>{ev.title} — {formatDate(ev.date)}</strong><small>{ev.venue} · {ev.desc}</small></div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {activeTab === 'settings' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="mst-card">
                <div className="mst-card-head">
                  <h2>Digital Master Identity Card</h2>
                  <button type="button" className="mst-btn-gold sm" onClick={() => window.print()}>Print ID Card</button>
                </div>
                <div className="stu-digital-id">
                  <div className="stu-id-banner">
                    <img src={site.logo} alt="Rock Rajesh Academy" />
                    <div>
                      <strong>ROCK RAJESH ACADEMY</strong>
                      <span>Master / Instructor Identity Card · {site.regNo} · Govt. Recognized</span>
                    </div>
                  </div>
                  <div className="stu-id-body">
                    <img src={natarajaBg} alt="" aria-hidden="true" className="stu-id-bg-watermark" />
                    {master.photoUrl ? (
                      <img src={master.photoUrl} alt={master.fullName} className="stu-id-photo" />
                    ) : (
                      <div className="stu-id-photo placeholder">{(master.fullName || 'M')[0].toUpperCase()}</div>
                    )}
                    <div className="stu-id-fields">
                      <h3>{master.fullName}</h3>
                      <div className="stu-id-code-badge">{master.academyId}</div>
                      <p><strong>Branch:</strong> {master.branchName || 'Central'}</p>
                      <p><strong>Specialization:</strong> {master.specialization}</p>
                      <p><strong>Mobile:</strong> {master.mobileNumber}</p>
                      <p><strong>Blood Group:</strong> {master.bloodGroup || '—'}</p>
                      <p><strong>Status:</strong> <span className={`stu-st st-${master.status}`}>{master.status}</span></p>
                    </div>
                    <div className="stu-qr-box" aria-label={`QR Code for ${master.academyId}`}>
                      {masterQrUrl ? (
                        <img src={masterQrUrl} alt={`QR Code ${master.academyId}`} className="stu-qr-img" />
                      ) : (
                        <div className="stu-qr-img" style={{ display: 'grid', placeItems: 'center', fontSize: '0.72rem', color: '#475569' }}>
                          Generating QR...
                        </div>
                      )}
                      <small>{master.academyId}</small>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mst-settings-grid">
                <div className="mst-card">
                  <div className="mst-card-head">
                    <h2 className="mst-right-h" style={{ margin: 0 }}>Master Account Details</h2>
                    {!editingProfile && (
                      <button type="button" className="mst-btn-outline sm" onClick={openProfileEdit}>
                        Edit Profile &amp; Photo
                      </button>
                    )}
                  </div>

                  {profileState.success && !editingProfile && (
                    <div className="mst-ok-banner" style={{ marginBottom: 12 }}>{profileState.success}</div>
                  )}

                  {editingProfile ? (
                    <form className="mst-modal-form" onSubmit={handleProfileSave} noValidate>
                      <div className="profile-photo-edit-row">
                        {photoPreview ? (
                          <img src={photoPreview} alt={profileForm.fullName || 'Master'} />
                        ) : (
                          <div className="profile-photo-edit-placeholder">
                            {(profileForm.fullName || master.fullName || 'M')[0].toUpperCase()}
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
                      </div>

                      <label>
                        <span>Specialization</span>
                        <input
                          type="text"
                          value={profileForm.specialization}
                          onChange={(e) => setProfileForm((f) => ({ ...f, specialization: e.target.value }))}
                          placeholder="e.g., Kuchipudi, Bharatanatyam, Hip-Hop"
                        />
                      </label>

                      {profileState.error && <div className="mst-err-banner">{profileState.error}</div>}
                      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="mst-btn-outline"
                          onClick={() => setEditingProfile(false)}
                          disabled={profileState.loading}
                        >
                          Cancel
                        </button>
                        <button type="submit" className="mst-btn-gold" disabled={profileState.loading}>
                          {profileState.loading ? 'Saving...' : 'Save Profile'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="mst-detail-rows">
                      <div><span>Academy ID</span><strong>{master.academyId}</strong></div>
                      <div><span>Full Name</span><strong>{master.fullName}</strong></div>
                      <div><span>Branch</span><strong>{master.branchName || 'Central'}</strong></div>
                      <div><span>Specialization</span><strong>{master.specialization || '—'}</strong></div>
                      <div><span>Mobile</span><strong>{master.mobileNumber}</strong></div>
                      <div><span>Blood Group</span><strong>{master.bloodGroup || '—'}</strong></div>
                      <div><span>Email</span><strong>{master.email || '—'}</strong></div>
                    </div>
                  )}
                </div>

                <div className="mst-card">
                  <h2 className="mst-right-h">Reset Password</h2>
                  <form className="mst-modal-form" onSubmit={handlePasswordSubmit} noValidate>
                    <label><span>Current Password</span><PasswordInput value={pwForm.currentPassword} onChange={(e) => setPwForm((f) => ({ ...f, currentPassword: e.target.value }))} /></label>
                    <label><span>New Password</span><PasswordInput value={pwForm.newPassword} onChange={(e) => setPwForm((f) => ({ ...f, newPassword: e.target.value }))} /></label>
                    <label><span>Confirm New Password</span><PasswordInput value={pwForm.confirmPassword} onChange={(e) => setPwForm((f) => ({ ...f, confirmPassword: e.target.value }))} /></label>
                    {pwState.error && <div className="mst-err-banner">{pwState.error}</div>}
                    {pwState.success && <div className="mst-ok-banner">{pwState.success}</div>}
                    <button type="submit" className="mst-btn-gold" disabled={pwState.loading}>{pwState.loading ? 'Updating...' : 'Update Password'}</button>
                  </form>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* TAKE BATCH ATTENDANCE MODAL (Module 3) */}
      {attBatch && (
        <div className="mst-modal-backdrop" onClick={() => setAttBatch(null)}>
          <div className="mst-modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="mst-modal-head">
              <h3>Take Attendance · {attBatch.name} ({attBatch.courseName})</h3>
              <button type="button" onClick={() => setAttBatch(null)}>×</button>
            </div>
            <form onSubmit={handleSaveBatchAttendance} className="mst-modal-form">
              <label>
                <span>Class Date</span>
                <input
                  type="date"
                  value={attDate}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setAttDate(nextDate);
                    loadBatchAttendanceRoster(attBatch, nextDate);
                  }}
                />
              </label>
              {attLoading ? (
                <p className="mst-muted">Loading roster &amp; saved marks for {attDate}...</p>
              ) : (attBatch.students || []).length === 0 ? (
                <p className="mst-muted">No students assigned to this batch yet.</p>
              ) : (
                <div className="mst-att-list">
                  {attBatch.students.map((s) => (
                    <div className="mst-att-item" key={s.id}>
                      <div>
                        <strong>{s.fullName}</strong>
                        <small>{s.academyId}</small>
                      </div>
                      <div className="mst-att-btns">
                        {['present', 'absent', 'excused'].map((st) => (
                          <button
                            type="button"
                            key={st}
                            className={`mst-mark-btn ${st} ${attMarks[s.id] === st ? 'on' : ''}`}
                            onClick={() => setAttMarks((prev) => ({ ...prev, [s.id]: st }))}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="mst-modal-actions">
                <button type="button" className="mst-btn-light" onClick={() => setAttBatch(null)}>Cancel</button>
                <button type="submit" className="mst-btn-gold" disabled={attBusy || !(attBatch.students || []).length}>
                  {attBusy ? 'Saving...' : 'Save Attendance'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD SONG / CHOREOGRAPHY MODAL */}
      {choreoModalOpen && (
        <div className="mst-modal-backdrop" onClick={() => setChoreoModalOpen(false)}>
          <div className="mst-modal" onClick={(e) => e.stopPropagation()}>
            <div className="mst-modal-head"><h3>Add New Song / Routine</h3><button type="button" onClick={() => setChoreoModalOpen(false)}>×</button></div>
            <form className="mst-modal-form" onSubmit={handleAddChoreo} noValidate>
              <label><span>Song / Routine Title *</span><input value={choreoForm.title} onChange={(e) => setChoreoForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. Telugu Folk Fusion (Stage Routine 1)" /></label>
              <label><span>Style / Category</span><input value={choreoForm.category} onChange={(e) => setChoreoForm((f) => ({ ...f, category: e.target.value }))} /></label>
              <label><span>Completion Progress (%)</span><input type="number" min={0} max={100} value={choreoForm.progressPct} onChange={(e) => setChoreoForm((f) => ({ ...f, progressPct: e.target.value }))} /></label>
              <label><span>Students Assigned</span><input type="number" min={0} value={choreoForm.studentsCount} onChange={(e) => setChoreoForm((f) => ({ ...f, studentsCount: e.target.value }))} /></label>
              {choreoError && <div className="mst-err-banner">{choreoError}</div>}
              <div className="mst-modal-actions">
                <button type="button" className="mst-btn-light" onClick={() => setChoreoModalOpen(false)}>Cancel</button>
                <button type="submit" className="mst-btn-gold" disabled={choreoBusy}>{choreoBusy ? 'Saving...' : 'Save Routine'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
