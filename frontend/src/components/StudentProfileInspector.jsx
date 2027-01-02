import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import Icon from './Icon.jsx';
import { computeGrade, summarizeAwards } from '../utils/awardsSummary.js';

function formatInspectorDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function awardIcon(category) {
  switch (category) {
    case 'first_prize':
      return '🥇';
    case 'competition':
      return '🏆';
    case 'medal':
      return '🏅';
    case 'shawl':
    case 'memento':
      return '🎁';
    case 'certificate':
    default:
      return '📜';
  }
}

export default function StudentProfileInspector({
  data,
  loading,
  error,
  branches = [],
  isSuperAdmin,
  busyInvoiceId,
  onClear,
  onAddStudent,
  onEditProfile,
  onMarkReceived,
  onDeductPartial,
  onBranchSelect,
  onGenerateProgressCard,
  onEditStudent,
}) {
  const [qrUrl, setQrUrl] = useState('');

  const profile = data?.profile;

  useEffect(() => {
    if (!profile?.academyId) {
      setQrUrl('');
      return undefined;
    }
    let active = true;
    const payload = `${profile.academyId} | ${profile.fullName} | ${profile.branchName || 'RRA'}`;
    QRCode.toDataURL(payload, {
      width: 112,
      margin: 1,
      color: { dark: '#1e1035', light: '#ffffff' },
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
  }, [profile?.academyId, profile?.fullName, profile?.branchName]);

  if (loading) {
    return (
      <div className="spi-shell">
        <div className="spi-skeleton-card">
          <div className="spi-sk-bar lg" />
          <div className="spi-sk-grid">
            <div className="spi-sk-box" />
            <div className="spi-sk-box" />
            <div className="spi-sk-box" />
          </div>
          <p className="spi-sk-note">Loading live Student Profile from PostgreSQL...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="spi-shell">
        <div className="adm-error-banner" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{error}</span>
          <button type="button" className="adm-btn-light sm" onClick={onClear}>Back to Overview</button>
        </div>
      </div>
    );
  }

  if (!profile) return null;

  const enrollments = data.enrollments || [];
  const attendance = data.attendance || { totalSessions: 0, presentCount: 0, absentCount: 0, excusedCount: 0, ratePct: 0 };
  const latestEval = data.evaluations?.latest || null;
  const invoices = data.fees?.invoices || [];
  const awards = data.awards || [];
  const competitionStats = (data.competitionStats || []).filter((c) => c.participated || c.participations > 0 || c.won > 0);
  const awardStats = summarizeAwards(awards, data.competitionStats || []);
  const awardsSummary = data.awardsSummary || { totalCount: awardStats.totalCount, giftsCount: awardStats.giftsCount };

  const statusMeta =
    profile.status === 'active'
      ? { label: 'Active Student', cls: 'active' }
      : profile.status === 'pending_approval'
        ? { label: 'Pending Approval', cls: 'pending' }
        : { label: 'Inactive', cls: 'inactive' };

  const coursesText = enrollments.length
    ? enrollments.map((e) => e.courseName).join(' + ')
    : 'Awaiting Course Allotment';

  const donutDash = `${Math.min(100, Math.max(0, attendance.ratePct))} ${100 - Math.min(100, Math.max(0, attendance.ratePct))}`;

  const skillChips = latestEval
    ? [
        { label: 'Technique', score: `${latestEval.technique}%`, cls: 'tech' },
        { label: 'Expression', score: `${latestEval.expression}%`, cls: 'expr' },
        { label: 'Stage Presence', score: `${latestEval.stagePresence}%`, cls: 'stage' },
        { label: 'Discipline', score: `${latestEval.discipline}%`, cls: 'disc' },
      ]
    : [
        { label: 'Technique', score: '—', cls: 'tech' },
        { label: 'Expression', score: '—', cls: 'expr' },
        { label: 'Stage Presence', score: '—', cls: 'stage' },
        { label: 'Discipline', score: '—', cls: 'disc' },
      ];

  return (
    <section className="spi-wrap" aria-label="Student Profile Inspector">
      {/* Main Inspector Container */}
      <div className="spi-shell">
        {/* Top Breadcrumb & Quick Actions */}
        <div className="spi-topbar">
          <div className="spi-title-group">
            <span className="spi-title-ico"><Icon name="user" size={18} /></span>
            <h2>Student Profile</h2>
          </div>
          <div className="spi-crumb">
            <span>Dashboard</span> &gt; <span>Students</span> &gt; <strong>Student Profile</strong>
          </div>
          <div className="spi-top-actions">
            <button type="button" className="spi-btn-outline" onClick={onClear}>
              Clear Selection
            </button>
            {(onEditStudent || onEditProfile) && (
              <button type="button" className="spi-btn-outline" onClick={() => (onEditStudent || onEditProfile)(data)}>
                Edit Profile
              </button>
            )}
            <button type="button" className="spi-btn-purple" onClick={onAddStudent}>
              + Add Student
            </button>
          </div>
        </div>

        {/* 3-Column Header Block: Identity/Photo + Enrollment Summary + Attendance/Progress */}
        <div className="spi-hero-grid">
          {/* Column 1: Photo + Metadata + QR */}
          <div className="spi-card spi-identity-card">
            <div className="spi-photo-col">
              <div className="spi-photo-frame">
                {profile.photoUrl ? (
                  <img src={profile.photoUrl} alt={profile.fullName} />
                ) : (
                  <div className="spi-photo-placeholder">
                    {(profile.fullName || 'S')[0].toUpperCase()}
                  </div>
                )}
                <span className={`spi-status-badge ${statusMeta.cls}`}>
                  ✓ {statusMeta.label}
                </span>
              </div>
            </div>

            <div className="spi-details-col">
              <div className="spi-id-head">
                <div>
                  <h3>{profile.fullName}</h3>
                  <div className="spi-id-pill">Student ID : <strong>{profile.academyId}</strong></div>
                </div>
                <div className="spi-qr-wrap">
                  {qrUrl ? (
                    <img src={qrUrl} alt={`QR Code ${profile.academyId}`} />
                  ) : (
                    <div className="spi-qr-fallback">{profile.academyId}</div>
                  )}
                </div>
              </div>

              <div className="spi-meta-list">
                <div><span>Full Name</span><strong>: {profile.fullName}</strong></div>
                <div><span>Gender</span><strong>: {profile.gender || 'Not specified'}</strong></div>
                <div>
                  <span>Date of Birth</span>
                  <strong>
                    : {formatInspectorDate(profile.dateOfBirth)}
                    {profile.age !== null ? ` (Age: ${profile.age})` : ''}
                  </strong>
                </div>
                <div>
                  <span>Parent / Guardian</span>
                  <strong>
                    : {profile.guardianName || '—'}
                    {profile.guardianRel ? ` (${profile.guardianRel})` : ''}
                  </strong>
                </div>
                  <div>
                    <span>Contact Number</span>
                    <strong>
                      : {profile.mobileNumber}
                      {profile.altMobile ? ` / ${profile.altMobile}` : ''}
                    </strong>
                  </div>
                  <div><span>Blood Group</span><strong>: {profile.bloodGroup || 'Not specified'}</strong></div>
                  <div><span>Address</span><strong>: {profile.address || 'Not provided'}</strong></div>
              </div>
            </div>
          </div>

          {/* Column 2: Enrollment Info Cards */}
          <div className="spi-card spi-enroll-card">
            <div className="spi-enroll-item">
              <span className="spi-enroll-ico purple"><Icon name="book" size={16} /></span>
              <div>
                <small>Enrolled Courses</small>
                <strong>{coursesText}</strong>
              </div>
            </div>
            <div className="spi-enroll-item">
              <span className="spi-enroll-ico pink"><Icon name="pin" size={16} /></span>
              <div>
                <small>Branch</small>
                <strong>{profile.branchName || 'Main Branch'}</strong>
              </div>
            </div>
            <div className="spi-enroll-item">
              <span className="spi-enroll-ico indigo"><Icon name="calendar" size={16} /></span>
              <div>
                <small>Joining Date</small>
                <strong>{formatInspectorDate(profile.joiningDate)}</strong>
              </div>
            </div>
            <div className="spi-enroll-item">
              <span className="spi-enroll-ico amber"><Icon name="clock" size={16} /></span>
              <div>
                <small>Course Duration</small>
                <strong>{profile.durationLabel}</strong>
              </div>
            </div>
          </div>

          {/* Column 3: Attendance Donut + Evaluation Progress */}
          <div className="spi-metrics-col">
            <div className="spi-card spi-attendance-card">
              <div className="spi-mini-head">
                <Icon name="calendar" size={16} />
                <span>Attendance <strong>(Overall)</strong></span>
              </div>
              <div className="spi-att-body">
                <div className="spi-donut-wrap">
                  <svg className="spi-donut" viewBox="0 0 42 42" aria-hidden="true">
                    <circle cx="21" cy="21" r="15.9" fill="none" stroke="#e2e8f0" strokeWidth="4.4" />
                    <circle
                      cx="21"
                      cy="21"
                      r="15.9"
                      fill="none"
                      stroke="#16a34a"
                      strokeWidth="4.4"
                      strokeDasharray={donutDash}
                      strokeDashoffset="25"
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="spi-donut-label">{attendance.ratePct}%</span>
                </div>
                <div className="spi-att-rows">
                  <div>
                    <span className="dot green">✓ Present</span>
                    <strong>{String(attendance.presentCount).padStart(2, '0')}</strong>
                  </div>
                  <div>
                    <span className="dot red">✕ Absent</span>
                    <strong>{String(attendance.absentCount).padStart(2, '0')}</strong>
                  </div>
                  <div>
                    <span className="dot slate">◷ Total Classes</span>
                    <strong>{String(attendance.totalSessions).padStart(2, '0')}</strong>
                  </div>
                </div>
              </div>
              {(attendance.byCourse || []).length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px', marginTop: 8, fontSize: '0.76rem', color: '#334155' }}>
                  {attendance.byCourse.map((c) => (
                    <span key={`${c.status}-${c.courseName}`} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6, padding: '2px 7px' }}>
                      <strong>{c.courseName}{c.status === 'dropped' ? ' (Prev)' : ''}:</strong> {c.ratePct}% ({c.presentCount}/{c.totalSessions})
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="spi-card spi-progress-card">
              <div className="spi-prog-head">
                <span><Icon name="star" size={15} /> Progress</span>
                <strong>
                  {latestEval
                    ? `${latestEval.overallScore}% (Grade: ${latestEval.grade || computeGrade(latestEval.overallScore)})`
                    : 'Pending'}
                </strong>
              </div>
              <div className="spi-prog-track">
                <div
                  className="spi-prog-fill"
                  style={{ width: `${latestEval ? latestEval.overallScore : 0}%` }}
                />
              </div>
              <div className="spi-skill-chips">
                {skillChips.map((chip) => (
                  <div className={`spi-skill-chip ${chip.cls}`} key={chip.label}>
                    <span>{chip.label}</span>
                    <strong>{chip.score}</strong>
                  </div>
                ))}
              </div>
              {latestEval?.notes && (
                <p className="spi-eval-note">
                  <strong>Latest Note:</strong> {latestEval.notes}
                  {latestEval.deductions > 0 ? ` (Deduction: -${latestEval.deductions} pts)` : ''}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Split Panels: Fee Payment History & Awards/Gifts */}
        <div className="spi-split-grid">
          <div className="spi-card spi-fee-panel">
            <div className="spi-panel-title">
              <span className="spi-badge-ico">₹</span>
              <h4>Fee Payment History</h4>
              {data.fees?.totalPending > 0 && (
                <>
                  <span className="spi-pending-chip">
                    ₹{data.fees.totalPending.toLocaleString('en-IN')} Due
                  </span>
                  {onDeductPartial && (
                    <button
                      type="button"
                      className="adm-btn-gold sm"
                      style={{ marginLeft: 'auto' }}
                      onClick={() => onDeductPartial(profile.id)}
                    >
                      Deduct Partial
                    </button>
                  )}
                </>
              )}
            </div>

            {invoices.length === 0 ? (
              <div className="spi-empty-panel">
                No fee invoices or payments recorded yet.
              </div>
            ) : (
              <div className="spi-table-scroll">
                <table className="spi-fee-table rra-mob-cards">
                  <thead>
                    <tr>
                      <th>S.No</th>
                      <th>Month / Period</th>
                      <th>Amount (₹)</th>
                      <th>Status</th>
                      <th>Payment Date</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((inv, idx) => {
                      const statusCls =
                        inv.status === 'advance'
                          ? 'blue'
                          : inv.status === 'paid'
                            ? 'green'
                            : inv.status === 'partial'
                              ? 'amber'
                              : 'red';
                      const balanceDue = Math.max(0, Number(inv.amountDue || 0) - Number(inv.amountPaid || 0));
                      const statusText =
                        inv.status === 'advance'
                          ? 'Advance'
                          : inv.status === 'paid'
                            ? 'Paid'
                            : inv.status === 'partial'
                              ? `Partial (₹${balanceDue.toLocaleString('en-IN')} Due)`
                              : 'Pending';
                      const isUnpaid = inv.status === 'pending' || inv.status === 'partial';
                      return (
                        <tr key={inv.id}>
                          <td data-label="S.No">{idx + 1}</td>
                          <td data-label="Period">
                            <strong>{inv.periodLabel}</strong>
                            {inv.bucket !== 'monthly' && (
                              <small className="spi-bucket-tag"> ({inv.bucket})</small>
                            )}
                          </td>
                          <td data-label="Amount">
                            ₹{Number(inv.amountDue || 0).toLocaleString('en-IN')}
                            {inv.status === 'partial' && (
                              <small style={{ display: 'block', color: '#b45309', fontWeight: 600 }}>
                                Paid ₹{Number(inv.amountPaid || 0).toLocaleString('en-IN')}
                              </small>
                            )}
                          </td>
                          <td data-label="Status">
                            <span className={`spi-fee-pill ${statusCls}`}>{statusText}</span>
                          </td>
                          <td data-label="Payment Date">{inv.paymentDate ? formatInspectorDate(inv.paymentDate) : '—'}</td>
                          <td data-label="Action" className="rra-mob-action-cell">
                            {isUnpaid ? (
                              <button
                                type="button"
                                className="spi-mark-btn"
                                disabled={busyInvoiceId === inv.id}
                                onClick={() => onMarkReceived(inv)}
                              >
                                {busyInvoiceId === inv.id ? 'Saving...' : inv.status === 'partial' ? 'Collect Bal' : 'Record Pay'}
                              </button>
                            ) : (
                              <span className="spi-rcpt">{inv.receiptNumber || 'Cleared'}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="spi-card spi-awards-panel">
            <div className="spi-panel-title">
              <span className="spi-badge-ico"><Icon name="trophy" size={14} /></span>
              <h4>Awards &amp; Gifts Received</h4>
            </div>
            <div className="rra-award-stats-strip">
              <div className="rra-award-stat attended">
                <span>Attended</span>
                <strong>{awardStats.attendedCount}</strong>
              </div>
              <div className="rra-award-stat won">
                <span>Won</span>
                <strong>{awardStats.wonCount}</strong>
              </div>
              <div className="rra-award-stat gifts">
                <span>Gifts / Shawls</span>
                <strong>{awardStats.giftsCount}</strong>
              </div>
              <div className="rra-award-stat certs">
                <span>Certificates</span>
                <strong>{awardStats.certificatesCount}</strong>
              </div>
            </div>
            <div className="spi-awards-body">
              <div style={{ flex: 1, minWidth: 0 }}>
                {competitionStats.length > 0 && (
                  <div
                    style={{
                      marginBottom: 10,
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      fontSize: '0.8rem',
                    }}
                  >
                    <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>
                      Competition Levels ({awardStats.levelWon} Won / {awardStats.levelParticipations} Participations)
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', color: '#334155' }}>
                      {competitionStats.map((c) => (
                        <span key={c.level}>
                          <strong>{c.level.replace(' Competition', '')}:</strong> {c.won}/{c.participations}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {awards.length === 0 && competitionStats.length === 0 ? (
                  <div className="spi-empty-panel" style={{ flex: 1 }}>
                    No awards, medals, shawls, or gifts recorded yet.
                  </div>
                ) : awards.length > 0 ? (
                  <ul className="spi-awards-list">
                    {awards.map((a) => (
                      <li key={a.id}>
                        <span className="spi-award-ico">{awardIcon(a.category)}</span>
                        <div className="spi-award-text">
                          <strong>{a.title}</strong>
                          {(a.eventName || a.notes) && (
                            <small>
                              {a.eventName ? ` – ${a.eventName}` : ''}
                              {a.notes ? ` (${a.notes})` : ''}
                            </small>
                          )}
                        </div>
                        <span className="spi-award-date">{formatInspectorDate(a.awardDate)}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <div className="spi-trophy-emblem" aria-hidden="true">
                <svg viewBox="0 0 80 96" width="68" height="82">
                  <defs>
                    <linearGradient id="spiGoldGrad" x1="0" x2="1" y1="0" y2="1">
                      <stop offset="0%" stopColor="#fde68a" />
                      <stop offset="50%" stopColor="#d97706" />
                      <stop offset="100%" stopColor="#92400e" />
                    </linearGradient>
                  </defs>
                  <path d="M22 14h36v18c0 12-8 20-18 20s-18-8-18-20V14z" fill="url(#spiGoldGrad)" />
                  <path d="M22 18H12c0 11 5 17 11 18M58 18h10c0 11-5 17-11 18" fill="none" stroke="#d97706" strokeWidth="3.2" strokeLinecap="round" />
                  <rect x="36" y="50" width="8" height="16" fill="#b45309" />
                  <rect x="22" y="66" width="36" height="18" rx="3" fill="#2d1246" stroke="#d4ab4e" strokeWidth="1.5" />
                  <text x="40" y="77" textAnchor="middle" fill="#fde68a" fontSize="6.5" fontWeight="800">RRA AWARD</text>
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Branch Selection Pills Bar */}
        <div className="spi-branch-bar">
          <div className="spi-branch-label">
            <Icon name="pin" size={16} />
            <span>Branch Selection</span>
          </div>
          <div className="spi-branch-pills">
            {branches.map((b) => {
              const isCurrent = Number(profile.branchId) === Number(b.id);
              return (
                <button
                  type="button"
                  key={b.id}
                  className={`spi-branch-pill ${isCurrent ? 'active' : ''}`}
                  disabled={!isSuperAdmin && !isCurrent}
                  onClick={() => onBranchSelect(String(b.id))}
                  title={isSuperAdmin ? `Filter branch: ${b.name}` : 'Assigned Branch'}
                >
                  <span>{b.name}</span>
                  {isCurrent && <span className="spi-branch-check">✓</span>}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Dark Summary Strip */}
        <div className="spi-footer-strip">
          <div className="spi-footer-stats">
            <div className="spi-fstat purple">
              <div className="spi-fstat-ico"><Icon name="users" size={18} /></div>
              <div>
                <small>Total Classes</small>
                <strong>{attendance.totalSessions}</strong>
              </div>
            </div>
            <div className="spi-fstat green">
              <div className="spi-fstat-ico"><Icon name="star" size={18} /></div>
              <div>
                <small>Attended / Won</small>
                <strong>{awardStats.attendedCount} / {awardStats.wonCount}</strong>
              </div>
            </div>
            <div className="spi-fstat rose">
              <div className="spi-fstat-ico"><Icon name="award" size={18} /></div>
              <div>
                <small>Gifts</small>
                <strong>{awardsSummary.giftsCount}</strong>
              </div>
            </div>
            <div className="spi-fstat blue">
              <div className="spi-fstat-ico"><Icon name="check" size={18} /></div>
              <div>
                <small>Overall Progress</small>
                <strong>
                  {latestEval
                    ? `${latestEval.overallScore}% (${latestEval.grade || computeGrade(latestEval.overallScore)})`
                    : '—'}
                </strong>
              </div>
            </div>
          </div>

          <div className="spi-footer-motto">
            <p>Discipline • Practice • Performance</p>
            <span>Confidence • Stage Exposure • All-round Growth</span>
          </div>
        </div>
      </div>

      {/* Prominent Generate Progress Card CTA Directly Below Profile View */}
      <div className="spi-cta-below rra-no-print">
        <div className="spi-cta-info">
          <strong>Official Student Progress Card Ready</strong>
          <span>
            Export print-ready PDF or PNG certificate for <strong>{profile.fullName}</strong> ({profile.academyId})
          </span>
        </div>
        <button
          type="button"
          className="spi-generate-pc-btn"
          onClick={() => onGenerateProgressCard(profile.id)}
        >
          <Icon name="award" size={18} />
          <span>Generate Progress Card</span>
        </button>
      </div>
    </section>
  );
}
