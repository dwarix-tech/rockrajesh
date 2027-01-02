import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  apiFetch,
  clearSession,
  fetchCurrentUser,
  getStoredUser,
  logoutSession,
} from '../api/client.js';
import { site } from '../data/siteData.js';
import { BLOOD_GROUP_OPTIONS, COURSE_OPTIONS, SPECIALIZATION_GROUPS } from '../data/specializations.js';
import { usePageTitle } from '../hooks.js';
import Icon from '../components/Icon.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import ProgressCardModal from '../components/ProgressCardModal.jsx';
import StudentProfileInspector from '../components/StudentProfileInspector.jsx';
import CoursePickerGrid from '../components/CoursePickerGrid.jsx';
import { matchesAdminSearch } from '../utils/searchFilter.js';
import { defaultCompetitionStats } from '../utils/awardsSummary.js';

const emptyAdminForm = {
  role: 'branch_admin',
  branch_id: '',
  full_name: '',
  mobile_number: '',
  email: '',
  password: '',
};

const emptyDirectMaster = {
  branch_id: '',
  full_name: '',
  mobile_number: '',
  email: '',
  blood_group: '',
  password: '',
  specialization: '',
  monthly_salary: '',
  joining_date: new Date().toISOString().slice(0, 10),
};

const emptyDirectStudent = {
  branch_id: '',
  full_name: '',
  mobile_number: '',
  email: '',
  blood_group: '',
  password: '',
  guardian_name: '',
  guardian_rel: 'Father',
  joining_date: new Date().toISOString().slice(0, 10),
  courses: ['Kuchipudi'],
  custom_monthly_fee: '',
  sibling_concession: '0',
  initial_advance_paid: true,
  payment_method: 'Cash',
};

