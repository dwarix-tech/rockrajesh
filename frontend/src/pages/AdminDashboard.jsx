import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  apiFetch,
  clearSession,
  fetchCurrentUser,
  getStoredUser,
  logoutSession,
} from '../api/client.js';
import { site } from '../data/siteData.js';
import { usePageTitle } from '../hooks.js';
import Icon from '../components/Icon.jsx';

const emptyAdminForm = {
  role: 'branch_admin',
  branch_id: '',
  full_name: '',
  mobile_number: '',
  email: '',
  password: '',
};

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatRelative(iso) {
  if (!iso) return 'Recently';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function csvEscape(val) {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

export default function AdminDashboard({ initialTab = 'dashboard' }) {
  usePageTitle('Admin Dashboard');
  const navigate = useNavigate();

  const [currentUser, setCurrentUser] = useState(() => getStoredUser());
  const [authChecking, setAuthChecking] = useState(true);
  const [activeTab, setActiveTab] = useState(initialTab);
  const [branchesOpen, setBranchesOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [search, setSearch] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const [reviewUser, setReviewUser] = useState(null);
  const [adminModalRole, setAdminModalRole] = useState(null);
  const [adminForm, setAdminForm] = useState(emptyAdminForm);
  const [adminErrors, setAdminErrors] = useState({});
  const [adminSubmitError, setAdminSubmitError] = useState('');
  const [adminSubmitting, setAdminSubmitting] = useState(false);

  const isSuperAdmin = currentUser?.role === 'super_admin';

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const me = await fetchCurrentUser();
        if (!active) return;
        if (!me || !['super_admin', 'branch_admin'].includes(me.role)) {
          navigate('/admin/login', { replace: true });
          return;
        }
        setCurrentUser(me);
        if (me.role === 'branch_admin' && me.branchId) {
          setSelectedBranchId(String(me.branchId));
        }
      } catch {
        if (active) navigate('/admin/login', { replace: true });
      } finally {
        if (active) setAuthChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [navigate]);

  const loadDashboard = useCallback(async (branchIdOverride) => {
    const branchParam = branchIdOverride !== undefined ? branchIdOverride : selectedBranchId;
    setLoadingData(true);
    setDataError('');
    try {
      const qs = branchParam ? `?branchId=${encodeURIComponent(branchParam)}` : '';
      const data = await apiFetch(`/api/admin/dashboard${qs}`);
      setDashboard(data);
    } catch (err) {
      setDataError(err.message || 'Could not load dashboard data.');
    } finally {
      setLoadingData(false);
    }
  }, [selectedBranchId]);

  useEffect(() => {
    if (!authChecking && currentUser) {
      loadDashboard();
    }
  }, [authChecking, currentUser, selectedBranchId, loadDashboard]);

  const handleLogout = async () => {
    await logoutSession();
    clearSession();
    navigate('/admin/login');
  };

  const handleStatusChange = async (userId, nextStatus) => {
    setBusyId(userId);
    setDataError('');
    try {
      await apiFetch(`/api/admin/users/${userId}/status`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      setReviewUser(null);
      await loadDashboard();
    } catch (err) {
      setDataError(err.message || 'Could not update status.');
    } finally {
      setBusyId(null);
    }
  };

  const openAddAdmin = (role) => {
    if (!isSuperAdmin) return;
    setAdminModalRole(role);
    setAdminErrors({});
    setAdminSubmitError('');
    setAdminForm({
      ...emptyAdminForm,
      role,
      branch_id:
        role === 'branch_admin' && dashboard?.branches?.[0]
          ? String(dashboard.branches[0].id)
          : '',
    });
  };

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    const errs = {};
    if (adminForm.role === 'branch_admin' && !adminForm.branch_id) {
      errs.branch_id = 'Select a branch';
    }
    if (!adminForm.full_name.trim()) errs.full_name = 'Full name is required';
    if (!/^[6-9]\d{9}$/.test(adminForm.mobile_number.trim())) {
      errs.mobile_number = 'Valid 10-digit mobile required';
    }
    if (adminForm.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminForm.email.trim())) {
      errs.email = 'Valid email required';
    }
    if (!adminForm.password || adminForm.password.length < 6) {
      errs.password = 'Minimum 6 characters';
    }
    if (Object.keys(errs).length > 0) {
      setAdminErrors(errs);
      return;
    }

    setAdminSubmitting(true);
    setAdminSubmitError('');
    try {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        body: {
          role: adminForm.role,
          branch_id: adminForm.role === 'branch_admin' ? Number(adminForm.branch_id) : null,
          full_name: adminForm.full_name.trim(),
          mobile_number: adminForm.mobile_number.trim(),
          email: adminForm.email.trim() || null,
          password: adminForm.password,
        },
      });
      setAdminModalRole(null);
      setActiveTab('branch-admins');
      await loadDashboard();
    } catch (err) {
      if (err.fields) setAdminErrors(err.fields);
      setAdminSubmitError(err.message || 'Could not create admin account');
    } finally {
      setAdminSubmitting(false);
    }
  };

  const matchesSearch = useCallback((row) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [
      row.academyId,
      row.fullName,
      row.mobileNumber,
      row.email,
      row.branchName,
      row.specialization,
      row.guardianName,
    ].some((v) => String(v || '').toLowerCase().includes(q));
  }, [search]);

  const filteredRequests = useMemo(
    () => (dashboard?.requests || []).filter(matchesSearch),
    [dashboard, matchesSearch]
  );
  const filteredStudents = useMemo(
    () => (dashboard?.students || []).filter(matchesSearch),
    [dashboard, matchesSearch]
  );
  const filteredMasters = useMemo(
    () => (dashboard?.masters || []).filter(matchesSearch),
    [dashboard, matchesSearch]
  );
  const filteredAdmins = useMemo(
    () => (dashboard?.admins || []).filter(matchesSearch),
    [dashboard, matchesSearch]
  );

  const exportCsv = () => {
    const rows = [
      ...(dashboard?.students || []),
      ...(dashboard?.masters || []),
    ].filter(matchesSearch);
    const headers = ['Academy ID', 'Name', 'Role', 'Branch', 'Mobile', 'Email', 'Status', 'Applied Date'];
    const lines = [
      headers.map(csvEscape).join(','),
      ...rows.map((r) =>
        [
          r.academyId,
          r.fullName,
          r.role,
          r.branchName || '',
          r.mobileNumber,
          r.email || '',
          r.status,
          formatDate(r.createdAt),
        ]
          .map(csvEscape)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rock-rajesh-registrations-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedBranchObj = (dashboard?.branches || []).find(
    (b) => String(b.id) === String(selectedBranchId)
  );
  const pendingCount = dashboard?.summary?.pendingApprovals ?? 0;

  if (authChecking) {
    return (
      <div className="adm-loading-screen">
        <div className="adm-loading-box">Loading Admin Portal...</div>
      </div>
    );
  }

  const navTo = (tab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  const activeTableRows =
    activeTab === 'students'
      ? filteredStudents
      : activeTab === 'masters'
        ? filteredMasters
        : filteredRequests;

  const activeTableTitle =
    activeTab === 'students'
      ? 'Students & Parents Directory'
      : activeTab === 'masters'
        ? 'Masters (Instructors) Directory'
        : 'Pending Onboarding & Registration Requests';

  return (
    <div className="adm-shell">
      {mobileNavOpen && (
        <div
          className="adm-backdrop"
          aria-hidden="true"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* LEFT SIDEBAR */}
      <aside className={`adm-sidebar ${mobileNavOpen ? 'open' : ''}`} aria-label="Admin navigation">
        <Link to="/" className="adm-brand">
          <img src={site.logo} alt="Rock Rajesh Academy" />
          <div>
            <strong>ROCK RAJESH ACADEMY</strong>
            <span>{isSuperAdmin ? 'Super Admin Portal' : 'Branch Admin Portal'}</span>
          </div>
        </Link>

        <nav className="adm-nav">
          <button
            type="button"
            className={`adm-nav-item ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => navTo('dashboard')}
          >
            <Icon name="grid" size={16} />
            <span>Dashboard</span>
          </button>

          <div className="adm-nav-group">
            <button
              type="button"
              className="adm-nav-item"
              onClick={() => setBranchesOpen((v) => !v)}
            >
              <Icon name="pin" size={16} />
              <span>Branches</span>
              <span className={`adm-caret ${branchesOpen ? 'open' : ''}`}>
                <Icon name="chevron" size={13} />
              </span>
            </button>
            {branchesOpen && (
              <div className="adm-subnav">
                {(dashboard?.branches || []).map((b) => {
                  const locked = !isSuperAdmin && Number(currentUser?.branchId) !== Number(b.id);
                  if (locked) return null;
                  const isSel = String(selectedBranchId) === String(b.id);
                  return (
                    <button
                      type="button"
                      key={b.id}
                      className={`adm-sub-item ${isSel ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedBranchId(isSel && isSuperAdmin ? '' : String(b.id));
                        navTo('dashboard');
                      }}
                    >
                      <span>{b.name}</span>
                      <small>{b.studentCount + b.masterCount}</small>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            className={`adm-nav-item ${activeTab === 'students' ? 'active' : ''}`}
            onClick={() => navTo('students')}
          >
            <Icon name="users" size={16} />
            <span>Students &amp; Parents</span>
          </button>

          <button
            type="button"
            className={`adm-nav-item ${activeTab === 'masters' ? 'active' : ''}`}
            onClick={() => navTo('masters')}
          >
            <Icon name="music" size={16} />
            <span>Masters (Instructors)</span>
          </button>

          <button
            type="button"
            className={`adm-nav-item ${activeTab === 'attendance' ? 'active' : ''}`}
            onClick={() => navTo('attendance')}
          >
            <Icon name="calendar" size={16} />
            <span>Attendance Tracker</span>
          </button>

          <button
            type="button"
            className={`adm-nav-item ${activeTab === 'fees' ? 'active' : ''}`}
            onClick={() => navTo('fees')}
          >
            <Icon name="award" size={16} />
            <span>Fees &amp; Payments</span>
          </button>

          <button
            type="button"
            className={`adm-nav-item ${activeTab === 'awards' ? 'active' : ''}`}
            onClick={() => navTo('awards')}
          >
            <Icon name="trophy" size={16} />
            <span>Awards &amp; Performances</span>
          </button>

          <button
            type="button"
            className={`adm-nav-item ${activeTab === 'requests' ? 'active' : ''}`}
            onClick={() => navTo('requests')}
          >
            <Icon name="check" size={16} />
            <span>Registration Requests</span>
            {pendingCount > 0 && <span className="adm-pill-warn">{pendingCount} Pending</span>}
          </button>

          {isSuperAdmin && (
            <button
              type="button"
              className={`adm-nav-item ${activeTab === 'branch-admins' ? 'active' : ''}`}
              onClick={() => navTo('branch-admins')}
            >
              <Icon name="shield" size={16} />
              <span>Branch Admins</span>
            </button>
          )}

          <button
            type="button"
            className={`adm-nav-item ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => navTo('settings')}
          >
            <Icon name="lock" size={16} />
            <span>System Settings</span>
          </button>
        </nav>

        <div className="adm-sidebar-foot">
          <Link to="/" className="adm-back-link">← Public Website</Link>
        </div>
      </aside>

      {/* MAIN COLUMN */}
      <div className="adm-main">
        {/* TOP HEADER */}
        <header className="adm-topbar">
          <div className="adm-top-left">
            <button
              type="button"
              className="adm-burger"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open admin menu"
            >
              <Icon name="menu" size={20} />
            </button>
            <div className="adm-search">
              <Icon name="search" size={15} />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student ID, mobile, name..."
                aria-label="Search students, masters, or IDs"
              />
            </div>
          </div>

          <div className="adm-top-right">
            <select
              className="adm-branch-filter"
              value={selectedBranchId}
              disabled={!isSuperAdmin}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              aria-label="Filter by branch"
            >
              {isSuperAdmin && <option value="">All Branches</option>}
              {(dashboard?.branches || []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="adm-icon-btn"
              onClick={() => navTo('requests')}
              title="Pending registration requests"
              aria-label="View pending requests"
            >
              <Icon name="bell" size={17} />
              {pendingCount > 0 && <span className="adm-dot" />}
            </button>

            <div className="adm-profile-chip">
              <div className="adm-avatar-mini">
                {(currentUser?.fullName || 'A')[0].toUpperCase()}
              </div>
              <div className="adm-profile-meta">
                <strong>{currentUser?.fullName}</strong>
                <span>{isSuperAdmin ? 'Super Admin' : `${currentUser?.branchName || ''} Admin`}</span>
              </div>
              <button
                type="button"
                className="adm-logout-btn"
                onClick={handleLogout}
                title="Logout"
              >
                Logout
              </button>
            </div>
          </div>
        </header>

        {/* CONTENT BODY */}
        <main className="adm-content">
          <div className="adm-title-row">
            <div>
              <h1>{isSuperAdmin ? 'Super Admin Dashboard' : 'Branch Admin Dashboard'}</h1>
              <p className="adm-crumb">
                Dashboard &gt;{' '}
                {selectedBranchObj ? `${selectedBranchObj.name} Branch Overview` : 'Super Admin Overview'}
              </p>
            </div>
            <button
              type="button"
              className="adm-btn-light"
              onClick={() => loadDashboard()}
              disabled={loadingData}
            >
              {loadingData ? 'Refreshing...' : 'Refresh Data'}
            </button>
          </div>

          {dataError && <div className="adm-error-banner">{dataError}</div>}

          {/* 5 KPI CARDS */}
          <section className="adm-kpi-grid" aria-label="Academy key metrics">
            <div className="adm-kpi-card">
              <div className="adm-kpi-top">
                <span>Total Students</span>
                <Icon name="users" size={18} />
              </div>
              <div className="adm-kpi-num-row">
                <strong>{dashboard?.summary?.totalStudents ?? 0}</strong>
                <svg className="adm-spark" viewBox="0 0 80 28" aria-hidden="true">
                  <polyline
                    fill="none"
                    stroke="#d9a441"
                    strokeWidth="2.2"
                    points="2,24 18,19 32,21 48,11 64,14 78,4"
                  />
                </svg>
              </div>
              <p className="adm-kpi-sub">
                <span className="adm-green">Live PostgreSQL Count</span>
              </p>
              <small className="adm-kpi-foot">
                {dashboard?.summary?.activeStudents ?? 0} Active | {dashboard?.summary?.pendingStudents ?? 0} Pending
              </small>
            </div>

            <div className="adm-kpi-card">
              <div className="adm-kpi-top">
                <span>Masters / Instructors</span>
                <Icon name="music" size={18} />
              </div>
              <div className="adm-kpi-num-row">
                <strong>{dashboard?.summary?.totalMasters ?? 0}</strong>
              </div>
              <small className="adm-kpi-foot">
                {(dashboard?.staffBreakdown || []).length > 0
                  ? dashboard.staffBreakdown.slice(0, 3).map((s) => s.specialization).join(', ')
                  : 'No masters registered yet'}
              </small>
            </div>

            <div className="adm-kpi-card">
              <div className="adm-kpi-top">
                <span>Total Branches</span>
                <Icon name="pin" size={18} />
              </div>
              <div className="adm-kpi-num-row">
                <strong>{dashboard?.summary?.totalBranches ?? 5}</strong>
              </div>
              <small className="adm-kpi-foot">
                {(dashboard?.branches || [])
                  .map((b) => `${b.name}: ${b.studentCount}`)
                  .join(' · ')}
              </small>
            </div>

            <div className="adm-kpi-card">
              <div className="adm-kpi-top">
                <span>Fee Collection Status</span>
                <Icon name="award" size={18} />
              </div>
              <div className="adm-kpi-num-row">
                <strong className="adm-kpi-phase">Phase 2</strong>
              </div>
              <small className="adm-kpi-foot">
                Fee billing &amp; monthly cycle ledger activates in Phase 2
              </small>
            </div>

            <div className="adm-kpi-card">
              <div className="adm-kpi-top">
                <span>Pending Approvals</span>
                <Icon name="check" size={18} />
              </div>
              <div className="adm-kpi-num-row">
                <strong>{pendingCount}</strong>
              </div>
              <small className="adm-kpi-foot">
                {pendingCount > 0 ? 'Requires Admin Review' : 'All registrations reviewed'}
              </small>
            </div>
          </section>

          {/* LOWER 2-COLUMN WORKSPACE */}
          <div className="adm-work-grid">
            <div className="adm-panel">
              {['dashboard', 'requests', 'students', 'masters'].includes(activeTab) && (
                <>
                  <div className="adm-panel-head">
                    <h2>{activeTableTitle}</h2>
                    <span className="adm-count-chip">{activeTableRows.length} shown</span>
                  </div>

                  {activeTableRows.length === 0 ? (
                    <div className="adm-empty">
                      <p>
                        {activeTab === 'dashboard' || activeTab === 'requests'
                          ? 'No pending registration requests match the current filter.'
                          : 'No accounts found in this view yet.'}
                      </p>
                      {activeTab === 'dashboard' && (dashboard?.students?.length || 0) > 0 && (
                        <button
                          type="button"
                          className="adm-btn-gold"
                          onClick={() => navTo('students')}
                        >
                          View Active Students ({dashboard.students.length})
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="adm-table-wrap">
                      <table className="adm-table">
                        <thead>
                          <tr>
                            <th>Applicant / Photo</th>
                            <th>Role / Specialization</th>
                            <th>Branch</th>
                            <th>Date Applied</th>
                            <th>Academy ID</th>
                            <th>Status</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activeTableRows.map((row) => (
                            <tr key={row.id}>
                              <td>
                                <div className="adm-user-cell">
                                  {row.photoUrl ? (
                                    <img src={row.photoUrl} alt={row.fullName} className="adm-row-avatar" />
                                  ) : (
                                    <div className="adm-row-avatar placeholder">
                                      {(row.fullName || 'U')[0].toUpperCase()}
                                    </div>
                                  )}
                                  <div>
                                    <strong>{row.fullName}</strong>
                                    <small>{row.mobileNumber}</small>
                                  </div>
                                </div>
                              </td>
                              <td>
                                <div className="adm-cell-stack">
                                  <strong>{row.role === 'master' ? 'Master' : 'Student / Parent'}</strong>
                                  <small>
                                    {row.role === 'master'
                                      ? row.specialization || 'Specialization not specified'
                                      : row.guardianName
                                        ? `Guardian: ${row.guardianName}`
                                        : 'Unified Portal Account'}
                                  </small>
                                </div>
                              </td>
                              <td>
                                <div className="adm-cell-stack">
                                  <strong>{row.branchName || '—'}</strong>
                                  <small>{row.branchCode ? `(Code: ${row.branchCode})` : ''}</small>
                                </div>
                              </td>
                              <td>{formatDate(row.createdAt)}</td>
                              <td>
                                <code className="adm-id-code">{row.academyId}</code>
                              </td>
                              <td>
                                <span className={`adm-status st-${row.status}`}>
                                  {row.status === 'pending_approval'
                                    ? 'Pending Approval'
                                    : row.status === 'active'
                                      ? 'Active'
                                      : 'Inactive'}
                                </span>
                              </td>
                              <td>
                                <div className="adm-row-actions">
                                  {row.status !== 'active' && (
                                    <button
                                      type="button"
                                      className="adm-btn-gold sm"
                                      disabled={busyId === row.id}
                                      onClick={() => setReviewUser(row)}
                                    >
                                      Review &amp; Approve
                                    </button>
                                  )}
                                  {row.status === 'active' ? (
                                    <button
                                      type="button"
                                      className="adm-btn-light sm"
                                      disabled={busyId === row.id}
                                      onClick={() => handleStatusChange(row.id, 'inactive')}
                                    >
                                      Deactivate
                                    </button>
                                  ) : row.status === 'pending_approval' ? (
                                    <button
                                      type="button"
                                      className="adm-btn-light sm"
                                      disabled={busyId === row.id}
                                      onClick={() => handleStatusChange(row.id, 'inactive')}
                                    >
                                      Reject
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      className="adm-btn-gold sm"
                                      disabled={busyId === row.id}
                                      onClick={() => handleStatusChange(row.id, 'active')}
                                    >
                                      Re-Activate
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}

              {activeTab === 'branch-admins' && isSuperAdmin && (
                <>
                  <div className="adm-panel-head">
                    <h2>Branch Admins &amp; Super Admins</h2>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="adm-btn-gold sm"
                        onClick={() => openAddAdmin('branch_admin')}
                      >
                        + Add Branch Admin
                      </button>
                      <button
                        type="button"
                        className="adm-btn-light sm"
                        onClick={() => openAddAdmin('super_admin')}
                      >
                        + Add Super Admin
                      </button>
                    </div>
                  </div>
                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead>
                        <tr>
                          <th>Admin Name</th>
                          <th>Role</th>
                          <th>Assigned Branch</th>
                          <th>Academy ID</th>
                          <th>Status</th>
                          <th>Last Login</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredAdmins.map((u) => (
                          <tr key={u.id}>
                            <td>
                              <div className="adm-cell-stack">
                                <strong>{u.fullName}</strong>
                                <small>{u.email || u.mobileNumber}</small>
                              </div>
                            </td>
                            <td>
                              <span className={`adm-status ${u.role === 'super_admin' ? 'st-super' : 'st-active'}`}>
                                {u.role === 'super_admin' ? 'Super Admin' : 'Branch Admin'}
                              </span>
                            </td>
                            <td>{u.branchName || 'All Branches'}</td>
                            <td><code className="adm-id-code">{u.academyId}</code></td>
                            <td>
                              <span className={`adm-status st-${u.status}`}>{u.status}</span>
                            </td>
                            <td>{u.lastLoginAt ? formatRelative(u.lastLoginAt) : 'Never'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {['attendance', 'fees', 'awards'].includes(activeTab) && (
                <div className="adm-phase-placeholder">
                  <span className="adm-status st-pending_approval">Phase 2 Roadmap Module</span>
                  <h2>
                    {activeTab === 'attendance'
                      ? 'Attendance Tracker'
                      : activeTab === 'fees'
                        ? 'Fees & Payments Ledger'
                        : 'Awards & Performances'}
                  </h2>
                  <p>
                    Your Phase 1 user accounts, branch assignments, and unique IDs (`RRA2026...`) are ready in PostgreSQL.
                    This module will connect to those student and master records in Phase 2.
                  </p>
                </div>
              )}

              {activeTab === 'settings' && (
                <div>
                  <div className="adm-panel-head">
                    <h2>System Settings &amp; Branch Codes</h2>
                  </div>
                  <div className="adm-settings-box">
                    <p><strong>Signed in as:</strong> {currentUser?.fullName} ({currentUser?.academyId})</p>
                    <p><strong>Role:</strong> {currentUser?.role}</p>
                    <p><strong>Seeded Branches &amp; Atomic ID Prefixes:</strong></p>
                    <div className="adm-branch-code-list">
                      {(dashboard?.branches || []).map((b) => (
                        <div className="adm-branch-chip" key={b.id}>
                          <strong>{b.name}</strong>
                          <span>Base Code: {b.baseCode}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT RAIL */}
            <aside className="adm-rail">
              <div className="adm-rail-card">
                <h3>Quick Actions</h3>
                <div className="adm-quick-list">
                  {isSuperAdmin && (
                    <>
                      <button type="button" onClick={() => openAddAdmin('branch_admin')}>
                        <span>+</span> Add Branch Admin
                      </button>
                      <button type="button" onClick={() => openAddAdmin('super_admin')}>
                        <span>+</span> Add Super Admin
                      </button>
                    </>
                  )}
                  <button type="button" onClick={exportCsv}>
                    <span>↓</span> Export Registration Report
                  </button>
                </div>
              </div>

              <div className="adm-rail-card">
                <h3>Master Staff Breakdown</h3>
                {(dashboard?.staffBreakdown || []).length === 0 ? (
                  <p className="adm-rail-muted">No masters registered yet.</p>
                ) : (
                  <ul className="adm-breakdown-list">
                    {dashboard.staffBreakdown.map((item) => (
                      <li key={item.specialization}>
                        <span>{item.specialization}</span>
                        <strong>{item.count}</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="adm-rail-card">
                <h3>Recent Logins</h3>
                {(dashboard?.recentLogins || []).length === 0 ? (
                  <p className="adm-rail-muted">No recent login activity recorded yet.</p>
                ) : (
                  <ul className="adm-login-list">
                    {dashboard.recentLogins.map((l) => (
                      <li key={l.id}>
                        <div className="adm-login-dot" />
                        <div>
                          <strong>
                            {l.fullName} ({l.branchName || 'Central'})
                          </strong>
                          <small>
                            {l.academyId} · {formatRelative(l.lastLoginAt)}
                          </small>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </aside>
          </div>
        </main>
      </div>

      {/* APPLICANT REVIEW & APPROVAL MODAL */}
      {reviewUser && (
        <div className="adm-modal-backdrop" onClick={() => setReviewUser(null)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head">
              <h3>Review Applicant</h3>
              <button type="button" onClick={() => setReviewUser(null)} aria-label="Close">×</button>
            </div>
            <div className="adm-review-body">
              {reviewUser.photoUrl ? (
                <img src={reviewUser.photoUrl} alt={reviewUser.fullName} className="adm-review-photo" />
              ) : (
                <div className="adm-review-photo placeholder">
                  {(reviewUser.fullName || 'U')[0].toUpperCase()}
                </div>
              )}
              <div>
                <h4>{reviewUser.fullName}</h4>
                <p><strong>Academy ID:</strong> <code>{reviewUser.academyId}</code></p>
                <p><strong>Role:</strong> {reviewUser.role === 'master' ? 'Master (Instructor)' : 'Student / Parent'}</p>
                <p><strong>Branch:</strong> {reviewUser.branchName} ({reviewUser.branchCode})</p>
                <p><strong>Mobile:</strong> {reviewUser.mobileNumber}</p>
                {reviewUser.email && <p><strong>Email:</strong> {reviewUser.email}</p>}
                {reviewUser.guardianName && (
                  <p>
                    <strong>Guardian:</strong> {reviewUser.guardianName}
                    {reviewUser.guardianRel ? ` (${reviewUser.guardianRel})` : ''}
                  </p>
                )}
                {reviewUser.specialization && (
                  <p><strong>Specialization:</strong> {reviewUser.specialization}</p>
                )}
              </div>
            </div>
            <div className="adm-modal-actions">
              <button
                type="button"
                className="adm-btn-light"
                disabled={busyId === reviewUser.id}
                onClick={() => handleStatusChange(reviewUser.id, 'inactive')}
              >
                Reject
              </button>
              <button
                type="button"
                className="adm-btn-gold"
                disabled={busyId === reviewUser.id}
                onClick={() => handleStatusChange(reviewUser.id, 'active')}
              >
                {busyId === reviewUser.id ? 'Updating...' : 'Confirm & Approve'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD ADMIN MODAL */}
      {adminModalRole && (
        <div className="adm-modal-backdrop" onClick={() => setAdminModalRole(null)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head">
              <h3>{adminModalRole === 'super_admin' ? 'Add Super Admin' : 'Add Branch Admin'}</h3>
              <button type="button" onClick={() => setAdminModalRole(null)} aria-label="Close">×</button>
            </div>
            <form onSubmit={handleCreateAdmin} className="adm-modal-form" noValidate>
              {adminForm.role === 'branch_admin' && (
                <label>
                  <span>Assigned Branch *</span>
                  <select
                    value={adminForm.branch_id}
                    onChange={(e) => setAdminForm((f) => ({ ...f, branch_id: e.target.value }))}
                  >
                    <option value="">Select Branch</option>
                    {(dashboard?.branches || []).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} (Code {b.baseCode})
                      </option>
                    ))}
                  </select>
                  {adminErrors.branch_id && <small className="adm-field-err">{adminErrors.branch_id}</small>}
                </label>
              )}

              <label>
                <span>Full Name *</span>
                <input
                  value={adminForm.full_name}
                  onChange={(e) => setAdminForm((f) => ({ ...f, full_name: e.target.value }))}
                  placeholder="Enter full name"
                />
                {adminErrors.full_name && <small className="adm-field-err">{adminErrors.full_name}</small>}
              </label>

              <label>
                <span>Mobile Number *</span>
                <input
                  value={adminForm.mobile_number}
                  onChange={(e) => setAdminForm((f) => ({ ...f, mobile_number: e.target.value }))}
                  placeholder="10-digit mobile number"
                  maxLength={10}
                />
                {adminErrors.mobile_number && <small className="adm-field-err">{adminErrors.mobile_number}</small>}
              </label>

              <label>
                <span>Email</span>
                <input
                  type="email"
                  value={adminForm.email}
                  onChange={(e) => setAdminForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="admin@example.com"
                />
                {adminErrors.email && <small className="adm-field-err">{adminErrors.email}</small>}
              </label>

              <label>
                <span>Password *</span>
                <input
                  type="password"
                  value={adminForm.password}
                  onChange={(e) => setAdminForm((f) => ({ ...f, password: e.target.value }))}
                  placeholder="Minimum 6 characters"
                />
                {adminErrors.password && <small className="adm-field-err">{adminErrors.password}</small>}
              </label>

              {adminSubmitError && <div className="adm-error-banner">{adminSubmitError}</div>}

              <div className="adm-modal-actions">
                <button type="button" className="adm-btn-light" onClick={() => setAdminModalRole(null)}>
                  Cancel
                </button>
                <button type="submit" className="adm-btn-gold" disabled={adminSubmitting}>
                  {adminSubmitting ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