function PersonSearchPicker({
  people = [],
  value,
  onChange,
  label = 'Student *',
  placeholder = 'Search student by name, Academy ID, mobile, or branch...',
  emptyText = 'No matching students found.',
  ariaLabel = 'Search students',
}) {
  const [query, setQuery] = useState('');

  const selected = useMemo(
    () => people.find((u) => String(u.id) === String(value)) || null,
    [people, value]
  );

  const { visible, totalMatches } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = !q
      ? people
      : people.filter((u) =>
          `${u.fullName || ''} ${u.academyId || ''} ${u.mobileNumber || ''} ${u.branchName || ''}`
            .toLowerCase()
            .includes(q)
        );
    return { visible: list.slice(0, 30), totalMatches: list.length };
  }, [people, query]);

  return (
    <div className="adm-recipient-picker">
      <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#334155' }}>
        {label}
      </span>
      {selected ? (
        <div className="adm-recipient-chip">
          <span>
            <strong>{selected.fullName}</strong> ({selected.academyId})
            {selected.branchName ? ` · ${selected.branchName}` : ''}
            {selected.mobileNumber ? ` · ${selected.mobileNumber}` : ''}
          </span>
          <button
            type="button"
            onClick={() => {
              onChange('');
              setQuery('');
            }}
          >
            Change
          </button>
        </div>
      ) : (
        <>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            autoFocus
          />
          <div className="adm-recipient-results" role="listbox" aria-label={ariaLabel}>
            {visible.length === 0 ? (
              <div style={{ padding: '10px 12px', fontSize: '0.82rem', color: '#64748b' }}>
                {emptyText}
              </div>
            ) : (
              visible.map((u) => (
                <button
                  type="button"
                  key={u.id}
                  className="adm-recipient-item"
                  onClick={() => {
                    onChange(String(u.id));
                    setQuery('');
                  }}
                >
                  <span>
                    <strong>{u.fullName}</strong> <small>({u.academyId})</small>
                  </span>
                  <small>
                    {u.branchName || 'Branch'}
                    {u.mobileNumber ? ` · ${u.mobileNumber}` : ''}
                  </small>
                </button>
              ))
            )}
          </div>
          {totalMatches > visible.length && (
            <small style={{ color: '#64748b', fontSize: '0.73rem' }}>
              Showing top {visible.length} of {totalMatches.toLocaleString('en-IN')} students — type name, ID, or mobile to filter.
            </small>
          )}
        </>
      )}
    </div>
  );
}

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
  return `"${String(val ?? '').replace(/"/g, '""')}"`;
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
  const [toastMsg, setToastMsg] = useState({ text: '', whatsappUrl: '' });
  const [busyId, setBusyId] = useState(null);
  const [progressStudentId, setProgressStudentId] = useState(null);

  // Module 1: Review & Approve state
  const [reviewUser, setReviewUser] = useState(null);
  const [approveForm, setApproveForm] = useState({
    joining_date: new Date().toISOString().slice(0, 10),
    courses: ['Kuchipudi'],
    custom_monthly_fee: '',
    fee_after_concession: '',
    sibling_concession: '0',
    concession_notes: '',
    initial_advance_paid: false,
    advance_paid: 'no',
    advance_amount: '',
    advance_paid_at: new Date().toISOString().slice(0, 10),
    previous_pending_amount: '',
    previous_pending_notes: '',
    payment_method: 'Cash',
  });

  // Module 1: Direct Entry & Re-Enrollment
  const [directModalOpen, setDirectModalOpen] = useState(false);
  const [directForm, setDirectForm] = useState(emptyDirectStudent);
  const [directPhoto, setDirectPhoto] = useState(null);
  const [directPhotoFile, setDirectPhotoFile] = useState(null);
  const [directErr, setDirectErr] = useState('');
  const [directBusy, setDirectBusy] = useState(false);

  const [directMasterModalOpen, setDirectMasterModalOpen] = useState(false);
  const [directMasterForm, setDirectMasterForm] = useState(emptyDirectMaster);
  const [directMasterPhoto, setDirectMasterPhoto] = useState(null);
  const [directMasterPhotoFile, setDirectMasterPhotoFile] = useState(null);
  const [directMasterErr, setDirectMasterErr] = useState('');
  const [directMasterBusy, setDirectMasterBusy] = useState(false);

  // Full Student & Master Profile Edit Modals (Super Admin)
  const [editStudentForm, setEditStudentForm] = useState(null);
  const [editStudentErr, setEditStudentErr] = useState('');
  const [editStudentBusy, setEditStudentBusy] = useState(false);

  const [editMasterForm, setEditMasterForm] = useState(null);
  const [editMasterErr, setEditMasterErr] = useState('');
  const [editMasterBusy, setEditMasterBusy] = useState(false);

  const [reEnrollModalOpen, setReEnrollModalOpen] = useState(false);
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResults, setLookupResults] = useState([]);
  const [reEnrollCourses, setReEnrollCourses] = useState(['Western Dance']);
  const [lookupBusy, setLookupBusy] = useState(false);

  // Module 2: Fees & Ledger
  const [feeData, setFeeData] = useState(null);
  const [feeFilter, setFeeFilter] = useState('all');
  const [paymentModal, setPaymentModal] = useState(null);
  const [paymentErr, setPaymentErr] = useState('');
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [syncingCycles, setSyncingCycles] = useState(false);
  const [feeSearch, setFeeSearch] = useState('');
  const [feeBranchFilter, setFeeBranchFilter] = useState('');
  const [feeMonth, setFeeMonth] = useState('');
  const [directPayModalOpen, setDirectPayModalOpen] = useState(false);
  const [directPayErr, setDirectPayErr] = useState('');
  const [directPayBusy, setDirectPayBusy] = useState(false);
  const [directPayForm, setDirectPayForm] = useState({
    studentUserId: '',
    bucket: 'monthly',
    periodLabel: '',
    totalAmount: '2000',
    amountPaid: '2000',
    paymentMethod: 'PhonePe',
    notes: '',
  });
  const [extraModalOpen, setExtraModalOpen] = useState(false);
  const [extraForm, setExtraForm] = useState({
    studentUserId: '',
    bucket: 'uniform',
    periodLabel: 'Academy Uniform Set',
    amountDue: '800',
  });
  const [olderFeeModalOpen, setOlderFeeModalOpen] = useState(false);
  const [olderFeeBusy, setOlderFeeBusy] = useState(false);
  const [olderFeeErr, setOlderFeeErr] = useState('');
  const [olderFeeForm, setOlderFeeForm] = useState({
    studentUserId: '',
    bucket: 'monthly',
    periodLabel: '',
    billingCycleDate: new Date().toISOString().slice(0, 10),
    amountDue: '1500',
    status: 'pending',
    amountPaid: '',
    paymentMethod: 'Cash',
    paidAt: new Date().toISOString().slice(0, 10),
    notes: '',
  });
  const [partialModalOpen, setPartialModalOpen] = useState(false);
  const [partialBusy, setPartialBusy] = useState(false);
  const [partialErr, setPartialErr] = useState('');
  const [partialForm, setPartialForm] = useState({
    studentUserId: '',
    amountPaid: '',
    paymentMethod: 'Cash',
    paidAt: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  // Module 3: Batches & Attendance
  const [batches, setBatches] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [attSubTab, setAttSubTab] = useState('students');
  const [attBranchTab, setAttBranchTab] = useState('');
  const [attCourseFilter, setAttCourseFilter] = useState('');
  const [attDateFilter, setAttDateFilter] = useState('');
  const [attStudentReport, setAttStudentReport] = useState({ records: [], summary: { total: 0, present: 0, absent: 0, excused: 0, ratePct: 0 } });
  const [attMasterReport, setAttMasterReport] = useState({ records: [], summary: { totalShifts: 0, activeNow: 0, completedCount: 0, totalMinutes: 0 } });
  const [attReportLoading, setAttReportLoading] = useState(false);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchForm, setBatchForm] = useState({
    branchId: '',
    name: '',
    courseName: 'Kuchipudi',
    masterUserId: '',
    scheduleDays: 'Mon, Wed, Fri',
    startTime: '05:00 PM',
    endTime: '06:00 PM',
    studentIds: [],
  });

  // Module 4: Salary & Awards
  const [salaryTarget, setSalaryTarget] = useState(null);
  const [salaryInput, setSalaryInput] = useState('');
  const [awardModalOpen, setAwardModalOpen] = useState(false);
  const [awardRecipientSearch, setAwardRecipientSearch] = useState('');
  const [awardForm, setAwardForm] = useState({
    recipientType: 'student',
    userId: '',
    title: '',
    category: 'first_prize',
    eventName: '',
    awardDate: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  // Module 5: WhatsApp Reminders drawer
  const [waModalOpen, setWaModalOpen] = useState(false);
  const [waMode, setWaMode] = useState('pending_fees');
  const [waCustomText, setWaCustomText] = useState('');
  const [waLinks, setWaLinks] = useState([]);
  const [waBusy, setWaBusy] = useState(false);

  // Provision Admin Modal
  const [adminModalRole, setAdminModalRole] = useState(null);
  const [adminForm, setAdminForm] = useState(emptyAdminForm);
  const [adminErrors, setAdminErrors] = useState({});
  const [adminSubmitError, setAdminSubmitError] = useState('');
  const [adminSubmitting, setAdminSubmitting] = useState(false);

  // Student Profile Inspector & Instant Search
  const searchBoxRef = useRef(null);
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [studentProfileData, setStudentProfileData] = useState(null);
  const [studentProfileLoading, setStudentProfileLoading] = useState(false);
  const [studentProfileError, setStudentProfileError] = useState('');

  const isSuperAdmin = currentUser?.role === 'super_admin';

  const loadStudentProfile = useCallback(async (studentId) => {
    if (!studentId) return;
    setSelectedStudentId(studentId);
    setSearchDropdownOpen(false);
    setMobileNavOpen(false);
    setStudentProfileLoading(true);
    setStudentProfileError('');
    try {
      const profilePayload = await apiFetch(`/api/admin/students/${studentId}/profile`);
      setStudentProfileData(profilePayload);
    } catch (err) {
      setStudentProfileError(err.message || 'Could not load student profile');
      setStudentProfileData(null);
    } finally {
      setStudentProfileLoading(false);
    }
  }, []);

  const clearSelectedStudent = useCallback(() => {
    setSelectedStudentId(null);
    setStudentProfileData(null);
    setStudentProfileError('');
  }, []);

  useEffect(() => {
    const q = search.trim();
    if (!q || authChecking) {
      setSearchResults([]);
      setSearchLoading(false);
      return undefined;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const qs = new URLSearchParams({ q });
        if (isSuperAdmin && selectedBranchId) qs.set('branchId', selectedBranchId);
        const res = await apiFetch(`/api/admin/students/search?${qs.toString()}`);
        if (active) setSearchResults(res.students || []);
      } catch {
        if (active) setSearchResults([]);
      } finally {
        if (active) setSearchLoading(false);
      }
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, selectedBranchId, isSuperAdmin, authChecking]);

  useEffect(() => {
    const onDocMouseDown = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setSearchDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, []);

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
      const [dashRes, feesRes, batchRes, attRes] = await Promise.all([
        apiFetch(`/api/admin/dashboard${qs}`),
        apiFetch(`/api/admin/fees${qs}`),
        apiFetch(`/api/admin/batches${qs}`),
        apiFetch(`/api/admin/attendance${qs}`),
      ]);
      setDashboard(dashRes);
      setFeeData(feesRes);
      setBatches(batchRes.batches || []);
      setAttendanceRecords(attRes.records || []);
      // Default Attendance Tracker branch tab to Bhimadolu (base_code 1000) for Super Admin, else Branch Admin's own branch
      setAttBranchTab((prev) => {
        if (prev !== '') return prev;
        if (currentUser?.role === 'branch_admin' && currentUser?.branchId) {
          return String(currentUser.branchId);
        }
        const bhim = (dashRes?.branches || []).find((b) => String(b.name).toLowerCase() === 'bhimadolu');
        return bhim ? String(bhim.id) : '';
      });
    } catch (err) {
      setDataError(err.message || 'Could not load dashboard data.');
    } finally {
      setLoadingData(false);
    }
  }, [selectedBranchId, currentUser]);

  const loadAttendanceReports = useCallback(async () => {
    if (authChecking || !currentUser || activeTab !== 'attendance') return;
    setAttReportLoading(true);
    try {
      const effectiveBranch = isSuperAdmin
        ? (attBranchTab === 'ALL' ? '' : attBranchTab)
        : String(currentUser.branchId || '');
      const stuQs = new URLSearchParams();
      if (effectiveBranch) stuQs.set('branchId', effectiveBranch);
      if (attCourseFilter) stuQs.set('course', attCourseFilter);
      if (attDateFilter) stuQs.set('date', attDateFilter);
      if (search.trim()) stuQs.set('q', search.trim());

      const mQs = new URLSearchParams();
      if (effectiveBranch) mQs.set('branchId', effectiveBranch);
      if (attDateFilter) mQs.set('date', attDateFilter);
      if (search.trim()) mQs.set('q', search.trim());

      const [stuRes, mRes] = await Promise.all([
        apiFetch(`/api/admin/attendance/students?${stuQs.toString()}`),
        apiFetch(`/api/admin/attendance/masters?${mQs.toString()}`),
      ]);
      setAttStudentReport(stuRes);
      setAttMasterReport(mRes);
    } catch (err) {
      setDataError(err.message || 'Could not load branch attendance report');
    } finally {
      setAttReportLoading(false);
    }
  }, [authChecking, currentUser, activeTab, isSuperAdmin, attBranchTab, attCourseFilter, attDateFilter, search]);

  useEffect(() => {
    loadAttendanceReports();
  }, [loadAttendanceReports]);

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

  const openReviewModal = (row) => {
    const defaultFee = row.branchCode === 1000 || row.branchCode === 2000 ? '1500' : '1200';
    const actualFee = row.feePlan?.monthlyAmount ? String(row.feePlan.monthlyAmount) : defaultFee;
    const concession = row.feePlan?.siblingConcession ? Number(row.feePlan.siblingConcession) : 0;
    const afterConcession = String(Math.max(0, Number(actualFee) - concession));
    const todayIso = new Date().toISOString().slice(0, 10);
    setReviewUser(row);
    setApproveForm({
      joining_date: todayIso,
      courses: row.enrollments?.length ? row.enrollments.map((e) => e.courseName) : ['Kuchipudi'],
      custom_monthly_fee: actualFee,
      fee_after_concession: afterConcession,
      sibling_concession: String(concession),
      concession_notes: '',
      initial_advance_paid: false,
      advance_paid: 'no',
      advance_amount: '',
      advance_paid_at: todayIso,
      previous_pending_amount: '',
      previous_pending_notes: '',
      payment_method: 'Cash',
    });
  };

  const toggleCourseIn = (setter, key, course) => {
    setter((prev) => {
      const list = prev[key] || [];
      return {
        ...prev,
        [key]: list.includes(course) ? list.filter((c) => c !== course) : [...list, course],
      };
    });
  };

  const handleStatusChange = async (userId, nextStatus, extraBody = {}) => {
    setBusyId(userId);
    setDataError('');
    setToastMsg({ text: '', whatsappUrl: '' });
    try {
      const res = await apiFetch(`/api/admin/users/${userId}/status`, {
        method: 'PATCH',
        body: { status: nextStatus, ...extraBody },
      });
      setReviewUser(null);
      if (res.whatsappUrl) {
        setToastMsg({
          text: `${res.user?.fullName || 'Account'} updated to ${nextStatus}.`,
          whatsappUrl: res.whatsappUrl,
        });
      }
      await loadDashboard();
    } catch (err) {
      setDataError(err.message || 'Could not update status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDirectPhotoPick = (setPreview, setFile) => (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setFile(file);
    const reader = new FileReader();
    reader.onload = () => setPreview(reader.result);
    reader.readAsDataURL(file);
  };

  const handleCreateDirectStudent = async (e) => {
    e.preventDefault();
    setDirectErr('');
    setDirectBusy(true);
    try {
      const payload = new FormData();
      payload.append('branch_id', String(directForm.branch_id || selectedBranchId || dashboard?.branches?.[0]?.id || ''));
      payload.append('full_name', directForm.full_name.trim());
      payload.append('mobile_number', directForm.mobile_number.trim());
      payload.append('password', directForm.password);
      if (directForm.email.trim()) payload.append('email', directForm.email.trim());
      if (directForm.blood_group) payload.append('blood_group', directForm.blood_group);
      if (directForm.guardian_name.trim()) payload.append('guardian_name', directForm.guardian_name.trim());
      if (directForm.guardian_rel) payload.append('guardian_rel', directForm.guardian_rel);
      if (directForm.joining_date) payload.append('joining_date', directForm.joining_date);
      payload.append('courses', (directForm.courses || []).join(','));
      if (directForm.custom_monthly_fee !== '') payload.append('custom_monthly_fee', directForm.custom_monthly_fee);
      const selectedBranchObjForFee = (dashboard?.branches || []).find(
        (b) => String(b.id) === String(directForm.branch_id || selectedBranchId || '')
      );
      const branchDefaultFee =
        selectedBranchObjForFee?.base_code === 1000 || selectedBranchObjForFee?.base_code === 2000 ? 1500 : 1200;
      const actualFee =
        directForm.custom_monthly_fee !== '' ? Number(directForm.custom_monthly_fee) : branchDefaultFee;
      const afterFee =
        directForm.fee_after_concession !== undefined && directForm.fee_after_concession !== ''
          ? Number(directForm.fee_after_concession)
          : actualFee;
      const computedConcession = Math.max(0, actualFee - afterFee);
      payload.append('sibling_concession', String(computedConcession));
      const hasAdv = directForm.advance_paid === 'yes' && Number(directForm.advance_amount) > 0;
      payload.append('initial_advance_paid', hasAdv ? 'true' : 'false');
      if (hasAdv) payload.append('advance_amount', directForm.advance_amount);
      if (hasAdv && directForm.advance_paid_at) payload.append('advance_paid_at', directForm.advance_paid_at);
      if (directForm.previous_pending_amount) payload.append('previous_pending_amount', directForm.previous_pending_amount);
      if (directForm.previous_pending_notes?.trim()) payload.append('previous_pending_notes', directForm.previous_pending_notes.trim());
      payload.append('payment_method', directForm.payment_method || 'Cash');
      if (directPhotoFile) payload.append('photo', directPhotoFile);

      const res = await apiFetch('/api/admin/students/direct', {
        method: 'POST',
        body: payload,
      });
      setDirectModalOpen(false);
      setDirectForm(emptyDirectStudent);
      setDirectPhoto(null);
      setDirectPhotoFile(null);
      setToastMsg({
        text: `Enrolled ${res.user?.fullName} (${res.user?.academyId}).`,
        whatsappUrl: res.whatsappUrl || '',
      });
      await loadDashboard();
    } catch (err) {
      setDirectErr(err.message || 'Could not create student');
    } finally {
      setDirectBusy(false);
    }
  };

  const handleCreateDirectMaster = async (e) => {
    e.preventDefault();
    setDirectMasterErr('');
    setDirectMasterBusy(true);
    try {
      const payload = new FormData();
      payload.append('branch_id', String(directMasterForm.branch_id || selectedBranchId || dashboard?.branches?.[0]?.id || ''));
      payload.append('full_name', directMasterForm.full_name.trim());
      payload.append('mobile_number', directMasterForm.mobile_number.trim());
      payload.append('password', directMasterForm.password);
      if (directMasterForm.email.trim()) payload.append('email', directMasterForm.email.trim());
      if (directMasterForm.blood_group) payload.append('blood_group', directMasterForm.blood_group);
      if (directMasterForm.specialization) payload.append('specialization', directMasterForm.specialization);
      if (directMasterForm.monthly_salary !== '') payload.append('monthly_salary', directMasterForm.monthly_salary);
      if (directMasterForm.joining_date) payload.append('joining_date', directMasterForm.joining_date);
      if (directMasterPhotoFile) payload.append('photo', directMasterPhotoFile);

      const res = await apiFetch('/api/admin/masters/direct', {
        method: 'POST',
        body: payload,
      });
      setDirectMasterModalOpen(false);
      setDirectMasterForm(emptyDirectMaster);
      setDirectMasterPhoto(null);
      setDirectMasterPhotoFile(null);
      setToastMsg({
        text: `Direct Master created: ${res.user?.fullName} (${res.user?.academyId}).`,
        whatsappUrl: '',
      });
      await loadDashboard();
    } catch (err) {
      setDirectMasterErr(err.message || 'Could not create master account');
    } finally {
      setDirectMasterBusy(false);
    }
  };

  const openEditStudentModal = async (rowOrInspectorData) => {
    setEditStudentErr('');
    const isInspectorPayload = Boolean(rowOrInspectorData?.profile);
    const p = isInspectorPayload ? rowOrInspectorData.profile : rowOrInspectorData;
    const enrollments = isInspectorPayload
      ? rowOrInspectorData.enrollments || []
      : rowOrInspectorData.enrollments || [];
    const feePlan = isInspectorPayload ? rowOrInspectorData.fees?.plan : rowOrInspectorData.feePlan;

    const toDateVal = (val) => (val ? String(val).slice(0, 10) : '');

    setEditStudentForm({
      id: p.id,
      academyId: p.academyId,
      branch_id: String(p.branchId || ''),
      status: p.status || 'active',
      full_name: p.fullName || '',
      mobile_number: p.mobileNumber || '',
      email: p.email || '',
      blood_group: p.bloodGroup || '',
      gender: p.gender || '',
      date_of_birth: toDateVal(p.dateOfBirth),
      guardian_name: p.guardianName || '',
      guardian_rel: p.guardianRel || '',
      alt_mobile: p.altMobile || '',
      address: p.address || '',
      joining_date: toDateVal(p.joiningDate),
      courses: enrollments.filter((e) => e.status !== 'dropped').map((e) => e.courseName),
      monthly_amount: feePlan?.monthlyAmount != null ? String(feePlan.monthlyAmount) : '',
      fee_after_concession:
        feePlan?.monthlyAmount != null
          ? String(Math.max(0, Number(feePlan.monthlyAmount) - Number(feePlan.siblingConcession || 0)))
          : '',
      sibling_concession: feePlan?.siblingConcession != null ? String(feePlan.siblingConcession) : '0',
      cycle_day: feePlan?.cycleDay != null ? String(feePlan.cycleDay) : '1',
      concession_notes: feePlan?.concessionNotes || '',
      existingAwards: isInspectorPayload ? rowOrInspectorData.awards || [] : [],
      competitionStats: defaultCompetitionStats(
        isInspectorPayload ? rowOrInspectorData.competitionStats || [] : []
      ),
      compChecklistOpen: false,
      newAwards: [],
      password: '',
    });

    if (!isInspectorPayload && p.id) {
      try {
        const full = await apiFetch(`/api/admin/students/${p.id}/profile`);
        const fp = full.profile;
        const plan = full.fees?.plan;
        setEditStudentForm((prev) =>
          prev && prev.id === p.id
            ? {
                ...prev,
                blood_group: fp.bloodGroup || prev.blood_group || '',
                gender: fp.gender || '',
                date_of_birth: toDateVal(fp.dateOfBirth),
                guardian_name: fp.guardianName || '',
                guardian_rel: fp.guardianRel || '',
                alt_mobile: fp.altMobile || '',
                address: fp.address || '',
                joining_date: toDateVal(fp.joiningDate),
                courses: (full.enrollments || []).filter((e) => e.status !== 'dropped').map((e) => e.courseName),
                monthly_amount: plan?.monthlyAmount != null ? String(plan.monthlyAmount) : prev.monthly_amount,
                fee_after_concession:
                  plan?.monthlyAmount != null
                    ? String(Math.max(0, Number(plan.monthlyAmount) - Number(plan.siblingConcession || 0)))
                    : prev.fee_after_concession,
                sibling_concession: plan?.siblingConcession != null ? String(plan.siblingConcession) : prev.sibling_concession,
                cycle_day: plan?.cycleDay != null ? String(plan.cycleDay) : prev.cycle_day,
                concession_notes: plan?.concessionNotes || '',
                existingAwards: full.awards || [],
                competitionStats: defaultCompetitionStats(full.competitionStats || []),
              }
            : prev
        );
      } catch {
        // Keep initial pre-filled values if profile fetch fails
      }
    }
  };

  const addEditStudentAwardRow = () => {
    setEditStudentForm((prev) =>
      prev
        ? {
            ...prev,
            newAwards: [
              ...(prev.newAwards || []),
              {
                title: '',
                category: 'first_prize',
                eventName: '',
                awardDate: new Date().toISOString().slice(0, 10),
                notes: '',
              },
            ],
          }
        : prev
    );
  };

  const updateEditStudentAwardRow = (index, key, value) => {
    setEditStudentForm((prev) => {
      if (!prev) return prev;
      const next = [...(prev.newAwards || [])];
      next[index] = { ...next[index], [key]: value };
      return { ...prev, newAwards: next };
    });
  };

  const removeEditStudentAwardRow = (index) => {
    setEditStudentForm((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        newAwards: (prev.newAwards || []).filter((_, i) => i !== index),
      };
    });
  };

  const handleSaveStudentEdit = async (e) => {
    e.preventDefault();
    if (!editStudentForm) return;
    setEditStudentErr('');
    const pendingAwards = editStudentForm.newAwards || [];
    if (pendingAwards.some((a) => !String(a.title || '').trim())) {
      setEditStudentErr('Please enter an Award Title for each added award (or remove blank rows).');
      return;
    }
    setEditStudentBusy(true);
    try {
      const actualMonthly = Number(editStudentForm.monthly_amount || 0);
      const afterConcession =
        editStudentForm.fee_after_concession !== undefined && editStudentForm.fee_after_concession !== ''
          ? Number(editStudentForm.fee_after_concession)
          : actualMonthly;
      const computedConcession = actualMonthly > 0 ? Math.max(0, actualMonthly - afterConcession) : 0;
      const payload = {
        ...editStudentForm,
        sibling_concession: String(computedConcession),
        competition_stats: editStudentForm.competitionStats || [],
        newAwards: pendingAwards,
      };
      delete payload.existingAwards;
      delete payload.competitionStats;
      delete payload.compChecklistOpen;
      if (!payload.password) delete payload.password;
      await apiFetch(`/api/admin/students/${editStudentForm.id}`, {
        method: 'PUT',
        body: payload,
      });
      const editedId = editStudentForm.id;
      setEditStudentForm(null);
      setToastMsg({ text: `Updated student profile (${editStudentForm.academyId}).`, whatsappUrl: '' });
      await loadDashboard();
      if (selectedStudentId === editedId) {
        await loadStudentProfile(editedId);
      }
    } catch (err) {
      setEditStudentErr(err.message || 'Could not update student profile');
    } finally {
      setEditStudentBusy(false);
    }
  };

  const openEditMasterModal = (row) => {
    setEditMasterErr('');
    setEditMasterForm({
      id: row.id,
      academyId: row.academyId,
      branch_id: String(row.branchId || ''),
      status: row.status || 'active',
      full_name: row.fullName || '',
      mobile_number: row.mobileNumber || '',
      email: row.email || '',
      blood_group: row.bloodGroup || '',
      specialization: row.specialization || '',
      monthly_salary: row.monthlySalary != null ? String(row.monthlySalary) : '',
      joining_date: row.joiningDate ? String(row.joiningDate).slice(0, 10) : '',
      password: '',
    });
  };

  const handleSaveMasterEdit = async (e) => {
    e.preventDefault();
    if (!editMasterForm) return;
    setEditMasterErr('');
    setEditMasterBusy(true);
    try {
      const payload = {
        branchId: Number(editMasterForm.branch_id),
        status: editMasterForm.status,
        fullName: editMasterForm.full_name,
        mobileNumber: editMasterForm.mobile_number,
        email: editMasterForm.email,
        bloodGroup: editMasterForm.blood_group,
        specialization: editMasterForm.specialization,
        monthlySalary: editMasterForm.monthly_salary,
        joiningDate: editMasterForm.joining_date,
      };
      if (editMasterForm.password) payload.password = editMasterForm.password;
      await apiFetch(`/api/admin/masters/${editMasterForm.id}`, {
        method: 'PATCH',
        body: payload,
      });
      setEditMasterForm(null);
      setToastMsg({ text: `Updated master profile (${editMasterForm.academyId}).`, whatsappUrl: '' });
      await loadDashboard();
    } catch (err) {
      setEditMasterErr(err.message || 'Could not update master profile');
    } finally {
      setEditMasterBusy(false);
    }
  };

  const handleLookupStudents = async (e) => {
    e.preventDefault();
    if (!lookupQuery.trim()) return;
    setLookupBusy(true);
    try {
      const res = await apiFetch(`/api/admin/students/lookup?q=${encodeURIComponent(lookupQuery.trim())}`);
      setLookupResults(res.students || []);
    } catch (err) {
      setDataError(err.message || 'Lookup failed');
    } finally {
      setLookupBusy(false);
    }
  };

  const handleReEnroll = async (student) => {
    setBusyId(student.id);
    try {
      const res = await apiFetch(`/api/admin/students/${student.id}/re-enroll`, {
        method: 'POST',
        body: { courses: reEnrollCourses },
      });
      setReEnrollModalOpen(false);
      setToastMsg({
        text: `Re-enrolled ${res.user.fullName} under original ID ${res.user.academyId}.`,
        whatsappUrl: '',
      });
      await loadDashboard();
    } catch (err) {
      setDataError(err.message || 'Re-enrollment failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncFeeCycles = async () => {
    if (syncingCycles) return;
    setSyncingCycles(true);
    setDataError('');
    try {
      const res = await apiFetch('/api/admin/fees/sync-cycles', {
        method: 'POST',
        body: { branchId: selectedBranchId || null },
      });
      setToastMsg({
        text: `Monthly cycle check completed: ${res.createdCount} new invoice(s) generated.`,
        whatsappUrl: '',
      });
      await loadDashboard();
    } catch (err) {
      setDataError(err.message || 'Cycle sync failed');
    } finally {
      setSyncingCycles(false);
    }
  };

  const openPaymentModal = (invOrId) => {
    const inv =
      typeof invOrId === 'object' && invOrId
        ? invOrId
        : (feeData?.invoices || []).find((i) => Number(i.id) === Number(invOrId)) ||
          (studentProfileData?.fees?.invoices || []).find((i) => Number(i.id) === Number(invOrId));
    if (!inv) return;
    const due = Number(inv.amountDue || 0);
    const paid = Number(inv.amountPaid || 0);
    const remaining = Math.max(0, due - paid);
    setPaymentErr('');
    setPaymentModal({
      invoiceId: inv.id,
      studentName: inv.fullName || studentProfileData?.profile?.fullName || 'Student',
      academyId: inv.academyId || studentProfileData?.profile?.academyId || '',
      periodLabel: inv.periodLabel,
      amountDue: due,
      alreadyPaid: paid,
      remaining,
      amountPaid: String(remaining),
      paymentMethod: 'PhonePe',
      paidAt: new Date().toISOString().slice(0, 10),
      notes: '',
    });
  };

  const handleSubmitOfflinePayment = async (e) => {
    e.preventDefault();
    if (!paymentModal) return;
    setPaymentErr('');
    const amt = Number(paymentModal.amountPaid);
    if (!Number.isFinite(amt) || amt <= 0) {
      setPaymentErr('Enter a valid positive amount received.');
      return;
    }
    if (amt > paymentModal.remaining) {
      setPaymentErr(`Amount cannot exceed remaining balance (₹${paymentModal.remaining}).`);
      return;
    }
    setPaymentBusy(true);
    setBusyId(paymentModal.invoiceId);
    try {
      const res = await apiFetch(`/api/admin/fees/${paymentModal.invoiceId}/mark-received`, {
        method: 'POST',
        body: {
          amountPaid: amt,
          paymentMethod: paymentModal.paymentMethod,
          paidAt: paymentModal.paidAt || undefined,
          notes: paymentModal.notes,
        },
      });
      const bal = Number(res.remainingBalance || 0);
      setPaymentModal(null);
      setToastMsg({
        text:
          bal > 0
            ? `Partial payment ₹${amt} (${res.payment?.payment_method}) recorded · Receipt ${res.payment?.receipt_number} · Balance Due ₹${bal}`
            : `Full payment ₹${amt} (${res.payment?.payment_method}) cleared · Receipt ${res.payment?.receipt_number}`,
        whatsappUrl: res.whatsappUrl || '',
      });
      await loadDashboard();
      if (selectedStudentId) {
        await loadStudentProfile(selectedStudentId);
      }
    } catch (err) {
      setPaymentErr(err.message || 'Could not record payment');
    } finally {
      setPaymentBusy(false);
      setBusyId(null);
    }
  };

  const openOlderFeeModal = (preselectedStudentId = '') => {
    const prevMonth = new Date();
    prevMonth.setMonth(prevMonth.getMonth() - 1);
    const prevIso = prevMonth.toISOString().slice(0, 10);
    const prevLabel = `${prevMonth.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })} Monthly Fee`;
    setOlderFeeErr('');
    setOlderFeeForm({
      studentUserId: preselectedStudentId ? String(preselectedStudentId) : '',
      bucket: 'monthly',
      periodLabel: prevLabel,
      billingCycleDate: prevIso,
      amountDue: '1500',
      status: 'pending',
      amountPaid: '',
      paymentMethod: 'Cash',
      paidAt: prevIso,
      notes: '',
    });
    setOlderFeeModalOpen(true);
  };

  const handleAddOlderFee = async (e) => {
    e.preventDefault();
    setOlderFeeErr('');
    const amountDue = Number(olderFeeForm.amountDue);
    if (!olderFeeForm.studentUserId) {
      setOlderFeeErr('Please select a student.');
      return;
    }
    if (!Number.isFinite(amountDue) || amountDue <= 0) {
      setOlderFeeErr('Please enter a valid positive fee amount.');
      return;
    }
    if (olderFeeForm.status === 'partial') {
      const paid = Number(olderFeeForm.amountPaid);
      if (!Number.isFinite(paid) || paid <= 0 || paid >= amountDue) {
        setOlderFeeErr('For partial status, amount paid must be greater than 0 and less than total fee.');
        return;
      }
    }
    setOlderFeeBusy(true);
    try {
      await apiFetch('/api/admin/fees/older', {
        method: 'POST',
        body: {
          studentUserId: Number(olderFeeForm.studentUserId),
          bucket: olderFeeForm.bucket,
          periodLabel: olderFeeForm.periodLabel.trim(),
          billingCycleDate: olderFeeForm.billingCycleDate,
          amountDue,
          status: olderFeeForm.status,
          amountPaid: olderFeeForm.status === 'partial' ? Number(olderFeeForm.amountPaid) : undefined,
          paymentMethod: olderFeeForm.paymentMethod,
          paidAt: olderFeeForm.status !== 'pending' ? olderFeeForm.paidAt : undefined,
          notes: olderFeeForm.notes.trim() || undefined,
        },
      });
      setOlderFeeModalOpen(false);
      setToastMsg({
        text: `Older fee (${olderFeeForm.periodLabel}) added as ${olderFeeForm.status.toUpperCase()}.`,
        whatsappUrl: '',
      });
      await loadDashboard();
      if (selectedStudentId) {
        await loadStudentProfile(selectedStudentId);
      }
    } catch (err) {
      setOlderFeeErr(err.message || 'Could not add older fee');
    } finally {
      setOlderFeeBusy(false);
    }
  };

  const getStudentTotalPending = (studentId) => {
    if (!studentId) return 0;
    const invoices = feeData?.invoices || [];
    return invoices
      .filter(
        (inv) =>
          Number(inv.studentUserId ?? inv.student_user_id) === Number(studentId) &&
          (inv.status === 'pending' || inv.status === 'partial')
      )
      .reduce((sum, inv) => sum + Math.max(0, Number(inv.amountDue || 0) - Number(inv.amountPaid || 0)), 0);
  };

  const openPartialDeductModal = (preselectedStudentId = '') => {
    setPartialErr('');
    setPartialForm({
      studentUserId: preselectedStudentId ? String(preselectedStudentId) : '',
      amountPaid: '',
      paymentMethod: 'Cash',
      paidAt: new Date().toISOString().slice(0, 10),
      notes: '',
    });
    setPartialModalOpen(true);
  };

  const handleSubmitDeductPartial = async (e) => {
    e.preventDefault();
    setPartialErr('');
    const amt = Number(partialForm.amountPaid);
    if (!partialForm.studentUserId) {
      setPartialErr('Please select a student.');
      return;
    }
    const totalDue = getStudentTotalPending(partialForm.studentUserId);
    if (totalDue <= 0) {
      setPartialErr('This student has no pending fees to deduct from.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setPartialErr('Enter a valid positive partial amount.');
      return;
    }
    if (amt > totalDue) {
      setPartialErr(`Amount cannot exceed total pending balance (₹${totalDue.toLocaleString('en-IN')}).`);
      return;
    }
    setPartialBusy(true);
    try {
      const res = await apiFetch('/api/admin/fees/deduct-partial', {
        method: 'POST',
        body: {
          studentUserId: Number(partialForm.studentUserId),
          amountPaid: amt,
          paymentMethod: partialForm.paymentMethod,
          paidAt: partialForm.paidAt || undefined,
          notes: partialForm.notes.trim() || undefined,
        },
      });
      setPartialModalOpen(false);
      setToastMsg({
        text: `Deducted ₹${amt.toLocaleString('en-IN')} from pending fees · Remaining Pending: ₹${Number(res.remainingTotalPending || 0).toLocaleString('en-IN')}`,
        whatsappUrl: res.whatsappUrl || '',
      });
      await loadDashboard();
      if (selectedStudentId) {
        await loadStudentProfile(selectedStudentId);
      }
    } catch (err) {
      setPartialErr(err.message || 'Could not deduct partial payment');
    } finally {
      setPartialBusy(false);
    }
  };

  const openDirectOfflinePayModal = (preselectedStudentId = '') => {
    const stuId = preselectedStudentId ? String(preselectedStudentId) : '';
    const currentMonth = new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    setDirectPayErr('');
    setDirectPayForm({
      studentUserId: stuId,
      bucket: 'monthly',
      periodLabel: `${currentMonth} Monthly Fee`,
      totalAmount: '2000',
      amountPaid: '2000',
      paymentMethod: 'PhonePe',
      paidAt: new Date().toISOString().slice(0, 10),
      notes: '',
    });
    setDirectPayModalOpen(true);
  };

  const handleCreateDirectOfflinePayment = async (e) => {
    e.preventDefault();
    setDirectPayErr('');
    const paid = Number(directPayForm.amountPaid);
    const total = directPayForm.totalAmount === '' ? paid : Number(directPayForm.totalAmount);
    if (!directPayForm.studentUserId) {
      setDirectPayErr('Please select a student.');
      return;
    }
    if (!Number.isFinite(paid) || paid <= 0) {
      setDirectPayErr('Please enter a valid positive payment amount.');
      return;
    }
    if (!Number.isFinite(total) || total < paid) {
      setDirectPayErr('Total fee amount must be greater than or equal to amount paid.');
      return;
    }
    setDirectPayBusy(true);
    try {
      const res = await apiFetch('/api/admin/fees/record-offline', {
        method: 'POST',
        body: {
          studentUserId: Number(directPayForm.studentUserId),
          bucket: directPayForm.bucket,
          periodLabel: directPayForm.periodLabel,
          totalAmount: total,
          amountPaid: paid,
          paymentMethod: directPayForm.paymentMethod,
          paidAt: directPayForm.paidAt || undefined,
          notes: directPayForm.notes || undefined,
        },
      });
      setDirectPayModalOpen(false);
      const bal = Number(res.remainingBalance || 0);
      setToastMsg({
        text:
          bal > 0
            ? `Offline partial payment ₹${paid} (${res.payment?.payment_method}) recorded · Receipt ${res.payment?.receipt_number} · Balance Due ₹${bal}`
            : `Offline payment ₹${paid} (${res.payment?.payment_method}) recorded · Receipt ${res.payment?.receipt_number}`,
        whatsappUrl: res.whatsappUrl || '',
      });
      await loadDashboard();
      if (selectedStudentId) {
        await loadStudentProfile(selectedStudentId);
      }
    } catch (err) {
      setDirectPayErr(err.message || 'Could not record offline payment');
    } finally {
      setDirectPayBusy(false);
    }
  };

  const handleAddExtraFee = async (e) => {
    e.preventDefault();
    if (!extraForm.studentUserId) {
      setDataError('Please select a student before adding an extra fee.');
      return;
    }
    try {
      await apiFetch('/api/admin/fees/extra', {
        method: 'POST',
        body: {
          studentUserId: Number(extraForm.studentUserId),
          bucket: extraForm.bucket,
          periodLabel: extraForm.periodLabel,
          amountDue: Number(extraForm.amountDue),
        },
      });
      setExtraModalOpen(false);
      await loadDashboard();
    } catch (err) {
      setDataError(err.message || 'Could not add fee');
    }
  };

  const handleCreateBatch = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/batches', {
        method: 'POST',
        body: {
          ...batchForm,
          branchId: Number(batchForm.branchId || selectedBranchId || dashboard?.branches?.[0]?.id),
          masterUserId: batchForm.masterUserId ? Number(batchForm.masterUserId) : null,
        },
      });
      setBatchModalOpen(false);
      await loadDashboard();
    } catch (err) {
      setDataError(err.message || 'Could not create batch');
    }
  };

  const handleSaveSalary = async (e) => {
    e.preventDefault();
    if (!salaryTarget) return;
    try {
      await apiFetch(`/api/admin/masters/${salaryTarget.id}`, {
        method: 'PATCH',
        body: { monthlySalary: Number(salaryInput) },
      });
      setSalaryTarget(null);
      await loadDashboard();
    } catch (err) {
      setDataError(err.message || 'Could not update salary');
    }
  };

  const handleCreateAward = async (e) => {
    e.preventDefault();
    if (!awardForm.userId) {
      setDataError('Please search and select a recipient for this award.');
      return;
    }
    try {
      await apiFetch('/api/admin/awards', {
        method: 'POST',
        body: awardForm,
      });
      setAwardModalOpen(false);
      setToastMsg({ text: 'Award recorded cleanly in PostgreSQL.', whatsappUrl: '' });
      await loadDashboard();
    } catch (err) {
      setDataError(err.message || 'Could not record award');
    }
  };

  const handleGenerateWhatsApp = async (modeOverride = waMode) => {
    setWaBusy(true);
    try {
      const res = await apiFetch('/api/admin/notifications/whatsapp-reminders', {
        method: 'POST',
        body: {
          branchId: selectedBranchId || null,
          mode: modeOverride,
          customMessage: waCustomText,
        },
      });
      setWaLinks(res.notifications || []);
    } catch (err) {
      setDataError(err.message || 'Could not generate WhatsApp notifications');
    } finally {
      setWaBusy(false);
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
    if (adminForm.role === 'branch_admin' && !adminForm.branch_id) errs.branch_id = 'Select a branch';
    if (!adminForm.full_name.trim()) errs.full_name = 'Full name is required';
    if (!/^[6-9]\d{9}$/.test(adminForm.mobile_number.trim())) errs.mobile_number = 'Valid 10-digit mobile required';
    if (!adminForm.password || adminForm.password.length < 6) errs.password = 'Minimum 6 characters';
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

  const matchesSearch = useCallback((row) => matchesAdminSearch(row, search), [search]);

  const filteredRequests = useMemo(() => (dashboard?.requests || []).filter(matchesSearch), [dashboard, matchesSearch]);
  const filteredStudents = useMemo(() => (dashboard?.students || []).filter(matchesSearch), [dashboard, matchesSearch]);
  const filteredMasters = useMemo(() => (dashboard?.masters || []).filter(matchesSearch), [dashboard, matchesSearch]);
  const filteredAdmins = useMemo(() => (dashboard?.admins || []).filter(matchesSearch), [dashboard, matchesSearch]);

  const awardCandidateList = useMemo(
    () => (awardForm.recipientType === 'master' ? dashboard?.masters || [] : dashboard?.students || []),
    [awardForm.recipientType, dashboard]
  );

  const selectedAwardRecipient = useMemo(
    () => awardCandidateList.find((u) => String(u.id) === String(awardForm.userId)) || null,
    [awardCandidateList, awardForm.userId]
  );

  const filteredAwardRecipients = useMemo(() => {
    const q = awardRecipientSearch.trim().toLowerCase();
    const list = !q
      ? awardCandidateList
      : awardCandidateList.filter((u) =>
          `${u.fullName || ''} ${u.academyId || ''} ${u.mobileNumber || ''} ${u.branchName || ''} ${u.specialization || ''}`
            .toLowerCase()
            .includes(q)
        );
    return list.slice(0, 25);
  }, [awardCandidateList, awardRecipientSearch]);

  const matchesFeeFilters = useCallback(
    (item, { ignoreMonth = false } = {}) => {
      if (!matchesSearch(item)) return false;
      if (feeBranchFilter) {
        const branchObj = (dashboard?.branches || []).find((b) => String(b.id) === String(feeBranchFilter));
        const itemBranchId = item.branchId ?? item.branch_id;
        const matchesId = itemBranchId != null && String(itemBranchId) === String(feeBranchFilter);
        const matchesName =
          branchObj && String(item.branchName || '').trim().toLowerCase() === String(branchObj.name || '').trim().toLowerCase();
        if (!matchesId && !matchesName) return false;
      }
      if (!ignoreMonth && feeMonth) {
        const itemMonth = String(item.billingCycleDate || item.paidAt || '').slice(0, 7);
        if (itemMonth !== feeMonth) return false;
      }
      const q = feeSearch.trim().toLowerCase();
      if (q) {
        const hay = `${item.fullName || ''} ${item.academyId || ''} ${item.mobileNumber || ''} ${item.periodLabel || ''} ${item.branchName || ''} ${item.receiptNumber || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    },
    [matchesSearch, feeBranchFilter, feeMonth, feeSearch, dashboard]
  );

  const availableFeeMonths = useMemo(() => {
    const map = new Map();
    const nowKey = new Date().toISOString().slice(0, 7);
    const formatMonthKey = (ym) => {
      const [y, m] = ym.split('-').map(Number);
      if (!y || !m) return ym;
      return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    };
    map.set(nowKey, formatMonthKey(nowKey));
    for (const inv of feeData?.invoices || []) {
      const ym = String(inv.billingCycleDate || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym) && !map.has(ym)) {
        map.set(ym, formatMonthKey(ym));
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([key, label]) => ({ key, label }));
  }, [feeData]);

  const feeBoxStats = useMemo(() => {
    const currentMonthKey = new Date().toISOString().slice(0, 7);
    const activeMonthKey = feeMonth || currentMonthKey;
    const activeMonthLabel =
      availableFeeMonths.find((m) => m.key === activeMonthKey)?.label || activeMonthKey;

    const scopedInvoices = (feeData?.invoices || []).filter((i) => matchesFeeFilters(i, { ignoreMonth: true }));

    let totalPendingAmt = 0;
    let totalPendingCount = 0;
    let monthPendingAmt = 0;
    let monthPendingCount = 0;
    let monthReceivedAmt = 0;
    let monthReceivedCount = 0;

    for (const inv of scopedInvoices) {
      const invMonth = String(inv.billingCycleDate || '').slice(0, 7);
      const due = Number(inv.amountDue || 0);
      const paid = Number(inv.amountPaid || 0);

      if (inv.status === 'pending' || inv.status === 'partial') {
        const rem = Math.max(0, due - paid);
        totalPendingAmt += rem;
        totalPendingCount += 1;
        if (invMonth === activeMonthKey) {
          monthPendingAmt += rem;
          monthPendingCount += 1;
        }
      }

      if (invMonth === activeMonthKey) {
        if (inv.status === 'paid' || inv.status === 'advance') {
          monthReceivedAmt += paid || due;
          monthReceivedCount += 1;
        } else if (inv.status === 'partial' && paid > 0) {
          monthReceivedAmt += paid;
          monthReceivedCount += 1;
        }
      }
    }

    return {
      activeMonthKey,
      activeMonthLabel,
      monthPendingAmt,
      monthPendingCount,
      totalPendingAmt,
      totalPendingCount,
      monthReceivedAmt,
      monthReceivedCount,
    };
  }, [feeData, feeMonth, availableFeeMonths, matchesFeeFilters]);

  const filteredInvoices = useMemo(() => {
    const all = (feeData?.invoices || []).filter((i) => matchesFeeFilters(i));
    if (feeFilter === 'advance') return all.filter((i) => i.status === 'advance');
    if (feeFilter === 'paid') return all.filter((i) => i.status === 'paid' || i.status === 'advance');
    if (feeFilter === 'partial') return all.filter((i) => i.status === 'partial');
    if (feeFilter === 'pending') return all.filter((i) => i.status === 'pending' || i.status === 'partial');
    if (feeFilter === 'extra') return all.filter((i) => i.bucket === 'uniform' || i.bucket === 'extra');
    return all;
  }, [feeData, feeFilter, matchesFeeFilters]);

  const filteredFeePayments = useMemo(
    () => (feeData?.payments || []).filter((p) => matchesFeeFilters(p)),
    [feeData, matchesFeeFilters]
  );

  const exportAttendanceCsv = () => {
    if (attSubTab === 'masters') {
      const headers = ['Work Date', 'Master Name', 'Master ID', 'Branch', 'Discipline', 'Punch In', 'Punch Out', 'Duration (min)', 'Status'];
      const rows = attMasterReport.records || [];
      const lines = [
        headers.map(csvEscape).join(','),
        ...rows.map((r) => [
          formatDate(r.workDate),
          r.masterName,
          r.academyId,
          r.branchName || '',
          r.specialization || '',
          r.punchInAt ? new Date(r.punchInAt).toLocaleTimeString() : '',
          r.punchOutAt ? new Date(r.punchOutAt).toLocaleTimeString() : 'Active',
          r.totalMinutes,
          r.status,
        ].map(csvEscape).join(',')),
      ];
      const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rock-rajesh-master-attendance-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    const headers = ['Date', 'Student Name', 'Student ID', 'Branch', 'Course', 'Batch', 'Status', 'Marked By'];
    const rows = attStudentReport.records || [];
    const lines = [
      headers.map(csvEscape).join(','),
      ...rows.map((r) => [
        formatDate(r.attendanceDate),
        r.studentName,
        r.academyId,
        r.branchName || '',
        r.courseName,
        r.batchName,
        r.status,
        r.markedByName || '',
      ].map(csvEscape).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rock-rajesh-student-attendance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCsv = () => {
    const rows = [...(dashboard?.students || []), ...(dashboard?.masters || [])].filter(matchesSearch);
    const headers = ['Academy ID', 'Name', 'Role', 'Branch', 'Courses', 'Mobile', 'Status', 'Applied Date'];
    const lines = [
      headers.map(csvEscape).join(','),
      ...rows.map((r) =>
        [
          r.academyId,
          r.fullName,
          r.role,
          r.branchName || '',
          (r.enrollments || []).map((e) => e.courseName).join(' | '),
          r.mobileNumber,
          r.status,
          formatDate(r.createdAt),
        ].map(csvEscape).join(',')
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

  if (authChecking) {
    return (
      <div className="adm-loading-screen">
        <div className="adm-loading-box">Loading Admin Portal...</div>
      </div>
    );
  }

  const navTo = (tab) => {
    setSelectedStudentId(null);
    setStudentProfileData(null);
    setStudentProfileError('');
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  const selectedBranchObj = (dashboard?.branches || []).find((b) => String(b.id) === String(selectedBranchId));
  const pendingCount = dashboard?.summary?.pendingApprovals ?? 0;
  const fSum = feeData?.summary || dashboard?.feeSummary || { paidTotal: 0, advanceTotal: 0, pendingTotal: 0, paidCount: 0, pendingCount: 0 };
  const totalCollected = (fSum.paidTotal || 0) + (fSum.advanceTotal || 0);
  const collectionPct =
    totalCollected + (fSum.pendingTotal || 0) > 0
      ? Math.round((totalCollected / (totalCollected + (fSum.pendingTotal || 0))) * 100)
      : 0;

  const activeTableRows =
    activeTab === 'students' ? filteredStudents : activeTab === 'masters' ? filteredMasters : filteredRequests;

  const activeTableTitle =
    activeTab === 'students'
      ? 'Students & Parents Directory'
      : activeTab === 'masters'
        ? 'Masters (Instructors) Directory'
        : 'Pending Onboarding & Registration Requests';

  return (
    <div className="adm-shell">
      {mobileNavOpen && (
        <div className="adm-backdrop" aria-hidden="true" onClick={() => setMobileNavOpen(false)} />
      )}

      {/* LEFT SIDEBAR */}
      <aside className={`adm-sidebar ${mobileNavOpen ? 'open' : ''}`} aria-label="Admin navigation">
        <div className="adm-brand-row">
          <Link to="/" className="adm-brand">
            <img src={site.logo} alt="Rock Rajesh Academy" />
            <div>
              <strong>ROCK RAJESH ACADEMY</strong>
              <span>{isSuperAdmin ? 'Super Admin Portal' : 'Branch Admin Portal'}</span>
            </div>
          </Link>
          <button type="button" className="mob-drawer-close dark" onClick={() => setMobileNavOpen(false)} aria-label="Close admin menu">
            <Icon name="close" size={20} />
          </button>
        </div>

        <nav className="adm-nav">
          <button type="button" className={`adm-nav-item ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => navTo('dashboard')}>
            <Icon name="grid" size={16} /><span>Dashboard</span>
          </button>

          <div className="adm-nav-group">
            <button type="button" className="adm-nav-item" onClick={() => setBranchesOpen((v) => !v)}>
              <Icon name="pin" size={16} /><span>Branches</span>
              <span className={`adm-caret ${branchesOpen ? 'open' : ''}`}><Icon name="chevron" size={13} /></span>
            </button>
            {branchesOpen && (
              <div className="adm-subnav">
                {(dashboard?.branches || []).map((b) => {
                  if (!isSuperAdmin && Number(currentUser?.branchId) !== Number(b.id)) return null;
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

          <button type="button" className={`adm-nav-item ${activeTab === 'students' ? 'active' : ''}`} onClick={() => navTo('students')}>
            <Icon name="users" size={16} /><span>Students &amp; Parents</span>
          </button>
          <button type="button" className={`adm-nav-item ${activeTab === 'masters' ? 'active' : ''}`} onClick={() => navTo('masters')}>
            <Icon name="music" size={16} /><span>Masters (Instructors)</span>
          </button>
          <button type="button" className={`adm-nav-item ${activeTab === 'attendance' ? 'active' : ''}`} onClick={() => navTo('attendance')}>
            <Icon name="calendar" size={16} /><span>Attendance Tracker</span>
          </button>
          <button type="button" className={`adm-nav-item ${activeTab === 'fees' ? 'active' : ''}`} onClick={() => navTo('fees')}>
            <Icon name="award" size={16} /><span>Fees &amp; Payments</span>
            {(fSum.pendingCount || 0) > 0 && <span className="adm-pill-warn">{fSum.pendingCount} Due</span>}
          </button>
          <button type="button" className={`adm-nav-item ${activeTab === 'awards' ? 'active' : ''}`} onClick={() => navTo('awards')}>
            <Icon name="trophy" size={16} /><span>Awards &amp; Performances</span>
          </button>
          <button type="button" className={`adm-nav-item ${activeTab === 'requests' ? 'active' : ''}`} onClick={() => navTo('requests')}>
            <Icon name="check" size={16} /><span>Registration Requests</span>
            {pendingCount > 0 && <span className="adm-pill-warn">{pendingCount} Pending</span>}
          </button>
          {isSuperAdmin && (
            <button type="button" className={`adm-nav-item ${activeTab === 'branch-admins' ? 'active' : ''}`} onClick={() => navTo('branch-admins')}>
              <Icon name="shield" size={16} /><span>Branch Admins</span>
            </button>
          )}
          <button type="button" className={`adm-nav-item ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => navTo('settings')}>
            <Icon name="lock" size={16} /><span>System Settings</span>
          </button>
        </nav>

        <div className="adm-sidebar-foot">
          <Link to="/" className="adm-back-link">← Public Website</Link>
        </div>
      </aside>

      {/* MAIN COLUMN */}
      <div className="adm-main">
        <header className="adm-topbar">
          <div className="adm-top-left">
            <button type="button" className="adm-burger" onClick={() => setMobileNavOpen(true)} aria-label="Open menu">
              <Icon name="menu" size={20} />
            </button>
            <div className="adm-search" ref={searchBoxRef}>
              <Icon name="search" size={15} />
              <input
                type="search"
                value={search}
                onFocus={() => {
                  if (search.trim()) setSearchDropdownOpen(true);
                }}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearch(val);
                  setSearchDropdownOpen(Boolean(val.trim()));
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSearchDropdownOpen(false);
                  } else if (e.key === 'Enter' && searchDropdownOpen && searchResults.length > 0) {
                    e.preventDefault();
                    if (searchResults.length === 1) {
                      loadStudentProfile(searchResults[0].id);
                    } else {
                      clearSelectedStudent();
                      setSearchDropdownOpen(false);
                      setActiveTab('students');
                    }
                  }
                }}
                placeholder="Search ID, name, mobile, course (e.g. dancer bhimadolu)..."
              />

              {searchDropdownOpen && search.trim() && (
                <div className="adm-search-dropdown" role="listbox" aria-label="Matching students">
                  {searchLoading ? (
                    <div className="adm-search-empty">Searching students...</div>
                  ) : searchResults.length === 0 ? (
                    <div className="adm-search-empty">No students matched &ldquo;{search.trim()}&rdquo;</div>
                  ) : (
                    <>
                      <div className="adm-search-head">
                        <span>{searchResults.length} student{searchResults.length === 1 ? '' : 's'} found</span>
                        <button
                          type="button"
                          className="adm-search-all-btn"
                          onClick={() => {
                            clearSelectedStudent();
                            setSearchDropdownOpen(false);
                            setActiveTab('students');
                          }}
                        >
                          Show All in Students List →
                        </button>
                      </div>
                      {searchResults.map((stu) => (
                        <button
                          type="button"
                          key={stu.id}
                          className="adm-search-item"
                          onClick={() => loadStudentProfile(stu.id)}
                        >
                          {stu.photoUrl ? (
                            <img src={stu.photoUrl} alt={stu.fullName} className="adm-search-avatar" />
                          ) : (
                            <div className="adm-search-avatar placeholder">{(stu.fullName || 'S')[0].toUpperCase()}</div>
                          )}
                          <div className="adm-search-meta">
                            <strong>{stu.fullName}</strong>
                            <small>
                              <code>{stu.academyId}</code> · {stu.branchName || 'Branch'}
                              {stu.enrollments?.length
                                ? ` · ${stu.enrollments.map((e) => e.courseName).join(', ')}`
                                : ` · ${stu.mobileNumber}`}
                            </small>
                          </div>
                          <span className={`adm-status st-${stu.status}`}>
                            {stu.status === 'active' ? 'Active' : stu.status === 'pending_approval' ? 'Pending' : 'Inactive'}
                          </span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="adm-top-right">
            <select
              className="adm-branch-filter"
              value={selectedBranchId}
              disabled={!isSuperAdmin}
              onChange={(e) => setSelectedBranchId(e.target.value)}
            >
              {isSuperAdmin && <option value="">All Branches</option>}
              {(dashboard?.branches || []).map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>

            <button type="button" className="adm-icon-btn" onClick={() => navTo('requests')} title="Pending registrations">
              <Icon name="bell" size={17} />
              {pendingCount > 0 && <span className="adm-dot" />}
            </button>

            <div className="adm-profile-chip">
              <div className="adm-avatar-mini">{(currentUser?.fullName || 'A')[0].toUpperCase()}</div>
              <div className="adm-profile-meta">
                <strong>{currentUser?.fullName}</strong>
                <span>{isSuperAdmin ? 'Super Admin' : `${currentUser?.branchName || ''} Admin`}</span>
              </div>
              <button type="button" className="adm-logout-btn" onClick={handleLogout}>Logout</button>
            </div>
          </div>
          <div className="mob-identity-strip adm" aria-label="Admin identity summary">
            <span className="mob-id-pill role">{isSuperAdmin ? 'Super Admin' : 'Branch Admin'}</span>
            <span className="mob-id-pill branch">{selectedBranchObj ? selectedBranchObj.name : (currentUser?.branchName || 'All Branches')}</span>
            <span className="mob-id-pill code">{currentUser?.academyId || 'ADMIN'}</span>
          </div>
        </header>

        <main className="adm-content">
          {dataError && <div className="adm-error-banner">{dataError}</div>}
          {toastMsg.text && (
            <div className="adm-toast-banner">
              <span>{toastMsg.text}</span>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {toastMsg.whatsappUrl && (
                  <a href={toastMsg.whatsappUrl} target="_blank" rel="noreferrer" className="adm-wa-link">
                    Send WhatsApp Alert →
                  </a>
                )}
                <button type="button" onClick={() => setToastMsg({ text: '', whatsappUrl: '' })}>×</button>
              </div>
            </div>
          )}

          {selectedStudentId ? (
            <StudentProfileInspector
              data={studentProfileData}
              loading={studentProfileLoading}
              error={studentProfileError}
              branches={dashboard?.branches || []}
              isSuperAdmin={isSuperAdmin}
              busyInvoiceId={busyId}
              onClear={clearSelectedStudent}
              onAddStudent={() => {
                setDirectErr('');
                setDirectPhoto(null);
                setDirectPhotoFile(null);
                setDirectForm({
                  ...emptyDirectStudent,
                  branch_id: selectedBranchId || String(dashboard?.branches?.[0]?.id || ''),
                });
                setDirectModalOpen(true);
              }}
              onMarkReceived={openPaymentModal}
              onDeductPartial={(id) => openPartialDeductModal(id)}
              onBranchSelect={(branchId) => {
                setSelectedBranchId(branchId);
              }}
              onGenerateProgressCard={(id) => setProgressStudentId(id)}
              onEditStudent={isSuperAdmin ? openEditStudentModal : undefined}
            />
          ) : (
            <>
              <div className="adm-title-row">
                <div>
                  <h1>{isSuperAdmin ? 'Super Admin Dashboard' : 'Branch Admin Dashboard'}</h1>
                  <p className="adm-crumb">
                    Dashboard &gt; {selectedBranchObj ? `${selectedBranchObj.name} Branch Overview` : 'Super Admin Overview'}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="adm-btn-gold"
                    onClick={() => {
                      setDirectErr('');
                      setDirectPhoto(null);
                      setDirectPhotoFile(null);
                      setDirectForm({
                        ...emptyDirectStudent,
                        branch_id: selectedBranchId || String(dashboard?.branches?.[0]?.id || ''),
                      });
                      setDirectModalOpen(true);
                    }}
                  >
                    + Direct Student Entry
                  </button>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      className="adm-btn-gold"
                      onClick={() => {
                        setDirectMasterErr('');
                        setDirectMasterPhoto(null);
                        setDirectMasterPhotoFile(null);
                        setDirectMasterForm({
                          ...emptyDirectMaster,
                          branch_id: selectedBranchId || String(dashboard?.branches?.[0]?.id || ''),
                        });
                        setDirectMasterModalOpen(true);
                      }}
                    >
                      + Direct Master Entry
                    </button>
                  )}
                  <button type="button" className="adm-btn-light" onClick={() => loadDashboard()} disabled={loadingData}>
                    {loadingData ? 'Refreshing...' : 'Refresh'}
                  </button>
                </div>
              </div>

              {/* 5 KPI CARDS */}
          <section className="adm-kpi-grid" aria-label="Academy key metrics">
            <div className="adm-kpi-card">
              <div className="adm-kpi-top"><span>Total Students</span><Icon name="users" size={18} /></div>
              <div className="adm-kpi-num-row">
                <strong>{dashboard?.summary?.totalStudents ?? 0}</strong>
                <svg className="adm-spark" viewBox="0 0 80 28" aria-hidden="true">
                  <polyline fill="none" stroke="#d9a441" strokeWidth="2.2" points="2,24 18,19 32,21 48,11 64,14 78,4" />
                </svg>
              </div>
              <small className="adm-kpi-foot">
                {dashboard?.summary?.activeStudents ?? 0} Active | {dashboard?.summary?.pendingStudents ?? 0} Pending
              </small>
            </div>

            <div className="adm-kpi-card">
              <div className="adm-kpi-top"><span>Masters / Instructors</span><Icon name="music" size={18} /></div>
              <div className="adm-kpi-num-row"><strong>{dashboard?.summary?.totalMasters ?? 0}</strong></div>
              <small className="adm-kpi-foot">
                {(dashboard?.staffBreakdown || []).length > 0
                  ? dashboard.staffBreakdown.slice(0, 3).map((s) => s.specialization).join(', ')
                  : 'No masters registered yet'}
              </small>
            </div>

            <div className="adm-kpi-card">
              <div className="adm-kpi-top"><span>Total Branches</span><Icon name="pin" size={18} /></div>
              <div className="adm-kpi-num-row"><strong>{dashboard?.summary?.totalBranches ?? 5}</strong></div>
              <small className="adm-kpi-foot" style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 8px' }}>
                {(dashboard?.branches || []).map((b) => (
                  <span key={b.id || b.name} style={{ whiteSpace: 'nowrap' }}>
                    {b.name}: {b.studentCount}
                  </span>
                ))}
              </small>
            </div>

            <div className="adm-kpi-card">
              <div className="adm-kpi-top"><span>Fee Collection Status</span><Icon name="award" size={18} /></div>
              <div className="adm-kpi-num-row">
                <strong>{collectionPct}% Paid</strong>
              </div>
              <small className="adm-kpi-foot">
                ₹{totalCollected.toLocaleString('en-IN')} Collected · ₹{(fSum.pendingTotal || 0).toLocaleString('en-IN')} Pending
              </small>
            </div>

            <div className="adm-kpi-card">
              <div className="adm-kpi-top"><span>Pending Approvals</span><Icon name="check" size={18} /></div>
              <div className="adm-kpi-num-row"><strong>{pendingCount}</strong></div>
              <small className="adm-kpi-foot">
                {pendingCount > 0 ? 'Requires Admin Review' : 'All registrations reviewed'}
              </small>
            </div>
          </section>

          <div className="adm-work-grid">
            <div className="adm-panel">
              {['dashboard', 'requests', 'students', 'masters'].includes(activeTab) && (
                <>
                  <div className="adm-panel-head">
                    <h2>{activeTableTitle}</h2>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      {activeTab === 'students' && (
                        <>
                          {isSuperAdmin && (
                            <select
                              aria-label="Filter students by branch"
                              value={selectedBranchId}
                              onChange={(e) => setSelectedBranchId(e.target.value)}
                              style={{
                                border: '1px solid #cbd5e1',
                                borderRadius: 8,
                                padding: '6px 10px',
                                fontSize: '0.82rem',
                                background: '#fff',
                                color: '#0f172a',
                              }}
                            >
                              <option value="">All Branches</option>
                              {(dashboard?.branches || []).map((b) => (
                                <option key={b.id} value={String(b.id)}>{b.name}</option>
                              ))}
                            </select>
                          )}
                          <div className="adm-filter-pills" role="group" aria-label="Quick category filter">
                          {[
                            { label: 'All', q: '' },
                            { label: 'Dance', q: 'dancer' },
                            { label: 'Music', q: 'music' },
                            { label: 'Acting', q: 'acting' },
                            { label: 'Karate', q: 'karate' },
                          ].map((pill) => {
                            const isActive =
                              pill.q === ''
                                ? !search.trim()
                                : search.trim().toLowerCase() === pill.q;
                            return (
                              <button
                                type="button"
                                key={pill.label}
                                className={`adm-filter-pill ${isActive ? 'active' : ''}`}
                                onClick={() => {
                                  setSearch(pill.q);
                                  setSearchDropdownOpen(false);
                                }}
                              >
                                {pill.label}
                              </button>
                            );
                          })}
                        </div>
                        </>
                      )}
                      {activeTab === 'masters' && isSuperAdmin && (
                        <button
                          type="button"
                          className="adm-btn-gold sm"
                          onClick={() => {
                            setDirectMasterErr('');
                            setDirectMasterPhoto(null);
                            setDirectMasterPhotoFile(null);
                            setDirectMasterForm({
                              ...emptyDirectMaster,
                              branch_id: selectedBranchId || String(dashboard?.branches?.[0]?.id || ''),
                            });
                            setDirectMasterModalOpen(true);
                          }}
                        >
                          + Direct Master Entry
                        </button>
                      )}
                      {activeTab === 'students' && (
                        <button
                          type="button"
                          className="adm-btn-light sm"
                          onClick={() => {
                            setLookupResults([]);
                            setLookupQuery('');
                            setReEnrollModalOpen(true);
                          }}
                        >
                          Re-Enroll Lookup
                        </button>
                      )}
                      <span className="adm-count-chip">{activeTableRows.length} shown</span>
                    </div>
                  </div>

                  {activeTableRows.length === 0 ? (
                    <div className="adm-empty">
                      <p>No records match the current filter.</p>
                      {activeTab === 'dashboard' && (dashboard?.students?.length || 0) > 0 && (
                        <button type="button" className="adm-btn-gold" onClick={() => navTo('students')}>
                          View Active Students ({dashboard.students.length})
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="adm-table-wrap">
                      <table className="adm-table rra-mob-cards">
                        <thead>
                          <tr>
                            <th>Applicant / Photo</th>
                            <th>Course / Specialization</th>
                            <th>Branch</th>
                            <th>Joining / Applied</th>
                            <th>Status</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activeTableRows.map((row) => (
                            <tr key={row.id}>
                              <td data-label="Applicant">
                                <div className="adm-user-cell">
                                  {row.photoUrl ? (
                                    <img src={row.photoUrl} alt={row.fullName} className="adm-row-avatar" />
                                  ) : (
                                    <div className="adm-row-avatar placeholder">{(row.fullName || 'U')[0].toUpperCase()}</div>
                                  )}
                                  <div>
                                    <strong>{row.fullName}</strong>
                                    <small style={{ display: 'block' }}>{row.mobileNumber}</small>
                                    <code className="adm-id-code" style={{ display: 'inline-block', marginTop: 3 }}>{row.academyId}</code>
                                  </div>
                                </div>
                              </td>
                              <td data-label="Role / Course">
                                <div className="adm-cell-stack">
                                  <strong>{row.role === 'master' ? 'Master' : 'Student / Parent'}</strong>
                                  <small>
                                    {row.role === 'master'
                                      ? `${row.specialization || 'General'}${row.monthlySalary != null ? ` · ₹${row.monthlySalary}/mo` : ''}`
                                      : row.enrollments?.length
                                        ? row.enrollments.map((e) => e.courseName).join(', ')
                                        : row.guardianName
                                          ? `Guardian: ${row.guardianName}`
                                          : 'Courses pending allotment'}
                                  </small>
                                </div>
                              </td>
                              <td data-label="Branch">
                                <div className="adm-cell-stack">
                                  <strong>{row.branchName || '—'}</strong>
                                  <small>{row.branchCode ? `(Code: ${row.branchCode})` : ''}</small>
                                </div>
                              </td>
                              <td data-label="Joined / Applied">{formatDate(row.joiningDate || row.createdAt)}</td>
                              <td data-label="Status">
                                <span className={`adm-status st-${row.status}`}>
                                  {row.status === 'pending_approval' ? 'Pending Approval' : row.status === 'active' ? 'Active' : 'Inactive'}
                                </span>
                              </td>
                              <td data-label="Actions" className="rra-mob-action-cell">
                                <div className="adm-row-actions">
                                  {row.status !== 'active' && (
                                    <button
                                      type="button"
                                      className="adm-btn-gold sm"
                                      disabled={busyId === row.id}
                                      onClick={() => openReviewModal(row)}
                                    >
                                      Review &amp; Approve
                                    </button>
                                  )}
                                  {row.role === 'student_parent' && (
                                    <>
                                      <button
                                        type="button"
                                        className="adm-btn-light sm"
                                        onClick={() => loadStudentProfile(row.id)}
                                      >
                                        View Profile
                                      </button>
                                      {isSuperAdmin && (
                                        <button
                                          type="button"
                                          className="adm-btn-light sm"
                                          onClick={() => openEditStudentModal(row)}
                                        >
                                          Edit Profile
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        className="adm-btn-light sm"
                                        onClick={() => setProgressStudentId(row.id)}
                                      >
                                        Progress Card
                                      </button>
                                    </>
                                  )}
                                  {row.role === 'master' && isSuperAdmin && (
                                    <>
                                      <button
                                        type="button"
                                        className="adm-btn-light sm"
                                        onClick={() => openEditMasterModal(row)}
                                      >
                                        Edit Profile
                                      </button>
                                      <button
                                        type="button"
                                        className="adm-btn-light sm"
                                        onClick={() => {
                                          setSalaryTarget(row);
                                          setSalaryInput(row.monthlySalary != null ? String(row.monthlySalary) : '25000');
                                        }}
                                      >
                                        Set Salary
                                      </button>
                                    </>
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

              {/* MODULE 2: COLOR-CODED FEES & PAYMENTS LEDGER */}
              {activeTab === 'fees' && (
                <>
                  <div className="adm-panel-head">
                    <h2>Cycle-Based Monthly Fee Ledger</h2>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="adm-btn-gold sm"
                        onClick={() => openPartialDeductModal()}
                      >
                        - Deduct Partial Fee
                      </button>
                      <button
                        type="button"
                        className="adm-btn-light sm"
                        onClick={() => openOlderFeeModal()}
                      >
                        + Add Older / Past Fee
                      </button>
                      <button
                        type="button"
                        className="adm-btn-light sm"
                        onClick={() => openDirectOfflinePayModal()}
                      >
                        + Record Offline Payment
                      </button>
                      <button type="button" className="adm-btn-light sm" disabled={syncingCycles} onClick={handleSyncFeeCycles}>
                        {syncingCycles ? 'Syncing...' : 'Sync Monthly Cycles'}
                      </button>
                      <button
                        type="button"
                        className="adm-btn-light sm"
                        onClick={() => {
                          setExtraForm({
                            studentUserId: '',
                            bucket: 'uniform',
                            periodLabel: 'Academy Uniform Set',
                            amountDue: '800',
                          });
                          setExtraModalOpen(true);
                        }}
                      >
                        + Add Uniform / Extra Fee
                      </button>
                    </div>
                  </div>

                  <div className="adm-fee-buckets">
                    <button
                      type="button"
                      className={`adm-bucket red ${feeFilter === 'pending' && feeMonth === feeBoxStats.activeMonthKey ? 'on' : ''}`}
                      onClick={() => {
                        if (feeFilter === 'pending' && feeMonth === feeBoxStats.activeMonthKey) {
                          setFeeFilter('all');
                        } else {
                          setFeeMonth(feeBoxStats.activeMonthKey);
                          setFeeFilter('pending');
                        }
                      }}
                    >
                      <span>{feeBoxStats.activeMonthLabel} Pending</span>
                      <strong>₹{feeBoxStats.monthPendingAmt.toLocaleString('en-IN')} ({feeBoxStats.monthPendingCount})</strong>
                    </button>
                    <button
                      type="button"
                      className={`adm-bucket red ${feeFilter === 'pending' && !feeMonth ? 'on' : ''}`}
                      onClick={() => {
                        if (feeFilter === 'pending' && !feeMonth) {
                          setFeeFilter('all');
                        } else {
                          setFeeMonth('');
                          setFeeFilter('pending');
                        }
                      }}
                    >
                      <span>Total Pending Amount</span>
                      <strong>₹{feeBoxStats.totalPendingAmt.toLocaleString('en-IN')} ({feeBoxStats.totalPendingCount})</strong>
                    </button>
                    <button
                      type="button"
                      className={`adm-bucket green ${feeFilter === 'paid' && feeMonth === feeBoxStats.activeMonthKey ? 'on' : ''}`}
                      onClick={() => {
                        if (feeFilter === 'paid' && feeMonth === feeBoxStats.activeMonthKey) {
                          setFeeFilter('all');
                        } else {
                          setFeeMonth(feeBoxStats.activeMonthKey);
                          setFeeFilter('paid');
                        }
                      }}
                    >
                      <span>{feeBoxStats.activeMonthLabel} Money Received</span>
                      <strong>₹{feeBoxStats.monthReceivedAmt.toLocaleString('en-IN')} ({feeBoxStats.monthReceivedCount})</strong>
                    </button>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      gap: 10,
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      marginBottom: 14,
                    }}
                  >
                    <div style={{ flex: '1 1 240px', position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <input
                        type="search"
                        value={feeSearch}
                        onChange={(e) => setFeeSearch(e.target.value)}
                        placeholder="Search student by name, Academy ID, mobile, or month..."
                        aria-label="Search student in fee payments"
                        style={{
                          width: '100%',
                          border: '1px solid #cbd5e1',
                          borderRadius: 8,
                          padding: '8px 12px',
                          fontSize: '0.85rem',
                          background: '#fff',
                          color: '#0f172a',
                        }}
                      />
                    </div>
                    <select
                      aria-label="Filter fee payments by month"
                      value={feeMonth}
                      onChange={(e) => setFeeMonth(e.target.value)}
                      style={{
                        border: '1px solid #cbd5e1',
                        borderRadius: 8,
                        padding: '8px 12px',
                        fontSize: '0.85rem',
                        background: '#fff',
                        color: '#0f172a',
                      }}
                    >
                      <option value="">All Months</option>
                      {availableFeeMonths.map((m) => (
                        <option key={m.key} value={m.key}>{m.label}</option>
                      ))}
                    </select>
                    {isSuperAdmin && (
                      <select
                        aria-label="Filter fee payments by branch"
                        value={feeBranchFilter}
                        onChange={(e) => setFeeBranchFilter(e.target.value)}
                        style={{
                          border: '1px solid #cbd5e1',
                          borderRadius: 8,
                          padding: '8px 12px',
                          fontSize: '0.85rem',
                          background: '#fff',
                          color: '#0f172a',
                        }}
                      >
                        <option value="">All Branches</option>
                        {(dashboard?.branches || []).map((b) => (
                          <option key={b.id} value={String(b.id)}>{b.name}</option>
                        ))}
                      </select>
                    )}
                    {(feeSearch || feeBranchFilter || feeMonth || feeFilter !== 'all') && (
                      <button
                        type="button"
                        className="adm-btn-light sm"
                        onClick={() => {
                          setFeeSearch('');
                          setFeeBranchFilter('');
                          setFeeMonth('');
                          setFeeFilter('all');
                        }}
                      >
                        Clear Filter
                      </button>
                    )}
                    <span className="adm-count-chip">{filteredInvoices.length} shown</span>
                  </div>

                  <div className="adm-table-wrap">
                    <table className="adm-table rra-mob-cards">
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Branch</th>
                          <th>Cycle / Label</th>
                          <th>Amount / Balance</th>
                          <th>Ledger Color</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredInvoices.length === 0 ? (
                          <tr><td colSpan={6} style={{ textAlign: 'center', color: '#64748b' }}>No fee invoices in this bucket yet.</td></tr>
                        ) : (
                          filteredInvoices.map((inv) => {
                            const balanceDue = Math.max(0, Number(inv.amountDue || 0) - Number(inv.amountPaid || 0));
                            return (
                            <tr key={inv.id}>
                              <td data-label="Student">
                                <div className="adm-cell-stack">
                                  <strong>{inv.fullName}</strong>
                                  <small>{inv.academyId}</small>
                                </div>
                              </td>
                              <td data-label="Branch">{inv.branchName}</td>
                              <td data-label="Cycle / Label">
                                <div className="adm-cell-stack">
                                  <strong>{inv.periodLabel}</strong>
                                  <small>Cycle: {formatDate(inv.billingCycleDate)} · {inv.bucket}</small>
                                </div>
                              </td>
                              <td data-label="Amount">
                                <strong>₹{inv.amountDue.toLocaleString('en-IN')}</strong>
                                {inv.status === 'partial' && (
                                  <small style={{ display: 'block', color: '#b45309', fontWeight: 600 }}>
                                    Paid ₹{inv.amountPaid.toLocaleString('en-IN')} · Due ₹{balanceDue.toLocaleString('en-IN')}
                                  </small>
                                )}
                              </td>
                              <td data-label="Status">
                                <span className={`adm-status fee-${inv.status}`}>
                                  {inv.status === 'advance'
                                    ? 'Blue · Advance'
                                    : inv.status === 'paid'
                                      ? 'Green · Full Paid'
                                      : inv.status === 'partial'
                                        ? `Amber · Partial (₹${balanceDue.toLocaleString('en-IN')} Due)`
                                        : 'Red · Unpaid'}
                                </span>
                              </td>
                              <td data-label="Action" className="rra-mob-action-cell">
                                {(inv.status === 'pending' || inv.status === 'partial') ? (
                                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                    <button
                                      type="button"
                                      className="adm-btn-gold sm"
                                      disabled={busyId === inv.id}
                                      onClick={() => openPaymentModal(inv)}
                                      title="Record full payment with mode, date, and notes"
                                    >
                                      {busyId === inv.id ? 'Saving...' : 'Mark Paid ✓'}
                                    </button>
                                    <button
                                      type="button"
                                      className="adm-btn-light sm"
                                      disabled={busyId === inv.id}
                                      onClick={() => openPaymentModal(inv)}
                                    >
                                      Pay Partial
                                    </button>
                                  </div>
                                ) : (
                                  <span style={{ fontSize: '0.76rem', color: '#15803d', fontWeight: 600 }}>Paid ✓</span>
                                )}
                              </td>
                            </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  <h3 style={{ fontSize: '0.94rem', margin: '20px 0 10px' }}>
                    Offline Payment Receipts (Cash / PhonePe / UPI)
                  </h3>
                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead>
                        <tr><th>Receipt No.</th><th>Student</th><th>Month / Fee</th><th>Amount Paid</th><th>Mode</th><th>Notes</th><th>Paid On</th></tr>
                      </thead>
                      <tbody>
                        {filteredFeePayments.length === 0 ? (
                          <tr><td colSpan={7} style={{ textAlign: 'center', color: '#64748b' }}>No offline payments recorded yet.</td></tr>
                        ) : (
                          filteredFeePayments.map((p) => (
                            <tr key={p.id}>
                              <td><code className="adm-id-code">{p.receiptNumber}</code></td>
                              <td><strong>{p.fullName}</strong> <small>({p.academyId})</small></td>
                              <td>{p.periodLabel}</td>
                              <td><strong>₹{Number(p.amountPaid || 0).toLocaleString('en-IN')}</strong></td>
                              <td><span className="adm-status st-active">{p.paymentMethod}</span></td>
                              <td><small>{p.notes || '—'}</small></td>
                              <td>{formatDate(p.paidAt)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* MODULE 3 & PHASE 3: BRANCH-SCOPED ATTENDANCE TRACKER */}
              {activeTab === 'attendance' && (
                <>
                  <div className="adm-panel-head">
                    <h2>Branch-Scoped Attendance Tracker</h2>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button type="button" className="adm-btn-light sm" onClick={exportAttendanceCsv}>
                        Export CSV
                      </button>
                      <button type="button" className="adm-btn-light sm" onClick={() => window.print()}>
                        Print Report
                      </button>
                      <button
                        type="button"
                        className="adm-btn-gold sm"
                        onClick={() => {
                          const targetBranch = attBranchTab && attBranchTab !== 'ALL'
                            ? attBranchTab
                            : selectedBranchId || String(dashboard?.branches?.[0]?.id || '');
                          setBatchForm({
                            branchId: targetBranch,
                            name: '',
                            courseName: 'Kuchipudi',
                            masterUserId: String(dashboard?.masters?.[0]?.id || ''),
                            scheduleDays: 'Mon, Wed, Fri',
                            startTime: '05:00 PM',
                            endTime: '06:00 PM',
                            studentIds: [],
                          });
                          setBatchModalOpen(true);
                        }}
                      >
                        + Create Batch
                      </button>
                    </div>
                  </div>

                  {/* Branch Tabs (Super Admin defaults to Bhimadolu, can switch across all 5 + All Branches) */}
                  <div className="adm-att-branch-tabs" role="tablist" aria-label="Branch Attendance Tabs">
                    {isSuperAdmin && (
                      <button
                        type="button"
                        className={`adm-filter-pill ${attBranchTab === 'ALL' ? 'active' : ''}`}
                        onClick={() => setAttBranchTab('ALL')}
                      >
                        All 5 Branches
                      </button>
                    )}
                    {(dashboard?.branches || []).map((b) => {
                      if (!isSuperAdmin && Number(currentUser?.branchId) !== Number(b.id)) return null;
                      const active = String(attBranchTab) === String(b.id);
                      return (
                        <button
                          type="button"
                          key={b.id}
                          className={`adm-filter-pill ${active ? 'active' : ''}`}
                          onClick={() => setAttBranchTab(String(b.id))}
                        >
                          {b.name} ({b.baseCode})
                        </button>
                      );
                    })}
                  </div>

                  {/* Sub-views & Discipline / Date Filters */}
                  <div className="adm-att-controls">
                    <div className="adm-att-subtabs">
                      <button
                        type="button"
                        className={`adm-subtab-btn ${attSubTab === 'students' ? 'active' : ''}`}
                        onClick={() => setAttSubTab('students')}
                      >
                        Student Attendance ({attStudentReport.summary?.total || 0})
                      </button>
                      <button
                        type="button"
                        className={`adm-subtab-btn ${attSubTab === 'masters' ? 'active' : ''}`}
                        onClick={() => setAttSubTab('masters')}
                      >
                        Master Duty Attendance ({attMasterReport.summary?.totalShifts || 0})
                      </button>
                    </div>

                    <div className="adm-att-filters">
                      {attSubTab === 'students' && (
                        <select
                          value={attCourseFilter}
                          onChange={(e) => setAttCourseFilter(e.target.value)}
                          aria-label="Filter by discipline"
                        >
                          <option value="">All Courses / Disciplines</option>
                          <option value="Dance">Dance (All Styles)</option>
                          <option value="Bharatanatyam">Bharatanatyam</option>
                          <option value="Kuchipudi">Kuchipudi</option>
                          <option value="Western Dance">Western Dance</option>
                          <option value="Folk Dance">Folk Dance</option>
                          <option value="Kolahalam">Kolahalam</option>
                          <option value="Music">Music (All)</option>
                          <option value="Acting">Acting</option>
                          <option value="Shotokan Karate">Shotokan Karate</option>
                        </select>
                      )}
                      <input
                        type="date"
                        value={attDateFilter}
                        onChange={(e) => setAttDateFilter(e.target.value)}
                        aria-label="Filter attendance date"
                      />
                      {attDateFilter && (
                        <button type="button" className="adm-btn-light sm" onClick={() => setAttDateFilter('')}>
                          Clear Date
                        </button>
                      )}
                    </div>
                  </div>

                  {attSubTab === 'students' ? (
                    <>
                      <div className="adm-att-kpis">
                        <div><span>Total Records</span><strong>{attStudentReport.summary?.total ?? 0}</strong></div>
                        <div><span>Present</span><strong style={{ color: '#15803d' }}>{attStudentReport.summary?.present ?? 0}</strong></div>
                        <div><span>Absent</span><strong style={{ color: '#b91c1c' }}>{attStudentReport.summary?.absent ?? 0}</strong></div>
                        <div><span>Attendance Rate</span><strong>{attStudentReport.summary?.ratePct ?? 0}%</strong></div>
                      </div>

                      <div className="adm-batch-cards" style={{ marginTop: 14 }}>
                        {batches
                          .filter((b) => {
                            const effBranch = isSuperAdmin
                              ? (attBranchTab === 'ALL' ? null : Number(attBranchTab))
                              : Number(currentUser?.branchId);
                            if (effBranch && Number(b.branchId) !== effBranch) return false;
                            return true;
                          })
                          .map((b) => (
                            <div className="adm-batch-card" key={b.id}>
                              <strong>{b.name}</strong>
                              <span>{b.courseName} · {b.branchName}</span>
                              <small>Master: {b.masterName || 'Unassigned'} · {b.scheduleDays} ({b.startTime} - {b.endTime})</small>
                              <small>Roster: {b.students?.length || 0} student(s)</small>
                            </div>
                          ))}
                      </div>

                      <h3 style={{ fontSize: '0.94rem', margin: '18px 0 10px' }}>
                        Student Attendance Ledger {attReportLoading ? '(Updating...)' : ''}
                      </h3>
                      <div className="adm-table-wrap">
                        <table className="adm-table rra-mob-cards">
                          <thead>
                            <tr><th>Date</th><th>Marked Time</th><th>Student</th><th>Branch</th><th>Course / Batch</th><th>Marked By</th><th>Status</th></tr>
                          </thead>
                          <tbody>
                            {(attStudentReport.records || []).length === 0 ? (
                              <tr><td colSpan={7} style={{ textAlign: 'center', color: '#64748b' }}>No student attendance records match the current branch/course filter.</td></tr>
                            ) : (
                              attStudentReport.records.map((rec) => (
                                <tr key={rec.id}>
                                  <td data-label="Date">{formatDate(rec.attendanceDate)}</td>
                                  <td data-label="Marked Time">{rec.markedAt ? new Date(rec.markedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                                  <td data-label="Student"><strong>{rec.studentName}</strong> <small>({rec.academyId})</small></td>
                                  <td data-label="Branch">{rec.branchName || '—'}</td>
                                  <td data-label="Course / Batch"><strong>{rec.courseName}</strong> · <small>{rec.batchName}</small></td>
                                  <td data-label="Marked By">{rec.markedByName || 'Instructor'}</td>
                                  <td data-label="Status"><span className={`adm-status att-${rec.status}`}>{rec.status}</span></td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="adm-att-kpis">
                        <div><span>Total Duty Shifts</span><strong>{attMasterReport.summary?.totalShifts ?? 0}</strong></div>
                        <div><span>Active On Duty</span><strong style={{ color: '#15803d' }}>{attMasterReport.summary?.activeNow ?? 0}</strong></div>
                        <div><span>Completed Shifts</span><strong>{attMasterReport.summary?.completedCount ?? 0}</strong></div>
                        <div><span>Logged Hours</span><strong>{((attMasterReport.summary?.totalMinutes || 0) / 60).toFixed(1)} hrs</strong></div>
                      </div>

                      <div className="adm-table-wrap" style={{ marginTop: 14 }}>
                        <table className="adm-table rra-mob-cards">
                          <thead>
                            <tr><th>Work Date</th><th>Master</th><th>Branch</th><th>Discipline</th><th>Punch In</th><th>Punch Out</th><th>Duration</th><th>Status</th></tr>
                          </thead>
                          <tbody>
                            {(attMasterReport.records || []).length === 0 ? (
                              <tr><td colSpan={8} style={{ textAlign: 'center', color: '#64748b' }}>No master punch-in/punch-out logs for the selected branch/date.</td></tr>
                            ) : (
                              attMasterReport.records.map((rec) => (
                                <tr key={rec.id}>
                                  <td data-label="Work Date">{formatDate(rec.workDate)}</td>
                                  <td data-label="Master"><strong>{rec.masterName}</strong> <small>({rec.academyId})</small></td>
                                  <td data-label="Branch">{rec.branchName || '—'}</td>
                                  <td data-label="Discipline">{rec.specialization}</td>
                                  <td data-label="Punch In">{rec.punchInAt ? new Date(rec.punchInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                                  <td data-label="Punch Out">{rec.punchOutAt ? new Date(rec.punchOutAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'In Progress'}</td>
                                  <td data-label="Duration">{Math.floor((rec.totalMinutes || 0) / 60)}h {(rec.totalMinutes || 0) % 60}m</td>
                                  <td data-label="Status">
                                    <span className={`adm-status ${rec.status === 'active' ? 'att-present' : 'st-active'}`}>
                                      {rec.status === 'active' ? 'On Duty' : 'Completed'}
                                    </span>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </>
              )}

              {/* MODULE 4: AWARDS & CHOREOGRAPHY TRACKING */}
              {activeTab === 'awards' && (
                <>
                  <div className="adm-panel-head">
                    <h2>Awards, Performances &amp; Master Choreographies</h2>
                    <button
                      type="button"
                      className="adm-btn-gold sm"
                      onClick={() => {
                        setAwardRecipientSearch('');
                        setAwardForm({
                          recipientType: 'student',
                          userId: '',
                          title: '',
                          category: 'first_prize',
                          eventName: '',
                          awardDate: new Date().toISOString().slice(0, 10),
                          notes: '',
                        });
                        setAwardModalOpen(true);
                      }}
                    >
                      + Record Student / Master Award
                    </button>
                  </div>

                  <h3 style={{ fontSize: '0.94rem', margin: '0 0 10px' }}>Recorded Student &amp; Master Awards</h3>
                  <div className="adm-table-wrap" style={{ marginBottom: 20 }}>
                    <table className="adm-table">
                      <thead>
                        <tr><th>Recipient</th><th>Type</th><th>Award Title</th><th>Category</th><th>Event Name</th><th>Award Date</th></tr>
                      </thead>
                      <tbody>
                        {(dashboard?.awards || []).length === 0 ? (
                          <tr><td colSpan={6} style={{ textAlign: 'center', color: '#64748b' }}>No awards recorded yet.</td></tr>
                        ) : (
                          dashboard.awards.map((a) => (
                            <tr key={a.id}>
                              <td><strong>{a.recipientName}</strong> <small>({a.academyId})</small></td>
                              <td>{a.recipientType === 'master' ? 'Master' : 'Student'}</td>
                              <td><strong>{a.title}</strong></td>
                              <td>{String(a.category || '').replace('_', ' ')}</td>
                              <td>{a.eventName || '—'}</td>
                              <td>{formatDate(a.awardDate)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  <h3 style={{ fontSize: '0.94rem', margin: '0 0 10px' }}>Master Choreographies &amp; Routines</h3>
                  <div className="adm-table-wrap">
                    <table className="adm-table rra-mob-cards">
                      <thead>
                        <tr><th>Routine / Song</th><th>Master</th><th>Category</th><th>Progress %</th><th>Assigned Students</th></tr>
                      </thead>
                      <tbody>
                        {(dashboard?.choreographies || []).length === 0 ? (
                          <tr><td colSpan={5} style={{ textAlign: 'center', color: '#64748b' }}>No choreographies logged by masters yet.</td></tr>
                        ) : (
                          dashboard.choreographies.map((c) => (
                            <tr key={c.id}>
                              <td data-label="Routine / Song"><strong>{c.title}</strong></td>
                              <td data-label="Master">{c.masterName}</td>
                              <td data-label="Category">{c.category}</td>
                              <td data-label="Progress">{c.progressPct}%</td>
                              <td data-label="Students">{c.studentsCount}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {activeTab === 'branch-admins' && isSuperAdmin && (
                <>
                  <div className="adm-panel-head">
                    <h2>Branch Admins &amp; Super Admins</h2>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button type="button" className="adm-btn-gold sm" onClick={() => openAddAdmin('branch_admin')}>+ Add Branch Admin</button>
                      <button type="button" className="adm-btn-light sm" onClick={() => openAddAdmin('super_admin')}>+ Add Super Admin</button>
                    </div>
                  </div>
                  <div className="adm-table-wrap">
                    <table className="adm-table rra-mob-cards">
                      <thead>
                        <tr><th>Admin Name</th><th>Role</th><th>Assigned Branch</th><th>Academy ID</th><th>Status</th><th>Last Login</th></tr>
                      </thead>
                      <tbody>
                        {filteredAdmins.map((u) => (
                          <tr key={u.id}>
                            <td data-label="Admin">
                              <div className="adm-cell-stack">
                                <strong>{u.fullName}</strong>
                                <small>{u.email || u.mobileNumber}</small>
                              </div>
                            </td>
                            <td data-label="Role">
                              <span className={`adm-status ${u.role === 'super_admin' ? 'st-super' : 'st-active'}`}>
                                {u.role === 'super_admin' ? 'Super Admin' : 'Branch Admin'}
                              </span>
                            </td>
                            <td data-label="Branch">{u.branchName || 'All Branches'}</td>
                            <td data-label="Academy ID"><code className="adm-id-code">{u.academyId}</code></td>
                            <td data-label="Status"><span className={`adm-status st-${u.status}`}>{u.status}</span></td>
                            <td data-label="Last Login">{u.lastLoginAt ? formatRelative(u.lastLoginAt) : 'Never'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {activeTab === 'settings' && (
                <div>
                  <div className="adm-panel-head"><h2>System Settings &amp; Branch Codes</h2></div>
                  <div className="adm-settings-box">
                    <p><strong>Signed in as:</strong> {currentUser?.fullName} ({currentUser?.academyId})</p>
                    <p><strong>Role:</strong> {currentUser?.role}</p>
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
                  <button
                    type="button"
                    onClick={() => {
                      setLookupResults([]);
                      setLookupQuery('');
                      setReEnrollModalOpen(true);
                    }}
                  >
                    <span>↺</span> Re-Enroll Existing Student
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWaMode('pending_fees');
                      setWaModalOpen(true);
                      handleGenerateWhatsApp('pending_fees');
                    }}
                  >
                    <span>✉</span> Push Pending Fee Reminders
                  </button>
                  {isSuperAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setDirectMasterErr('');
                          setDirectMasterPhoto(null);
                          setDirectMasterPhotoFile(null);
                          setDirectMasterForm({
                            ...emptyDirectMaster,
                            branch_id: selectedBranchId || String(dashboard?.branches?.[0]?.id || ''),
                          });
                          setDirectMasterModalOpen(true);
                        }}
                      >
                        <span>+</span> Direct Master Entry
                      </button>
                      <button type="button" onClick={() => openAddAdmin('branch_admin')}><span>+</span> Add Branch Admin</button>
                      <button type="button" onClick={() => openAddAdmin('super_admin')}><span>+</span> Add Super Admin</button>
                    </>
                  )}
                  <button type="button" onClick={exportCsv}><span>↓</span> Export Registration Report</button>
                </div>
              </div>

              <div className="adm-rail-card">
                <h3>Master Staff Breakdown</h3>
                {(dashboard?.staffBreakdown || []).length === 0 ? (
                  <p className="adm-rail-muted">No masters registered yet.</p>
                ) : (
                  <ul className="adm-breakdown-list">
                    {dashboard.staffBreakdown.map((item) => (
                      <li key={item.specialization}><span>{item.specialization}</span><strong>{item.count}</strong></li>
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
                          <strong>{l.fullName} ({l.branchName || 'Central'})</strong>
                          <small>{l.academyId} · {formatRelative(l.lastLoginAt)}</small>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </aside>
          </div>
            </>
          )}
        </main>
      </div>

      {/* UPGRADED REVIEW & APPROVE MODAL (Module 1) */}
      {reviewUser && (
        <div className="adm-modal-backdrop" onClick={() => setReviewUser(null)}>
          <div className="adm-modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head">
              <h3>Review &amp; Approve Applicant</h3>
              <button type="button" onClick={() => setReviewUser(null)}>×</button>
            </div>
            <div className="adm-review-body">
              {reviewUser.photoUrl ? (
                <img src={reviewUser.photoUrl} alt={reviewUser.fullName} className="adm-review-photo" />
              ) : (
                <div className="adm-review-photo placeholder">{(reviewUser.fullName || 'U')[0].toUpperCase()}</div>
              )}
              <div>
                <h4>{reviewUser.fullName}</h4>
                <p><strong>Academy ID:</strong> <code>{reviewUser.academyId}</code></p>
                <p><strong>Branch:</strong> {reviewUser.branchName} ({reviewUser.branchCode}) · <strong>Mobile:</strong> {reviewUser.mobileNumber}</p>
                {reviewUser.guardianName && <p><strong>Guardian:</strong> {reviewUser.guardianName}</p>}
              </div>
            </div>

            {reviewUser.role === 'student_parent' && (
              <div className="adm-modal-form">
                <label>
                  <span>Actual Joining Date (Sets Monthly Billing Cycle Day)</span>
                  <input
                    type="date"
                    value={approveForm.joining_date}
                    onChange={(e) => setApproveForm((f) => ({ ...f, joining_date: e.target.value }))}
                  />
                </label>

                <div>
                  <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 6 }}>
                    Enroll in Multiple Courses (Linked to single Academy ID)
                  </span>
                  <CoursePickerGrid
                    selected={approveForm.courses}
                    onToggle={(c) => toggleCourseIn(setApproveForm, 'courses', c)}
                  />
                </div>

                <div className="adm-two-col">
                  <label>
                    <span>Actual Monthly Fee (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={approveForm.custom_monthly_fee}
                      onChange={(e) => {
                        const val = e.target.value;
                        setApproveForm((f) => ({
                          ...f,
                          custom_monthly_fee: val,
                          fee_after_concession:
                            f.fee_after_concession === '' || f.fee_after_concession === f.custom_monthly_fee
                              ? val
                              : f.fee_after_concession,
                        }));
                      }}
                    />
                  </label>
                  <label>
                    <span>Fee After Concession (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={approveForm.fee_after_concession}
                      onChange={(e) => setApproveForm((f) => ({ ...f, fee_after_concession: e.target.value }))}
                    />
                  </label>
                </div>

                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 12, marginTop: 4 }}>
                  <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a', display: 'block', marginBottom: 8 }}>
                    Fees (Advance Payment Required to Approve)
                  </span>
                  <div className="adm-two-col">
                    <label>
                      <span>Advance Paid? *</span>
                      <select
                        value={approveForm.advance_paid}
                        onChange={(e) => {
                          const v = e.target.value;
                          setApproveForm((f) => ({
                            ...f,
                            advance_paid: v,
                            advance_amount: v === 'yes' && !f.advance_amount ? (f.fee_after_concession || f.custom_monthly_fee || '') : f.advance_amount,
                          }));
                        }}
                      >
                        <option value="no">No</option>
                        <option value="yes">Yes</option>
                      </select>
                    </label>
                    {approveForm.advance_paid === 'yes' && (
                      <label>
                        <span>Advance Amount Paid (₹) *</span>
                        <input
                          type="number"
                          min={1}
                          placeholder="Enter advance paid"
                          value={approveForm.advance_amount}
                          onChange={(e) => setApproveForm((f) => ({ ...f, advance_amount: e.target.value }))}
                          required
                        />
                      </label>
                    )}
                  </div>

                  {approveForm.advance_paid === 'yes' && (
                    <div className="adm-two-col" style={{ marginTop: 8 }}>
                      <label>
                        <span>Advance Payment Mode</span>
                        <select
                          value={approveForm.payment_method}
                          onChange={(e) => setApproveForm((f) => ({ ...f, payment_method: e.target.value }))}
                        >
                          <option value="Cash">Cash</option>
                          <option value="PhonePe">PhonePe</option>
                          <option value="GPay / UPI">GPay / UPI</option>
                          <option value="Bank Transfer">Bank Transfer</option>
                        </select>
                      </label>
                      <label>
                        <span>Payment Date</span>
                        <input
                          type="date"
                          value={approveForm.advance_paid_at}
                          onChange={(e) => setApproveForm((f) => ({ ...f, advance_paid_at: e.target.value }))}
                        />
                      </label>
                    </div>
                  )}

                  <div className="adm-two-col" style={{ marginTop: 8 }}>
                    <label>
                      <span>Any Pendings Before (₹)</span>
                      <input
                        type="number"
                        min={0}
                        placeholder="0 (if none)"
                        value={approveForm.previous_pending_amount}
                        onChange={(e) => setApproveForm((f) => ({ ...f, previous_pending_amount: e.target.value }))}
                      />
                    </label>
                    <label>
                      <span>Pending Details / Month Note</span>
                      <input
                        type="text"
                        placeholder="e.g. Nov & Dec 2026 balance"
                        value={approveForm.previous_pending_notes}
                        onChange={(e) => setApproveForm((f) => ({ ...f, previous_pending_notes: e.target.value }))}
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {reviewUser.role === 'student_parent' && (approveForm.advance_paid !== 'yes' || !(Number(approveForm.advance_amount) > 0)) && (
              <div className="adm-error-banner" style={{ marginTop: 10 }}>
                Student can be approved only after selecting <strong>Advance Paid: Yes</strong> and entering the advance amount paid.
              </div>
            )}

            <div className="adm-modal-actions">
              {reviewUser.role === 'student_parent' && (
                <button
                  type="button"
                  className="adm-btn-light"
                  onClick={() => setProgressStudentId(reviewUser.id)}
                >
                  Generate Progress Card
                </button>
              )}
              <button type="button" className="adm-btn-light" disabled={busyId === reviewUser.id} onClick={() => handleStatusChange(reviewUser.id, 'inactive')}>
                Reject
              </button>
              <button
                type="button"
                className="adm-btn-gold"
                disabled={
                  busyId === reviewUser.id ||
                  (reviewUser.role === 'student_parent' && (approveForm.advance_paid !== 'yes' || !(Number(approveForm.advance_amount) > 0)))
                }
                onClick={() => {
                  if (reviewUser.role !== 'student_parent') {
                    return handleStatusChange(reviewUser.id, 'active', {});
                  }
                  const actual = Number(approveForm.custom_monthly_fee || 0);
                  const after =
                    approveForm.fee_after_concession !== ''
                      ? Number(approveForm.fee_after_concession)
                      : actual;
                  const concession = actual > 0 ? Math.max(0, actual - after) : 0;
                  return handleStatusChange(reviewUser.id, 'active', {
                    ...approveForm,
                    sibling_concession: String(concession),
                    initial_advance_paid: approveForm.advance_paid === 'yes',
                  });
                }}
              >
                {busyId === reviewUser.id ? 'Activating...' : 'Confirm & Approve'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DIRECT STUDENT ENTRY MODAL */}
      {directModalOpen && (
        <div className="adm-modal-backdrop" onClick={() => setDirectModalOpen(false)}>
          <div className="adm-modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head">
              <h3>On-Site Direct Student Entry</h3>
              <button type="button" onClick={() => setDirectModalOpen(false)}>×</button>
            </div>
            <form className="adm-modal-form" onSubmit={handleCreateDirectStudent} autoComplete="off" noValidate>
              <div className="adm-photo-row">
                <div className="adm-photo-box">
                  {directPhoto ? <img src={directPhoto} alt="Student preview" /> : <Icon name="user" size={30} />}
                </div>
                <div className="adm-photo-actions">
                  <label className="adm-btn-light sm adm-upload-lbl">
                    <Icon name="upload" size={14} />
                    <span>Upload Photo</span>
                    <input type="file" accept="image/*" onChange={handleDirectPhotoPick(setDirectPhoto, setDirectPhotoFile)} hidden />
                  </label>
                  <label className="adm-btn-light sm adm-upload-lbl">
                    <Icon name="image" size={14} />
                    <span>Take Camera Photo</span>
                    <input type="file" accept="image/*" capture="user" onChange={handleDirectPhotoPick(setDirectPhoto, setDirectPhotoFile)} hidden />
                  </label>
                  {directPhoto && (
                    <button type="button" className="adm-btn-light sm" onClick={() => { setDirectPhoto(null); setDirectPhotoFile(null); }}>
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <div className="adm-two-col">
                <label>
                  <span>Branch *</span>
                  <select
                    value={directForm.branch_id}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setDirectForm((f) => ({ ...f, branch_id: e.target.value }))}
                  >
                    {(dashboard?.branches || []).map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Joining Date</span>
                  <input type="date" value={directForm.joining_date} onChange={(e) => setDirectForm((f) => ({ ...f, joining_date: e.target.value }))} />
                </label>
              </div>

              <div className="adm-two-col">
                <label><span>Full Name *</span><input autoComplete="off" value={directForm.full_name} onChange={(e) => setDirectForm((f) => ({ ...f, full_name: e.target.value }))} placeholder="Student legal name" /></label>
                <label><span>Mobile Number *</span><input autoComplete="off" inputMode="numeric" maxLength={10} value={directForm.mobile_number} onChange={(e) => setDirectForm((f) => ({ ...f, mobile_number: e.target.value }))} placeholder="10-digit mobile" /></label>
              </div>

              <div className="adm-two-col">
                <label><span>Email (Optional)</span><input type="email" autoComplete="off" value={directForm.email} onChange={(e) => setDirectForm((f) => ({ ...f, email: e.target.value }))} placeholder="name@example.com" /></label>
                <label>
                  <span>Blood Group</span>
                  <select value={directForm.blood_group} onChange={(e) => setDirectForm((f) => ({ ...f, blood_group: e.target.value }))}>
                    <option value="">Select blood group</option>
                    {BLOOD_GROUP_OPTIONS.map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="adm-two-col">
                <label><span>Parent / Guardian Name</span><input name="direct_guardian_name" autoComplete="off" value={directForm.guardian_name} onChange={(e) => setDirectForm((f) => ({ ...f, guardian_name: e.target.value }))} placeholder="Parent or guardian name" /></label>
                <label><span>Initial Portal Password *</span><PasswordInput name="direct_student_pw" autoComplete="new-password" value={directForm.password} onChange={(e) => setDirectForm((f) => ({ ...f, password: e.target.value }))} placeholder="Minimum 6 characters" /></label>
              </div>

              <div>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 6 }}>Courses</span>
                <CoursePickerGrid
                  selected={directForm.courses}
                  onToggle={(c) => toggleCourseIn(setDirectForm, 'courses', c)}
                />
              </div>

              <div className="adm-two-col">
                <label>
                  <span>Actual Monthly Fee (₹)</span>
                  <input
                    type="number"
                    min={0}
                    placeholder="Auto by branch"
                    value={directForm.custom_monthly_fee}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDirectForm((f) => ({
                        ...f,
                        custom_monthly_fee: val,
                        fee_after_concession:
                          !f.fee_after_concession || f.fee_after_concession === f.custom_monthly_fee
                            ? val
                            : f.fee_after_concession,
                      }));
                    }}
                  />
                </label>
                <label>
                  <span>Fee After Concession (₹)</span>
                  <input
                    type="number"
                    min={0}
                    placeholder="Same as actual fee"
                    value={directForm.fee_after_concession || ''}
                    onChange={(e) => setDirectForm((f) => ({ ...f, fee_after_concession: e.target.value }))}
                  />
                </label>
              </div>

              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 12, marginTop: 4 }}>
                <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a', display: 'block', marginBottom: 8 }}>
                  Fees
                </span>
                <div className="adm-two-col">
                  <label>
                    <span>Advance Paid?</span>
                    <select
                      value={directForm.advance_paid || 'no'}
                      onChange={(e) => setDirectForm((f) => ({ ...f, advance_paid: e.target.value }))}
                    >
                      <option value="no">No</option>
                      <option value="yes">Yes</option>
                    </select>
                  </label>
                  {directForm.advance_paid === 'yes' && (
                    <label>
                      <span>Advance Amount Paid (₹) *</span>
                      <input
                        type="number"
                        min={1}
                        placeholder="Enter advance paid"
                        value={directForm.advance_amount || ''}
                        onChange={(e) => setDirectForm((f) => ({ ...f, advance_amount: e.target.value }))}
                      />
                    </label>
                  )}
                </div>
                {directForm.advance_paid === 'yes' && (
                  <div className="adm-two-col" style={{ marginTop: 8 }}>
                    <label>
                      <span>Advance Payment Mode</span>
                      <select
                        value={directForm.payment_method || 'Cash'}
                        onChange={(e) => setDirectForm((f) => ({ ...f, payment_method: e.target.value }))}
                      >
                        <option value="Cash">Cash</option>
                        <option value="PhonePe">PhonePe</option>
                        <option value="GPay / UPI">GPay / UPI</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                      </select>
                    </label>
                    <label>
                      <span>Payment Date</span>
                      <input
                        type="date"
                        value={directForm.advance_paid_at || new Date().toISOString().slice(0, 10)}
                        onChange={(e) => setDirectForm((f) => ({ ...f, advance_paid_at: e.target.value }))}
                      />
                    </label>
                  </div>
                )}
                <div className="adm-two-col" style={{ marginTop: 8 }}>
                  <label>
                    <span>Any Pendings Before (₹)</span>
                    <input
                      type="number"
                      min={0}
                      placeholder="0 (if none)"
                      value={directForm.previous_pending_amount || ''}
                      onChange={(e) => setDirectForm((f) => ({ ...f, previous_pending_amount: e.target.value }))}
                    />
                  </label>
                  <label>
                    <span>Pending Details / Month Note</span>
                    <input
                      type="text"
                      placeholder="e.g. Nov & Dec 2026 balance"
                      value={directForm.previous_pending_notes || ''}
                      onChange={(e) => setDirectForm((f) => ({ ...f, previous_pending_notes: e.target.value }))}
                    />
                  </label>
                </div>
              </div>

              {directErr && <div className="adm-error-banner">{directErr}</div>}

              <div className="adm-modal-actions">
                <button type="button" className="adm-btn-light" onClick={() => setDirectModalOpen(false)}>Cancel</button>
                <button type="submit" className="adm-btn-gold" disabled={directBusy}>{directBusy ? 'Enrolling...' : 'Create Active Student'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RE-ENROLLMENT LOOKUP MODAL */}
      {reEnrollModalOpen && (
        <div className="adm-modal-backdrop" onClick={() => setReEnrollModalOpen(false)}>
          <div className="adm-modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head">
              <h3>Re-Enrollment Lookup (Preserve Original Academy ID)</h3>
              <button type="button" onClick={() => setReEnrollModalOpen(false)}>×</button>
            </div>
            <form onSubmit={handleLookupStudents} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <input
                style={{ flex: 1, padding: '8px 11px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                placeholder="Enter Academy ID (e.g. RRA20261001), mobile, or name..."
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
              />
              <button type="submit" className="adm-btn-gold" disabled={lookupBusy}>{lookupBusy ? 'Searching...' : 'Search'}</button>
            </form>

            <div style={{ marginBottom: 12 }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 6 }}>Courses to Activate on Re-Join:</span>
              <CoursePickerGrid
                selected={reEnrollCourses}
                onToggle={(c) => setReEnrollCourses((prev) => prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c])}
              />
            </div>

            {lookupResults.map((stu) => (
              <div key={stu.id} className="adm-lookup-row">
                <div>
                  <strong>{stu.fullName} ({stu.academyId})</strong>
                  <small style={{ display: 'block', color: '#64748b' }}>
                    {stu.branchName} · Status: {stu.status} · Prior courses: {stu.enrollments?.map((e) => e.courseName).join(', ') || 'None'}
                  </small>
                </div>
                <button type="button" className="adm-btn-gold sm" disabled={busyId === stu.id} onClick={() => handleReEnroll(stu)}>
                  Re-Enroll Same ID
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* OFFLINE PAYMENT MODAL (Full / Half / PhonePe / Cash) */}
      {paymentModal && (
        <div className="adm-modal-backdrop" onClick={() => setPaymentModal(null)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head">
              <h3>Record Offline Fee Payment</h3>
              <button type="button" onClick={() => setPaymentModal(null)}>×</button>
            </div>
            <form className="adm-modal-form" onSubmit={handleSubmitOfflinePayment}>
              <div className="adm-pay-summary">
                <strong>{paymentModal.studentName} ({paymentModal.academyId})</strong>
                <span>For: <strong>{paymentModal.periodLabel}</strong></span>
                <small>
                  Total: ₹{paymentModal.amountDue.toLocaleString('en-IN')} · Paid: ₹{paymentModal.alreadyPaid.toLocaleString('en-IN')} · Remaining Due: <strong>₹{paymentModal.remaining.toLocaleString('en-IN')}</strong>
                </small>
              </div>

              <div>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 6 }}>
                  Payment Type (Quick Select)
                </span>
                <div className="adm-pay-quick-row">
                  <button
                    type="button"
                    className={`adm-filter-pill ${Number(paymentModal.amountPaid) === paymentModal.remaining ? 'active' : ''}`}
                    onClick={() => setPaymentModal((p) => ({ ...p, amountPaid: String(p.remaining) }))}
                  >
                    Full Balance (₹{paymentModal.remaining})
                  </button>
                  {paymentModal.remaining >= 2 && (
                    <button
                      type="button"
                      className={`adm-filter-pill ${Number(paymentModal.amountPaid) === Math.round(paymentModal.remaining / 2) ? 'active' : ''}`}
                      onClick={() => setPaymentModal((p) => ({ ...p, amountPaid: String(Math.round(p.remaining / 2)) }))}
                    >
                      Half / 50% (₹{Math.round(paymentModal.remaining / 2)})
                    </button>
                  )}
                </div>
              </div>

              <div className="adm-two-col">
                <label>
                  <span>Amount Received (₹) *</span>
                  <input
                    type="number"
                    min={1}
                    max={paymentModal.remaining}
                    value={paymentModal.amountPaid}
                    onChange={(e) => setPaymentModal((p) => ({ ...p, amountPaid: e.target.value }))}
                  />
                </label>
                <label>
                  <span>Offline Mode *</span>
                  <select
                    value={paymentModal.paymentMethod}
                    onChange={(e) => setPaymentModal((p) => ({ ...p, paymentMethod: e.target.value }))}
                  >
                    <option value="PhonePe">PhonePe</option>
                    <option value="Cash">Liquid Cash</option>
                    <option value="GPay / UPI">GPay / UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </label>
              </div>

              <div className="adm-two-col">
                <label>
                  <span>Payment Date</span>
                  <input
                    type="date"
                    value={paymentModal.paidAt || new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setPaymentModal((p) => ({ ...p, paidAt: e.target.value }))}
                  />
                </label>
                <label>
                  <span>Transaction Ref / Notes (Optional)</span>
                  <input
                    value={paymentModal.notes}
                    onChange={(e) => setPaymentModal((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="e.g. PhonePe Txn #12345"
                  />
                </label>
              </div>

              {paymentErr && <div className="adm-error-banner">{paymentErr}</div>}

              <div className="adm-modal-actions">
                <button type="button" className="adm-btn-light" onClick={() => setPaymentModal(null)}>Cancel</button>
                <button type="submit" className="adm-btn-gold" disabled={paymentBusy}>
                  {paymentBusy ? 'Saving...' : `Save ₹${Number(paymentModal.amountPaid || 0).toLocaleString('en-IN')} Payment`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EXTRA / UNIFORM FEE MODAL */}
      {extraModalOpen && (
        <div className="adm-modal-backdrop" onClick={() => setExtraModalOpen(false)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head"><h3>Add Uniform / Extra Fee</h3><button type="button" onClick={() => setExtraModalOpen(false)}>×</button></div>
            <form className="adm-modal-form" onSubmit={handleAddExtraFee}>
              <PersonSearchPicker
                people={dashboard?.students || []}
                value={extraForm.studentUserId}
                onChange={(id) => setExtraForm((f) => ({ ...f, studentUserId: id }))}
                label="Student Search *"
                ariaLabel="Search students for extra fee"
              />
              <label>
                <span>Fee Bucket</span>
                <select value={extraForm.bucket} onChange={(e) => setExtraForm((f) => ({ ...f, bucket: e.target.value }))}>
                  <option value="uniform">Uniform Fee</option>
                  <option value="extra">Special / Costume / Exam Fee</option>
                </select>
              </label>
              <label><span>Description / Label *</span><input value={extraForm.periodLabel} onChange={(e) => setExtraForm((f) => ({ ...f, periodLabel: e.target.value }))} /></label>
              <label><span>Amount (₹) *</span><input type="number" value={extraForm.amountDue} onChange={(e) => setExtraForm((f) => ({ ...f, amountDue: e.target.value }))} /></label>
              <div className="adm-modal-actions">
                <button type="button" className="adm-btn-light" onClick={() => setExtraModalOpen(false)}>Cancel</button>
                <button type="submit" className="adm-btn-gold">Add Invoice</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DEDUCT PARTIAL PAYMENT FROM TOTAL PENDING MODAL */}
      {partialModalOpen && (
        <div className="adm-modal-backdrop" onClick={() => setPartialModalOpen(false)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head">
              <h3>Deduct Partial Payment from Pending</h3>
              <button type="button" onClick={() => setPartialModalOpen(false)}>×</button>
            </div>
            <form className="adm-modal-form" onSubmit={handleSubmitDeductPartial}>
              <PersonSearchPicker
                people={dashboard?.students || []}
                value={partialForm.studentUserId}
                onChange={(id) => setPartialForm((f) => ({ ...f, studentUserId: id }))}
                label="Student Search *"
                ariaLabel="Search students for partial payment"
              />

              {partialForm.studentUserId && (
                <div className="adm-pay-summary">
                  <span>Total Pending Balance:</span>
                  <strong>₹{getStudentTotalPending(partialForm.studentUserId).toLocaleString('en-IN')}</strong>
                </div>
              )}

              <div className="adm-two-col">
                <label>
                  <span>Partial Amount Paid (₹) *</span>
                  <input
                    type="number"
                    min={1}
                    max={partialForm.studentUserId ? Math.max(1, getStudentTotalPending(partialForm.studentUserId)) : undefined}
                    value={partialForm.amountPaid}
                    onChange={(e) => setPartialForm((f) => ({ ...f, amountPaid: e.target.value }))}
                    placeholder="e.g. 500"
                    required
                  />
                </label>
                <label>
                  <span>Payment Mode *</span>
                  <select
                    value={partialForm.paymentMethod}
                    onChange={(e) => setPartialForm((f) => ({ ...f, paymentMethod: e.target.value }))}
                  >
                    <option value="Cash">Liquid Cash</option>
                    <option value="PhonePe">PhonePe</option>
                    <option value="GPay / UPI">GPay / UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </label>
              </div>

              <div className="adm-two-col">
                <label>
                  <span>Payment Date</span>
                  <input
                    type="date"
                    value={partialForm.paidAt}
                    onChange={(e) => setPartialForm((f) => ({ ...f, paidAt: e.target.value }))}
                  />
                </label>
                <label>
                  <span>Notes (Optional)</span>
                  <input
                    value={partialForm.notes}
                    onChange={(e) => setPartialForm((f) => ({ ...f, notes: e.target.value }))}
                    placeholder="e.g. Paid half fee now"
                  />
                </label>
              </div>

              {partialErr && <div className="adm-error-banner">{partialErr}</div>}

              <div className="adm-modal-actions">
                <button type="button" className="adm-btn-light" onClick={() => setPartialModalOpen(false)}>Cancel</button>
                <button type="submit" className="adm-btn-gold" disabled={partialBusy}>
                  {partialBusy ? 'Deducting...' : 'Deduct & Save Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD OLDER / PAST FEE MODAL (For Existing Academy Students) */}
      {olderFeeModalOpen && (
        <div className="adm-modal-backdrop" onClick={() => setOlderFeeModalOpen(false)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head">
              <h3>Add Older / Past Fee Details</h3>
              <button type="button" onClick={() => setOlderFeeModalOpen(false)}>×</button>
            </div>
            <form className="adm-modal-form" onSubmit={handleAddOlderFee}>
              <PersonSearchPicker
                people={dashboard?.students || []}
                value={olderFeeForm.studentUserId}
                onChange={(id) => setOlderFeeForm((f) => ({ ...f, studentUserId: id }))}
                label="Student Search *"
                ariaLabel="Search students for older fee"
              />

              <div className="adm-two-col">
                <label>
                  <span>Fee Category</span>
                  <select
                    value={olderFeeForm.bucket}
                    onChange={(e) => setOlderFeeForm((f) => ({ ...f, bucket: e.target.value }))}
                  >
                    <option value="monthly">Monthly Fee</option>
                    <option value="uniform">Uniform Fee</option>
                    <option value="extra">Special / Event / Exam Fee</option>
                  </select>
                </label>
                <label>
                  <span>Fee Cycle / Due Date *</span>
                  <input
                    type="date"
                    value={olderFeeForm.billingCycleDate}
                    onChange={(e) => setOlderFeeForm((f) => ({ ...f, billingCycleDate: e.target.value }))}
                    required
                  />
                </label>
              </div>

              <label>
                <span>Month / Fee Description *</span>
                <input
                  value={olderFeeForm.periodLabel}
                  onChange={(e) => setOlderFeeForm((f) => ({ ...f, periodLabel: e.target.value }))}
                  placeholder="e.g. Oct 2026 Monthly Fee"
                  required
                />
              </label>

              <div className="adm-two-col">
                <label>
                  <span>Total Fee Amount (₹) *</span>
                  <input
                    type="number"
                    min={1}
                    value={olderFeeForm.amountDue}
                    onChange={(e) => setOlderFeeForm((f) => ({ ...f, amountDue: e.target.value }))}
                    required
                  />
                </label>
                <label>
                  <span>Payment Status *</span>
                  <select
                    value={olderFeeForm.status}
                    onChange={(e) => setOlderFeeForm((f) => ({ ...f, status: e.target.value }))}
                  >
                    <option value="pending">Pending (Due)</option>
                    <option value="paid">Already Paid</option>
                    <option value="partial">Partially Paid</option>
                  </select>
                </label>
              </div>

              {olderFeeForm.status !== 'pending' && (
                <div className="adm-two-col">
                  {olderFeeForm.status === 'partial' && (
                    <label>
                      <span>Amount Already Paid (₹) *</span>
                      <input
                        type="number"
                        min={1}
                        value={olderFeeForm.amountPaid}
                        onChange={(e) => setOlderFeeForm((f) => ({ ...f, amountPaid: e.target.value }))}
                        required
                      />
                    </label>
                  )}
                  <label>
                    <span>Payment Mode</span>
                    <select
                      value={olderFeeForm.paymentMethod}
                      onChange={(e) => setOlderFeeForm((f) => ({ ...f, paymentMethod: e.target.value }))}
                    >
                      <option value="Cash">Liquid Cash</option>
                      <option value="PhonePe">PhonePe</option>
                      <option value="GPay / UPI">GPay / UPI</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                    </select>
                  </label>
                  <label>
                    <span>Paid Date</span>
                    <input
                      type="date"
                      value={olderFeeForm.paidAt}
                      onChange={(e) => setOlderFeeForm((f) => ({ ...f, paidAt: e.target.value }))}
                    />
                  </label>
                </div>
              )}

              <label>
                <span>Notes (Optional)</span>
                <input
                  value={olderFeeForm.notes}
                  onChange={(e) => setOlderFeeForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="e.g. Prior academy balance / past receipt #..."
                />
              </label>

              {olderFeeErr && <div className="adm-error-banner">{olderFeeErr}</div>}

              <div className="adm-modal-actions">
                <button type="button" className="adm-btn-light" onClick={() => setOlderFeeModalOpen(false)}>Cancel</button>
                <button type="submit" className="adm-btn-gold" disabled={olderFeeBusy}>
                  {olderFeeBusy ? 'Saving...' : 'Save Older Fee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DIRECT OFFLINE PAYMENT MODAL (PhonePe / Liquid Cash — Immediate Portal Receipt) */}
      {directPayModalOpen && (
        <div className="adm-modal-backdrop" onClick={() => setDirectPayModalOpen(false)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head">
              <h3>Record Offline Payment (Cash / PhonePe)</h3>
              <button type="button" onClick={() => setDirectPayModalOpen(false)}>×</button>
            </div>
            <form className="adm-modal-form" onSubmit={handleCreateDirectOfflinePayment}>
              <PersonSearchPicker
                people={dashboard?.students || []}
                value={directPayForm.studentUserId}
                onChange={(id) => setDirectPayForm((f) => ({ ...f, studentUserId: id }))}
                label="Student Search *"
                ariaLabel="Search students for offline payment"
              />

              <div className="adm-two-col">
                <label>
                  <span>Payment Type</span>
                  <select
                    value={directPayForm.bucket}
                    onChange={(e) => setDirectPayForm((f) => ({ ...f, bucket: e.target.value }))}
                  >
                    <option value="monthly">Monthly Fee</option>
                    <option value="advance">Advance Payment</option>
                    <option value="uniform">Uniform Fee</option>
                    <option value="extra">Special / Event / Exam Fee</option>
                  </select>
                </label>
                <label>
                  <span>Offline Mode *</span>
                  <select
                    value={directPayForm.paymentMethod}
                    onChange={(e) => setDirectPayForm((f) => ({ ...f, paymentMethod: e.target.value }))}
                  >
                    <option value="PhonePe">PhonePe</option>
                    <option value="Cash">Liquid Cash</option>
                    <option value="GPay / UPI">GPay / UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </label>
              </div>

              <div className="adm-two-col">
                <label>
                  <span>For Month / Description *</span>
                  <input
                    value={directPayForm.periodLabel}
                    onChange={(e) => setDirectPayForm((f) => ({ ...f, periodLabel: e.target.value }))}
                    placeholder="e.g. Dec 2026 Monthly Fee"
                    required
                  />
                </label>
                <label>
                  <span>Payment Date</span>
                  <input
                    type="date"
                    value={directPayForm.paidAt || new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setDirectPayForm((f) => ({ ...f, paidAt: e.target.value }))}
                  />
                </label>
              </div>

              <div className="adm-two-col">
                <label>
                  <span>Amount Paid Offline (₹) *</span>
                  <input
                    type="number"
                    min={1}
                    value={directPayForm.amountPaid}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDirectPayForm((f) => ({
                        ...f,
                        amountPaid: val,
                        totalAmount: Number(f.totalAmount || 0) < Number(val || 0) || f.totalAmount === f.amountPaid ? val : f.totalAmount,
                      }));
                    }}
                    required
                  />
                </label>
                <label>
                  <span>Total Fee Amount (₹)</span>
                  <input
                    type="number"
                    min={1}
                    value={directPayForm.totalAmount}
                    onChange={(e) => setDirectPayForm((f) => ({ ...f, totalAmount: e.target.value }))}
                    placeholder="Same as paid if full payment"
                  />
                  <small style={{ color: '#64748b', fontSize: '0.72rem' }}>
                    Keep equal to paid amount for Full Paid, or enter higher total (e.g. 4000) to record Partial payment.
                  </small>
                </label>
              </div>

              <label>
                <span>Transaction Ref / Notes (Optional)</span>
                <input
                  value={directPayForm.notes}
                  onChange={(e) => setDirectPayForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="e.g. PhonePe UTR #9911 or Cash received at desk"
                />
              </label>

              {directPayErr && <div className="adm-error-banner">{directPayErr}</div>}

              <div className="adm-modal-actions">
                <button type="button" className="adm-btn-light" onClick={() => setDirectPayModalOpen(false)}>Cancel</button>
                <button type="submit" className="adm-btn-gold" disabled={directPayBusy}>
                  {directPayBusy ? 'Recording...' : `Record ₹${Number(directPayForm.amountPaid || 0).toLocaleString('en-IN')} Payment`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE BATCH MODAL */}
      {batchModalOpen && (
        <div className="adm-modal-backdrop" onClick={() => setBatchModalOpen(false)}>
          <div className="adm-modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head"><h3>Create Class Batch</h3><button type="button" onClick={() => setBatchModalOpen(false)}>×</button></div>
            <form className="adm-modal-form" onSubmit={handleCreateBatch}>
              <div className="adm-two-col">
                <label>
                  <span>Branch</span>
                  <select value={batchForm.branchId} disabled={!isSuperAdmin} onChange={(e) => setBatchForm((f) => ({ ...f, branchId: e.target.value }))}>
                    {(dashboard?.branches || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </label>
                <label>
                  <span>Assigned Master</span>
                  <select value={batchForm.masterUserId} onChange={(e) => setBatchForm((f) => ({ ...f, masterUserId: e.target.value }))}>
                    <option value="">Select Master</option>
                    {(dashboard?.masters || []).map((m) => <option key={m.id} value={m.id}>{m.fullName} ({m.branchName})</option>)}
                  </select>
                </label>
              </div>
              <div className="adm-two-col">
                <label><span>Batch Name *</span><input required placeholder="e.g. Evening Kuchipudi Group A" value={batchForm.name} onChange={(e) => setBatchForm((f) => ({ ...f, name: e.target.value }))} /></label>
                <label>
                  <span>Course</span>
                  <select value={batchForm.courseName} onChange={(e) => setBatchForm((f) => ({ ...f, courseName: e.target.value }))}>
                    {COURSE_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
              </div>
              <div className="adm-two-col">
                <label><span>Schedule Days</span><input value={batchForm.scheduleDays} onChange={(e) => setBatchForm((f) => ({ ...f, scheduleDays: e.target.value }))} /></label>
                <label><span>Timing</span><input value={`${batchForm.startTime} - ${batchForm.endTime}`} onChange={(e) => {
                  const [st, en] = e.target.value.split('-');
                  setBatchForm((f) => ({ ...f, startTime: (st || '').trim(), endTime: (en || '').trim() }));
                }} /></label>
              </div>
              <div>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 6 }}>Assign Active Students</span>
                <div className="adm-course-checks">
                  {(dashboard?.students || []).filter((s) => s.status === 'active').map((s) => (
                    <label key={s.id} className="adm-check-pill">
                      <input
                        type="checkbox"
                        checked={batchForm.studentIds.includes(s.id)}
                        onChange={() => toggleCourseIn(setBatchForm, 'studentIds', s.id)}
                      />
                      <span>{s.fullName} ({s.academyId})</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="adm-modal-actions">
                <button type="button" className="adm-btn-light" onClick={() => setBatchModalOpen(false)}>Cancel</button>
                <button type="submit" className="adm-btn-gold">Create Batch</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SET MASTER SALARY MODAL */}
      {salaryTarget && (
        <div className="adm-modal-backdrop" onClick={() => setSalaryTarget(null)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head"><h3>Assign Monthly Salary</h3><button type="button" onClick={() => setSalaryTarget(null)}>×</button></div>
            <form className="adm-modal-form" onSubmit={handleSaveSalary}>
              <p style={{ margin: 0, fontSize: '0.86rem' }}>Master: <strong>{salaryTarget.fullName}</strong> ({salaryTarget.academyId})</p>
              <label>
                <span>Monthly Salary (₹)</span>
                <input type="number" value={salaryInput} onChange={(e) => setSalaryInput(e.target.value)} required />
              </label>
              <div className="adm-modal-actions">
                <button type="button" className="adm-btn-light" onClick={() => setSalaryTarget(null)}>Cancel</button>
                <button type="submit" className="adm-btn-gold">Save Salary</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DIRECT MASTER ENTRY MODAL (Super Admin) */}
      {directMasterModalOpen && isSuperAdmin && (
        <div className="adm-modal-backdrop" onClick={() => setDirectMasterModalOpen(false)}>
          <div className="adm-modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head">
              <h3>On-Site Direct Master Entry</h3>
              <button type="button" onClick={() => setDirectMasterModalOpen(false)}>×</button>
            </div>
            <form className="adm-modal-form" onSubmit={handleCreateDirectMaster} autoComplete="off" noValidate>
              <div className="adm-photo-row">
                <div className="adm-photo-box">
                  {directMasterPhoto ? <img src={directMasterPhoto} alt="Master preview" /> : <Icon name="user" size={30} />}
                </div>
                <div className="adm-photo-actions">
                  <label className="adm-btn-light sm adm-upload-lbl">
                    <Icon name="upload" size={14} />
                    <span>Upload Photo</span>
                    <input type="file" accept="image/*" onChange={handleDirectPhotoPick(setDirectMasterPhoto, setDirectMasterPhotoFile)} hidden />
                  </label>
                  <label className="adm-btn-light sm adm-upload-lbl">
                    <Icon name="image" size={14} />
                    <span>Take Camera Photo</span>
                    <input type="file" accept="image/*" capture="user" onChange={handleDirectPhotoPick(setDirectMasterPhoto, setDirectMasterPhotoFile)} hidden />
                  </label>
                  {directMasterPhoto && (
                    <button type="button" className="adm-btn-light sm" onClick={() => { setDirectMasterPhoto(null); setDirectMasterPhotoFile(null); }}>
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <div className="adm-two-col">
                <label>
                  <span>Branch *</span>
                  <select
                    value={directMasterForm.branch_id}
                    onChange={(e) => setDirectMasterForm((f) => ({ ...f, branch_id: e.target.value }))}
                  >
                    {(dashboard?.branches || []).map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Joining Date</span>
                  <input type="date" value={directMasterForm.joining_date} onChange={(e) => setDirectMasterForm((f) => ({ ...f, joining_date: e.target.value }))} />
                </label>
              </div>

              <div className="adm-two-col">
                <label><span>Full Name *</span><input autoComplete="off" value={directMasterForm.full_name} onChange={(e) => setDirectMasterForm((f) => ({ ...f, full_name: e.target.value }))} /></label>
                <label><span>Mobile Number *</span><input autoComplete="off" inputMode="numeric" maxLength={10} value={directMasterForm.mobile_number} onChange={(e) => setDirectMasterForm((f) => ({ ...f, mobile_number: e.target.value }))} /></label>
              </div>

              <div className="adm-two-col">
                <label><span>Email (Optional)</span><input type="email" autoComplete="off" value={directMasterForm.email} onChange={(e) => setDirectMasterForm((f) => ({ ...f, email: e.target.value }))} /></label>
                <label>
                  <span>Blood Group</span>
                  <select value={directMasterForm.blood_group} onChange={(e) => setDirectMasterForm((f) => ({ ...f, blood_group: e.target.value }))}>
                    <option value="">Select blood group</option>
                    {BLOOD_GROUP_OPTIONS.map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="adm-two-col">
                <label><span>Initial Portal Password *</span><PasswordInput name="direct_master_pw" autoComplete="new-password" value={directMasterForm.password} onChange={(e) => setDirectMasterForm((f) => ({ ...f, password: e.target.value }))} /></label>
                <label>
                  <span>Monthly Salary (₹, Optional)</span>
                  <input type="number" min={0} value={directMasterForm.monthly_salary} onChange={(e) => setDirectMasterForm((f) => ({ ...f, monthly_salary: e.target.value }))} placeholder="e.g. 25000" />
                </label>
              </div>

              <label>
                <span>Specialization *</span>
                <select
                  value={directMasterForm.specialization}
                  onChange={(e) => setDirectMasterForm((f) => ({ ...f, specialization: e.target.value }))}
                >
                  <option value="">Select specialization</option>
                  {SPECIALIZATION_GROUPS.map((grp) => (
                    <optgroup key={grp.group} label={grp.group}>
                      {grp.options.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>

              {directMasterErr && <div className="adm-error-banner">{directMasterErr}</div>}

              <div className="adm-modal-actions">
                <button type="button" className="adm-btn-light" onClick={() => setDirectMasterModalOpen(false)}>Cancel</button>
                <button type="submit" className="adm-btn-gold" disabled={directMasterBusy}>{directMasterBusy ? 'Creating...' : 'Create Active Master'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT STUDENT PROFILE MODAL (Super Admin) */}
      {editStudentForm && isSuperAdmin && (
        <div className="adm-modal-backdrop" onClick={() => setEditStudentForm(null)}>
          <div className="adm-modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head">
              <h3>Edit Student Profile · {editStudentForm.academyId}</h3>
              <button type="button" onClick={() => setEditStudentForm(null)}>×</button>
            </div>
            <form className="adm-modal-form" onSubmit={handleSaveStudentEdit} noValidate>
              <div className="adm-two-col">
                <label>
                  <span>Branch *</span>
                  <select value={editStudentForm.branch_id} onChange={(e) => setEditStudentForm((f) => ({ ...f, branch_id: e.target.value }))}>
                    {(dashboard?.branches || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </label>
                <label>
                  <span>Account Status</span>
                  <select value={editStudentForm.status} onChange={(e) => setEditStudentForm((f) => ({ ...f, status: e.target.value }))}>
                    <option value="active">Active</option>
                    <option value="pending_approval">Pending Approval</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
              </div>

              <div className="adm-two-col">
                <label><span>Full Name *</span><input value={editStudentForm.full_name} onChange={(e) => setEditStudentForm((f) => ({ ...f, full_name: e.target.value }))} /></label>
                <label><span>Mobile Number *</span><input maxLength={10} value={editStudentForm.mobile_number} onChange={(e) => setEditStudentForm((f) => ({ ...f, mobile_number: e.target.value }))} /></label>
              </div>

              <div className="adm-two-col">
                <label><span>Email</span><input type="email" value={editStudentForm.email} onChange={(e) => setEditStudentForm((f) => ({ ...f, email: e.target.value }))} /></label>
                <label><span>Reset Password (Optional)</span><PasswordInput placeholder="Leave blank to keep existing" value={editStudentForm.password} onChange={(e) => setEditStudentForm((f) => ({ ...f, password: e.target.value }))} /></label>
              </div>

              <div className="adm-two-col">
                <label>
                  <span>Gender</span>
                  <select value={editStudentForm.gender} onChange={(e) => setEditStudentForm((f) => ({ ...f, gender: e.target.value }))}>
                    <option value="">Select</option>
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
                <label><span>Date of Birth</span><input type="date" value={editStudentForm.date_of_birth} onChange={(e) => setEditStudentForm((f) => ({ ...f, date_of_birth: e.target.value }))} /></label>
              </div>

              <div className="adm-two-col">
                <label><span>Parent / Guardian Name</span><input value={editStudentForm.guardian_name} onChange={(e) => setEditStudentForm((f) => ({ ...f, guardian_name: e.target.value }))} /></label>
                <label>
                  <span>Relationship</span>
                  <select value={editStudentForm.guardian_rel} onChange={(e) => setEditStudentForm((f) => ({ ...f, guardian_rel: e.target.value }))}>
                    <option value="">Select</option>
                    <option value="Father">Father</option>
                    <option value="Mother">Mother</option>
                    <option value="Guardian">Guardian</option>
                  </select>
                </label>
              </div>

              <div className="adm-two-col">
                <label><span>Alternate Mobile</span><input maxLength={10} value={editStudentForm.alt_mobile} onChange={(e) => setEditStudentForm((f) => ({ ...f, alt_mobile: e.target.value }))} /></label>
                <label>
                  <span>Blood Group</span>
                  <select value={editStudentForm.blood_group} onChange={(e) => setEditStudentForm((f) => ({ ...f, blood_group: e.target.value }))}>
                    <option value="">Select blood group</option>
                    {BLOOD_GROUP_OPTIONS.map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </label>
              </div>

              <label><span>Joining Date</span><input type="date" value={editStudentForm.joining_date} onChange={(e) => setEditStudentForm((f) => ({ ...f, joining_date: e.target.value }))} /></label>

              <label><span>Address</span><textarea rows={2} value={editStudentForm.address} onChange={(e) => setEditStudentForm((f) => ({ ...f, address: e.target.value }))} /></label>

              <div>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#334155', display: 'block', marginBottom: 6 }}>Enrolled Courses</span>
                <CoursePickerGrid
                  selected={editStudentForm.courses}
                  onToggle={(c) => toggleCourseIn(setEditStudentForm, 'courses', c)}
                />
              </div>

              <div className="adm-two-col">
                <label>
                  <span>Actual Monthly Fee (₹)</span>
                  <input
                    type="number"
                    min={0}
                    value={editStudentForm.monthly_amount}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditStudentForm((f) => ({
                        ...f,
                        monthly_amount: val,
                        fee_after_concession:
                          f.fee_after_concession === '' || f.fee_after_concession === f.monthly_amount
                            ? val
                            : f.fee_after_concession,
                      }));
                    }}
                  />
                </label>
                <label>
                  <span>Fee After Concession (₹)</span>
                  <input
                    type="number"
                    min={0}
                    value={editStudentForm.fee_after_concession ?? ''}
                    onChange={(e) => setEditStudentForm((f) => ({ ...f, fee_after_concession: e.target.value }))}
                  />
                </label>
              </div>

              <div className="adm-two-col">
                <label><span>Billing Cycle Day (1–28)</span><input type="number" min={1} max={28} value={editStudentForm.cycle_day} onChange={(e) => setEditStudentForm((f) => ({ ...f, cycle_day: e.target.value }))} /></label>
                <label><span>Concession Notes</span><input value={editStudentForm.concession_notes} onChange={(e) => setEditStudentForm((f) => ({ ...f, concession_notes: e.target.value }))} /></label>
              </div>

              <div className="adm-edit-awards-box">
                <div className="adm-edit-awards-head">
                  <span>Awards &amp; Achievements</span>
                  <button type="button" className="adm-btn-light sm" onClick={addEditStudentAwardRow}>
                    + Add Award
                  </button>
                </div>

                {/* Competition Level Checklist Dropdown */}
                {(() => {
                  const stats = editStudentForm.competitionStats || defaultCompetitionStats();
                  const totalPart = stats.reduce((s, r) => s + Number(r.participations || 0), 0);
                  const totalWon = stats.reduce((s, r) => s + Number(r.won || 0), 0);
                  const updateStat = (idx, patch) => {
                    setEditStudentForm((prev) => {
                      if (!prev) return prev;
                      const next = (prev.competitionStats || defaultCompetitionStats()).map((item, i) =>
                        i === idx ? { ...item, ...patch } : item
                      );
                      return { ...prev, competitionStats: next };
                    });
                  };
                  return (
                    <div
                      style={{
                        border: '1px solid #cbd5e1',
                        borderRadius: 8,
                        background: '#f8fafc',
                        marginBottom: 10,
                        overflow: 'hidden',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setEditStudentForm((prev) =>
                            prev ? { ...prev, compChecklistOpen: !prev.compChecklistOpen } : prev
                          )
                        }
                        style={{
                          width: '100%',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '9px 12px',
                          background: '#fff',
                          border: 'none',
                          borderBottom: editStudentForm.compChecklistOpen ? '1px solid #e2e8f0' : 'none',
                          cursor: 'pointer',
                          fontSize: '0.84rem',
                          fontWeight: 600,
                          color: '#0f172a',
                          textAlign: 'left',
                        }}
                      >
                        <span>
                          Competition Level Checklist (Total Participations: {totalPart} / Total Won: {totalWon})
                        </span>
                        <span style={{ fontSize: '0.78rem', color: '#475569' }}>
                          {editStudentForm.compChecklistOpen ? '▲ Hide' : '▼ Select'}
                        </span>
                      </button>

                      {editStudentForm.compChecklistOpen && (
                        <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '1fr 82px 82px',
                              gap: 8,
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              color: '#64748b',
                              paddingBottom: 4,
                              borderBottom: '1px solid #e2e8f0',
                            }}
                          >
                            <span>Competition Level (Tick = Participated)</span>
                            <span style={{ textAlign: 'center' }}>Won</span>
                            <span style={{ textAlign: 'center' }}>Participations</span>
                          </div>
                          {stats.map((row, idx) => (
                            <div
                              key={row.level}
                              style={{
                                display: 'grid',
                                gridTemplateColumns: '1fr 82px 82px',
                                gap: 8,
                                alignItems: 'center',
                              }}
                            >
                              <label
                                style={{
                                  display: 'flex',
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 8,
                                  cursor: 'pointer',
                                  fontSize: '0.83rem',
                                  color: '#1e293b',
                                  margin: 0,
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={Boolean(row.participated)}
                                  style={{ width: 16, height: 16, margin: 0 }}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    updateStat(idx, {
                                      participated: checked,
                                      participations: checked ? Math.max(1, Number(row.participations || 0)) : 0,
                                      won: checked ? Number(row.won || 0) : 0,
                                    });
                                  }}
                                />
                                <span>{row.level}</span>
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={row.won}
                                aria-label={`${row.level} Won`}
                                style={{ textAlign: 'center', padding: '5px 6px' }}
                                onChange={(e) => {
                                  const w = Math.max(0, Math.round(Number(e.target.value || 0)));
                                  const p = Math.max(Number(row.participations || 0), w);
                                  updateStat(idx, {
                                    won: w,
                                    participations: p,
                                    participated: p > 0 || w > 0,
                                  });
                                }}
                              />
                              <input
                                type="number"
                                min={0}
                                value={row.participations}
                                aria-label={`${row.level} Participations`}
                                style={{ textAlign: 'center', padding: '5px 6px' }}
                                onChange={(e) => {
                                  const p = Math.max(0, Math.round(Number(e.target.value || 0)));
                                  const w = Math.min(Number(row.won || 0), p);
                                  updateStat(idx, {
                                    participations: p,
                                    won: w,
                                    participated: p > 0,
                                  });
                                }}
                              />
                            </div>
                          ))}
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              paddingTop: 8,
                              marginTop: 2,
                              borderTop: '1px solid #cbd5e1',
                              fontSize: '0.84rem',
                              fontWeight: 700,
                              color: '#0f172a',
                            }}
                          >
                            <span>Total Participations / Total Won</span>
                            <span>{totalPart} Participations / {totalWon} Won</span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {(editStudentForm.existingAwards || []).length > 0 && (
                  <ul className="adm-existing-awards">
                    {editStudentForm.existingAwards.map((aw) => (
                      <li key={aw.id}>
                        <strong>{aw.title}</strong>
                        <small>
                          {String(aw.category || 'certificate').replace('_', ' ')}
                          {aw.eventName ? ` · ${aw.eventName}` : ''}
                          {aw.awardDate ? ` · ${formatDate(aw.awardDate)}` : ''}
                        </small>
                      </li>
                    ))}
                  </ul>
                )}

                {(editStudentForm.newAwards || []).length === 0 ? (
                  <small style={{ color: '#64748b', fontSize: '0.78rem' }}>
                    Click &ldquo;+ Add Award&rdquo; to attach a new award, medal, shawl, or certificate when saving.
                  </small>
                ) : (
                  <div className="adm-new-awards-list">
                    {editStudentForm.newAwards.map((aw, idx) => (
                      <div key={idx} className="adm-new-award-card">
                        <div className="adm-new-award-top">
                          <strong>New Award #{idx + 1}</strong>
                          <button type="button" className="adm-btn-light sm" onClick={() => removeEditStudentAwardRow(idx)}>
                            Remove
                          </button>
                        </div>
                        <div className="adm-two-col">
                          <label>
                            <span>Award Title *</span>
                            <input
                              value={aw.title}
                              onChange={(e) => updateEditStudentAwardRow(idx, 'title', e.target.value)}
                              placeholder="e.g. 1st Prize State Level Kuchipudi"
                            />
                          </label>
                          <label>
                            <span>Category</span>
                            <select value={aw.category} onChange={(e) => updateEditStudentAwardRow(idx, 'category', e.target.value)}>
                              <option value="first_prize">First Prize</option>
                              <option value="medal">Best Performance / Medal</option>
                              <option value="competition">Competition Participation</option>
                              <option value="shawl">Special Honour / Shawl</option>
                              <option value="memento">Memento / Trophy</option>
                              <option value="certificate">Certificate</option>
                            </select>
                          </label>
                        </div>
                        <div className="adm-two-col">
                          <label>
                            <span>Event Name</span>
                            <input
                              value={aw.eventName}
                              onChange={(e) => updateEditStudentAwardRow(idx, 'eventName', e.target.value)}
                              placeholder="e.g. Annual Cultural Fest"
                            />
                          </label>
                          <label>
                            <span>Award Date</span>
                            <input
                              type="date"
                              value={aw.awardDate}
                              onChange={(e) => updateEditStudentAwardRow(idx, 'awardDate', e.target.value)}
                            />
                          </label>
                        </div>
                        <label>
                          <span>Notes (Optional)</span>
                          <input
                            value={aw.notes}
                            onChange={(e) => updateEditStudentAwardRow(idx, 'notes', e.target.value)}
                            placeholder="Additional remarks..."
                          />
                        </label>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {editStudentErr && <div className="adm-error-banner">{editStudentErr}</div>}

              <div className="adm-modal-actions">
                <button type="button" className="adm-btn-light" onClick={() => setEditStudentForm(null)}>Cancel</button>
                <button type="submit" className="adm-btn-gold" disabled={editStudentBusy}>{editStudentBusy ? 'Saving...' : 'Save Student Changes'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MASTER PROFILE MODAL (Super Admin) */}
      {editMasterForm && isSuperAdmin && (
        <div className="adm-modal-backdrop" onClick={() => setEditMasterForm(null)}>
          <div className="adm-modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head">
              <h3>Edit Master Profile · {editMasterForm.academyId}</h3>
              <button type="button" onClick={() => setEditMasterForm(null)}>×</button>
            </div>
            <form className="adm-modal-form" onSubmit={handleSaveMasterEdit} noValidate>
              <div className="adm-two-col">
                <label>
                  <span>Branch *</span>
                  <select value={editMasterForm.branch_id} onChange={(e) => setEditMasterForm((f) => ({ ...f, branch_id: e.target.value }))}>
                    {(dashboard?.branches || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </label>
                <label>
                  <span>Account Status</span>
                  <select value={editMasterForm.status} onChange={(e) => setEditMasterForm((f) => ({ ...f, status: e.target.value }))}>
                    <option value="active">Active</option>
                    <option value="pending_approval">Pending Approval</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
              </div>

              <div className="adm-two-col">
                <label><span>Full Name *</span><input value={editMasterForm.full_name} onChange={(e) => setEditMasterForm((f) => ({ ...f, full_name: e.target.value }))} /></label>
                <label><span>Mobile Number *</span><input maxLength={10} value={editMasterForm.mobile_number} onChange={(e) => setEditMasterForm((f) => ({ ...f, mobile_number: e.target.value }))} /></label>
              </div>

              <div className="adm-two-col">
                <label><span>Email</span><input type="email" value={editMasterForm.email} onChange={(e) => setEditMasterForm((f) => ({ ...f, email: e.target.value }))} /></label>
                <label><span>Reset Password (Optional)</span><PasswordInput placeholder="Leave blank to keep existing" value={editMasterForm.password} onChange={(e) => setEditMasterForm((f) => ({ ...f, password: e.target.value }))} /></label>
              </div>

              <div className="adm-two-col">
                <label>
                  <span>Specialization</span>
                  <select value={editMasterForm.specialization} onChange={(e) => setEditMasterForm((f) => ({ ...f, specialization: e.target.value }))}>
                    <option value="">Select specialization</option>
                    {SPECIALIZATION_GROUPS.map((grp) => (
                      <optgroup key={grp.group} label={grp.group}>
                        {grp.options.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <label><span>Monthly Salary (₹)</span><input type="number" min={0} value={editMasterForm.monthly_salary} onChange={(e) => setEditMasterForm((f) => ({ ...f, monthly_salary: e.target.value }))} /></label>
              </div>

              <div className="adm-two-col">
                <label><span>Joining Date</span><input type="date" value={editMasterForm.joining_date} onChange={(e) => setEditMasterForm((f) => ({ ...f, joining_date: e.target.value }))} /></label>
                <label>
                  <span>Blood Group</span>
                  <select value={editMasterForm.blood_group} onChange={(e) => setEditMasterForm((f) => ({ ...f, blood_group: e.target.value }))}>
                    <option value="">Select blood group</option>
                    {BLOOD_GROUP_OPTIONS.map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </label>
              </div>

              {editMasterErr && <div className="adm-error-banner">{editMasterErr}</div>}

              <div className="adm-modal-actions">
                <button type="button" className="adm-btn-light" onClick={() => setEditMasterForm(null)}>Cancel</button>
                <button type="submit" className="adm-btn-gold" disabled={editMasterBusy}>{editMasterBusy ? 'Saving...' : 'Save Master Changes'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECORD AWARD MODAL */}
      {awardModalOpen && (
        <div className="adm-modal-backdrop" onClick={() => setAwardModalOpen(false)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head"><h3>Record Academy Award</h3><button type="button" onClick={() => setAwardModalOpen(false)}>×</button></div>
            <form className="adm-modal-form" onSubmit={handleCreateAward}>
              <label>
                <span>Recipient Type</span>
                <select
                  value={awardForm.recipientType}
                  onChange={(e) => {
                    const rt = e.target.value;
                    setAwardRecipientSearch('');
                    setAwardForm((f) => ({ ...f, recipientType: rt, userId: '' }));
                  }}
                >
                  <option value="student">Student</option>
                  <option value="master">Master / Instructor</option>
                </select>
              </label>

              <div className="adm-recipient-picker">
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#334155' }}>
                  Recipient Search * ({awardForm.recipientType === 'master' ? 'Master' : 'Student'})
                </span>
                {selectedAwardRecipient ? (
                  <div className="adm-recipient-chip">
                    <span>
                      <strong>{selectedAwardRecipient.fullName}</strong> ({selectedAwardRecipient.academyId})
                      {selectedAwardRecipient.branchName ? ` · ${selectedAwardRecipient.branchName}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAwardForm((f) => ({ ...f, userId: '' }));
                        setAwardRecipientSearch('');
                      }}
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      type="search"
                      value={awardRecipientSearch}
                      onChange={(e) => setAwardRecipientSearch(e.target.value)}
                      placeholder={`Search ${awardForm.recipientType === 'master' ? 'master' : 'student'} by name, Academy ID, mobile, or branch...`}
                    />
                    <div className="adm-recipient-results" role="listbox" aria-label="Search recipients">
                      {filteredAwardRecipients.length === 0 ? (
                        <div style={{ padding: '10px 12px', fontSize: '0.82rem', color: '#64748b' }}>
                          No matching {awardForm.recipientType === 'master' ? 'masters' : 'students'} found.
                        </div>
                      ) : (
                        filteredAwardRecipients.map((u) => (
                          <button
                            type="button"
                            key={u.id}
                            className="adm-recipient-item"
                            onClick={() => {
                              setAwardForm((f) => ({ ...f, userId: String(u.id) }));
                              setAwardRecipientSearch('');
                            }}
                          >
                            <span>
                              <strong>{u.fullName}</strong> <small>({u.academyId})</small>
                            </span>
                            <small>{u.branchName || 'Branch'} · {u.mobileNumber}</small>
                          </button>
                        ))
                      )}
                    </div>
                  </>
                )}
              </div>

              <label><span>Award Title *</span><input required value={awardForm.title} onChange={(e) => setAwardForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. 1st Prize State Level Kuchipudi" /></label>
              <label>
                <span>Category</span>
                <select value={awardForm.category} onChange={(e) => setAwardForm((f) => ({ ...f, category: e.target.value }))}>
                  <option value="first_prize">First Prize</option>
                  <option value="medal">Best Performance / Medal</option>
                  <option value="competition">Competition Participation</option>
                  <option value="shawl">Special Honour / Shawl</option>
                  <option value="memento">Memento / Trophy</option>
                  <option value="certificate">Certificate</option>
                </select>
              </label>

              <div className="adm-two-col">
                <label>
                  <span>Event Name</span>
                  <input
                    value={awardForm.eventName}
                    onChange={(e) => setAwardForm((f) => ({ ...f, eventName: e.target.value }))}
                    placeholder="e.g. State Cultural Fest"
                  />
                </label>
                <label>
                  <span>Award Date</span>
                  <input
                    type="date"
                    value={awardForm.awardDate}
                    onChange={(e) => setAwardForm((f) => ({ ...f, awardDate: e.target.value }))}
                  />
                </label>
              </div>

              <div className="adm-modal-actions">
                <button type="button" className="adm-btn-light" onClick={() => setAwardModalOpen(false)}>Cancel</button>
                <button type="submit" className="adm-btn-gold">Save Award</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WHATSAPP REMINDERS DRAWER / MODAL */}
      {waModalOpen && (
        <div className="adm-modal-backdrop" onClick={() => setWaModalOpen(false)}>
          <div className="adm-modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head"><h3>WhatsApp Fee Reminders &amp; Announcements</h3><button type="button" onClick={() => setWaModalOpen(false)}>×</button></div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <button
                type="button"
                className={waMode === 'pending_fees' ? 'adm-btn-gold sm' : 'adm-btn-light sm'}
                onClick={() => { setWaMode('pending_fees'); handleGenerateWhatsApp('pending_fees'); }}
              >
                Pending Fee Reminders
              </button>
              <button
                type="button"
                className={waMode === 'custom' ? 'adm-btn-gold sm' : 'adm-btn-light sm'}
                onClick={() => setWaMode('custom')}
              >
                Custom Parent Announcement
              </button>
            </div>
            {waMode === 'custom' && (
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <input
                  style={{ flex: 1, padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                  placeholder="Type announcement to all active parents..."
                  value={waCustomText}
                  onChange={(e) => setWaCustomText(e.target.value)}
                />
                <button type="button" className="adm-btn-gold sm" onClick={() => handleGenerateWhatsApp('custom')}>Generate Links</button>
              </div>
            )}

            {waBusy ? (
              <p>Building WhatsApp messages...</p>
            ) : waLinks.length === 0 ? (
              <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No pending parent fee reminders found for the current filter.</p>
            ) : (
              <div style={{ maxHeight: 280, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {waLinks.map((item) => (
                  <div key={item.studentUserId} className="adm-lookup-row">
                    <div>
                      <strong>{item.fullName} ({item.academyId})</strong>
                      <small style={{ display: 'block', color: '#64748b' }}>{item.message}</small>
                    </div>
                    {item.whatsappUrl && (
                      <a href={item.whatsappUrl} target="_blank" rel="noreferrer" className="adm-btn-gold sm" style={{ textDecoration: 'none', whiteSpace: 'nowrap' }}>
                        Send WhatsApp →
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADD ADMIN MODAL */}
      {adminModalRole && (
        <div className="adm-modal-backdrop" onClick={() => setAdminModalRole(null)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-head">
              <h3>{adminModalRole === 'super_admin' ? 'Add Super Admin' : 'Add Branch Admin'}</h3>
              <button type="button" onClick={() => setAdminModalRole(null)}>×</button>
            </div>
            <form onSubmit={handleCreateAdmin} className="adm-modal-form" noValidate>
              {adminForm.role === 'branch_admin' && (
                <label>
                  <span>Assigned Branch *</span>
                  <select value={adminForm.branch_id} onChange={(e) => setAdminForm((f) => ({ ...f, branch_id: e.target.value }))}>
                    <option value="">Select Branch</option>
                    {(dashboard?.branches || []).map((b) => <option key={b.id} value={b.id}>{b.name} (Code {b.baseCode})</option>)}
                  </select>
                  {adminErrors.branch_id && <small className="adm-field-err">{adminErrors.branch_id}</small>}
                </label>
              )}
              <label><span>Full Name *</span><input value={adminForm.full_name} onChange={(e) => setAdminForm((f) => ({ ...f, full_name: e.target.value }))} /></label>
              <label><span>Mobile Number *</span><input maxLength={10} value={adminForm.mobile_number} onChange={(e) => setAdminForm((f) => ({ ...f, mobile_number: e.target.value }))} /></label>
              <label><span>Email</span><input type="email" value={adminForm.email} onChange={(e) => setAdminForm((f) => ({ ...f, email: e.target.value }))} /></label>
              <label><span>Password *</span><PasswordInput value={adminForm.password} onChange={(e) => setAdminForm((f) => ({ ...f, password: e.target.value }))} /></label>
              {adminSubmitError && <div className="adm-error-banner">{adminSubmitError}</div>}
              <div className="adm-modal-actions">
                <button type="button" className="adm-btn-light" onClick={() => setAdminModalRole(null)}>Cancel</button>
                <button type="submit" className="adm-btn-gold" disabled={adminSubmitting}>{adminSubmitting ? 'Creating...' : 'Create Account'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ProgressCardModal
        open={Boolean(progressStudentId)}
        onClose={() => setProgressStudentId(null)}
        studentId={progressStudentId}
        viewerRole={currentUser?.role}
      />
    </div>
  );
}
