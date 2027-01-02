import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { toPng } from 'html-to-image';
import { apiFetch } from '../api/client.js';
import Icon from './Icon.jsx';

function formatCardDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function scoreRemark(score, deductions) {
  if (deductions > 0 && score < 70) return `Needs improvement (Deduction: -${deductions} pts)`;
  if (score >= 90) return 'Excellent grace & precision';
  if (score >= 80) return 'Very expressive & consistent';
  if (score >= 70) return 'Strong progress & commitment';
  if (score >= 60) return 'Steady improvement in class';
  return 'Needs regular practice focus';
}

function categoryBadge(category) {
  switch (category) {
    case 'first_prize':
      return { symbol: '🥇', label: '1st Prize' };
    case 'competition':
      return { symbol: '🏆', label: 'Competition' };
    case 'medal':
      return { symbol: '🏅', label: 'Medal' };
    case 'shawl':
    case 'memento':
      return { symbol: '🎁', label: category === 'shawl' ? 'Honorary Shawl' : 'Special Gift / Memento' };
    case 'certificate':
    default:
      return { symbol: '📜', label: 'Certificate' };
  }
}

async function toSafeDataUrl(url) {
  if (!url) return '';
  if (url.startsWith('data:')) return url;
  try {
    const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
    if (!res.ok) return url;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : url);
      reader.onerror = () => resolve(url);
      reader.readAsDataURL(blob);
    });
  } catch {
    return url;
  }
}

export default function ProgressCardModal({
  open,
  onClose,
  studentId = null,
  isSelfPortal = false,
  viewerRole = 'student_parent',
}) {
  const cardRef = useRef(null);
  const [card, setCard] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [exportingPng, setExportingPng] = useState(false);
  const [exportError, setExportError] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setLoading(true);
    setError('');
    setExportError('');

    const endpoint = isSelfPortal
      ? '/api/portal/progress-card'
      : `/api/students/${studentId}/progress-card`;

    (async () => {
      try {
        const data = await apiFetch(endpoint);
        if (!active) return;
        setCard(data);

        const qrPayload = `${data.student.academyId} | ${data.student.fullName} | ${data.student.branchName} | Rock Rajesh Academy`;
        const [qrUrl, safePhoto] = await Promise.all([
          QRCode.toDataURL(qrPayload, {
            width: 140,
            margin: 1,
            color: { dark: '#1e102e', light: '#fbf7ee' },
          }),
          data.student.photoUrl ? toSafeDataUrl(data.student.photoUrl) : Promise.resolve(''),
        ]);
        if (!active) return;
        setQrDataUrl(qrUrl);
        setPhotoDataUrl(safePhoto);
      } catch (err) {
        if (active) setError(err.message || 'Could not load student progress card');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [open, studentId, isSelfPortal]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    if (open) {
      document.body.classList.add('rra-pc-open');
    } else {
      document.body.classList.remove('rra-pc-open');
    }
    return () => {
      document.body.classList.remove('rra-pc-open');
    };
  }, [open]);

  if (!open) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPng = async () => {
    if (!cardRef.current || !card) return;
    setExportingPng(true);
    setExportError('');
    try {
      const dataUrl = await toPng(cardRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#fbf7ee',
      });
      const link = document.createElement('a');
      link.download = `${card.student.academyId || 'RRA'}-progress-card.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      setExportError(err?.message || 'Unable to generate PNG image. Try Print / Save as PDF.');
    } finally {
      setExportingPng(false);
    }
  };

  const student = card?.student;
  const enrollments = card?.enrollments || [];
  const courseProgress = card?.courseProgress || [];
  const attendance = card?.attendance || { totalSessions: 0, attendedCount: 0, presentCount: 0, absentCount: 0, excusedCount: 0, ratePct: 0 };
  const performance = card?.performance || { overallScore: null, grade: null, skills: [], latestEvaluation: null };
  const awards = card?.awards || [];
  const competitionStats = (card?.competitionStats || []).filter((c) => c.participated || c.participations > 0 || c.won > 0);
  const awardsSummary = card?.awardsSummary || { totalCount: 0, giftsCount: 0, totalParticipations: 0, totalWon: 0 };
  const signOffs = card?.signOffs || { instructorName: 'Academy Instructor', founderName: 'Sri Rock Rajesh' };

  const statusMeta =
    student?.status === 'active'
      ? { label: 'Active Student', cls: 'active', icon: '✓' }
      : student?.status === 'pending_approval'
        ? { label: 'Pending Approval', cls: 'pending', icon: '⏳' }
        : { label: 'Inactive', cls: 'inactive', icon: '•' };

  const coursesText = enrollments.length
    ? enrollments.map((e) => e.courseName).join(' & ')
    : 'Awaiting Course Allotment';

  const branchTitle = student?.branchName
    ? student.branchName.toLowerCase().includes('branch')
      ? student.branchName
      : `${student.branchName} Branch`
    : 'Main Branch';

  const guardianText = student?.guardianName
    ? `${student.guardianName}${student.guardianRel ? ` (${student.guardianRel})` : ''}`
    : 'Not specified';

  const dobText = student?.dateOfBirth
    ? `${formatCardDate(student.dateOfBirth)}${student.age !== null ? ` (Age: ${student.age})` : ''}`
    : 'Not specified';

  const modalNode = (
    <div className="rra-pc-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Official Student Progress Card">
      <div className="rra-pc-shell" onClick={(e) => e.stopPropagation()}>
        {/* Toolbar — automatically hidden during print */}
        <div className="rra-pc-toolbar rra-no-print">
          <div className="rra-pc-toolbar-left">
            <h3>Official Student Progress Card</h3>
          </div>
          <div className="rra-pc-toolbar-actions">
            <button
              type="button"
              className="rra-pc-btn-gold"
              onClick={handleDownloadPng}
              disabled={!card || loading || exportingPng}
            >
              <Icon name="download" size={16} />
              <span>{exportingPng ? 'Exporting PNG...' : 'Download PNG'}</span>
            </button>
            <button
              type="button"
              className="rra-pc-btn-purple"
              onClick={handlePrint}
              disabled={!card || loading}
            >
              <Icon name="printer" size={16} />
              <span>Print / Save PDF</span>
            </button>
            <button type="button" className="rra-pc-btn-close" onClick={onClose} aria-label="Close Progress Card">
              <Icon name="close" size={18} />
            </button>
          </div>
        </div>

        {exportError && <div className="rra-pc-banner-err rra-no-print">{exportError}</div>}

        <div className="rra-pc-scroll">
          {loading ? (
            <div className="rra-pc-loading">Generating Official Progress Card from live PostgreSQL records...</div>
          ) : error ? (
            <div className="rra-pc-banner-err">{error}</div>
          ) : card && student ? (
            <article className="rra-pc-sheet" ref={cardRef}>
              {/* Decorative corner filigree */}
              <span className="rra-pc-corner tl" aria-hidden="true" />
              <span className="rra-pc-corner tr" aria-hidden="true" />
              <span className="rra-pc-corner bl" aria-hidden="true" />
              <span className="rra-pc-corner br" aria-hidden="true" />

              {/* Top Purple Banner */}
              <header className="rra-pc-header">
                <div className="rra-pc-brand-row">
                  <div className="rra-pc-crest" aria-hidden="true">
                    <svg viewBox="0 0 80 80" width="68" height="68">
                      <circle cx="40" cy="36" r="28" fill="#220e35" stroke="#e4c26f" strokeWidth="2.4" />
                      <circle cx="40" cy="36" r="23" fill="none" stroke="#c89f43" strokeWidth="1" strokeDasharray="3 2" />
                      <text x="40" y="34" textAnchor="middle" fill="#f2d685" fontSize="17" fontWeight="800" fontFamily="Georgia, serif">RR</text>
                      <text x="40" y="47" textAnchor="middle" fill="#e4c26f" fontSize="6.5" fontWeight="700" letterSpacing="1.2">ACADEMY</text>
                      <path d="M18 62 L62 62 L57 72 L40 67 L23 72 Z" fill="#d3a84c" stroke="#6b4b12" strokeWidth="1" />
                      <text x="40" y="69" textAnchor="middle" fill="#241038" fontSize="7.5" fontWeight="800">EST. 2024</text>
                    </svg>
                  </div>
                  <div className="rra-pc-title-block">
                    <h1>ROCK RAJESH ACADEMY</h1>
                    <div className="rra-pc-tagline">
                      <span />
                      <p>DANCE • MUSIC • ACTING</p>
                      <span />
                    </div>
                  </div>
                </div>
                <div className="rra-pc-ribbon">OFFICIAL STUDENT PROGRESS CARD</div>
              </header>

              {/* Academic Year & Branch */}
              <div className="rra-pc-subhead">
                <p>Academic Year: <strong>{card.academicYear}</strong> • Performance &amp; Growth Report</p>
                <strong>{branchTitle}</strong>
              </div>

              {/* Profile Section: Photo + Details + QR */}
              <section className="rra-pc-profile">
                <div className="rra-pc-photo-wrap">
                  <div className="rra-pc-photo-frame">
                    {photoDataUrl || student.photoUrl ? (
                      <img
                        src={photoDataUrl || student.photoUrl}
                        alt={student.fullName}
                        crossOrigin="anonymous"
                      />
                    ) : (
                      <div className="rra-pc-photo-placeholder">
                        {(student.fullName || 'S').slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <span className={`rra-pc-status-pill ${statusMeta.cls}`}>
                      <span>{statusMeta.icon}</span> {statusMeta.label}
                    </span>
                  </div>
                </div>

                <div className="rra-pc-meta-box">
                  <div className="rra-pc-meta-rows">
                    <div className="rra-pc-meta-row">
                      <span>Full Name:</span>
                      <strong>{student.fullName}</strong>
                    </div>
                    <div className="rra-pc-meta-row">
                      <span>Student ID:</span>
                      <strong>
                        {student.academyId}
                        {student.branchCode ? ` (Branch Code: ${student.branchCode})` : ''}
                      </strong>
                    </div>
                    <div className="rra-pc-meta-row">
                      <span>Parent / Guardian:</span>
                      <strong>{guardianText}</strong>
                    </div>
                    <div className="rra-pc-meta-row">
                      <span>Date of Birth:</span>
                      <strong>{dobText}</strong>
                    </div>
                    <div className="rra-pc-meta-row">
                      <span>Enrolled Courses:</span>
                      <strong>{coursesText}</strong>
                    </div>
                    <div className="rra-pc-meta-row">
                      <span>Joining Date:</span>
                      <strong>{formatCardDate(student.joiningDate)}</strong>
                    </div>
                    <div className="rra-pc-meta-row">
                      <span>Contact:</span>
                      <strong>{student.mobileNumber}</strong>
                    </div>
                    {student.bloodGroup && (
                      <div className="rra-pc-meta-row">
                        <span>Blood Group:</span>
                        <strong>{student.bloodGroup}</strong>
                      </div>
                    )}
                  </div>

                  <div className="rra-pc-qr-box">
                    {qrDataUrl ? (
                      <img src={qrDataUrl} alt={`QR Code ${student.academyId}`} />
                    ) : (
                      <div className="rra-pc-qr-fallback">{student.academyId}</div>
                    )}
                    <span>Student ID: {student.academyId}</span>
                  </div>
                </div>
              </section>

              {/* Performance Summary & Metrics */}
              <section className="rra-pc-section">
                <div className="rra-pc-divider-title">
                  <span />
                  <h2>Performance Summary &amp; Metrics</h2>
                  <span />
                </div>
                <div className="rra-pc-metrics-strip">
                  <div className="rra-pc-metric">
                    <div className="rra-pc-metric-ico">📅</div>
                    <div>
                      <small>Attendance</small>
                      <strong>{attendance.ratePct}% ({attendance.attendedCount}/{attendance.totalSessions} Classes)</strong>
                      <span>
                        Present: {attendance.presentCount} | Absent: {attendance.absentCount}
                        {attendance.excusedCount > 0 ? ` | Excused: ${attendance.excusedCount}` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="rra-pc-metric">
                    <div className="rra-pc-metric-ico">📈</div>
                    <div>
                      <small>Overall Progress</small>
                      <strong>
                        {performance.overallScore !== null
                          ? `${performance.overallScore}% (Grade: ${performance.grade})`
                          : 'Evaluation Pending'}
                      </strong>
                      <span>
                        {performance.latestEvaluation?.deductions > 0
                          ? `Includes -${performance.latestEvaluation.deductions} pts deduction`
                          : performance.overallScore !== null
                            ? 'Rated by Academy Faculty'
                            : 'Awaiting first review'}
                      </span>
                    </div>
                  </div>

                  <div className="rra-pc-metric">
                    <div className="rra-pc-metric-ico">🗓️</div>
                    <div>
                      <small>Total Classes Held</small>
                      <strong>{attendance.totalSessions} Sessions</strong>
                      <span>
                        {attendance.byCourse?.length > 1
                          ? `Across ${attendance.byCourse.length} batches`
                          : 'Cumulative classes tracked'}
                      </span>
                    </div>
                  </div>

                  <div className="rra-pc-metric">
                    <div className="rra-pc-metric-ico">🎖️</div>
                    <div>
                      <small>Awards &amp; Honors</small>
                      <strong>
                        {awardsSummary.totalCount} Award{awardsSummary.totalCount === 1 ? '' : 's'}
                        {awardsSummary.giftsCount > 0 ? ` • ${awardsSummary.giftsCount} Gift${awardsSummary.giftsCount === 1 ? '' : 's'}` : ''}
                        {(awardsSummary.totalParticipations > 0 || awardsSummary.totalWon > 0)
                          ? ` • ${awardsSummary.totalWon || 0}/${awardsSummary.totalParticipations || 0} Comp. Won`
                          : ''}
                      </strong>
                      <span>Official Academy Recognition</span>
                    </div>
                  </div>
                </div>
              </section>

              {/* Course-Wise Progress Breakdown (when enrolled in multiple courses) */}
              {courseProgress.length > 1 && (
                <section className="rra-pc-section">
                  <div className="rra-pc-divider-title">
                    <span />
                    <h2>Course-Wise Progress Breakdown</h2>
                    <span />
                  </div>
                  <div className="rra-pc-course-grid">
                    {courseProgress.map((cp) => (
                      <div className="rra-pc-course-pill" key={cp.courseName}>
                        <div className="rra-pc-course-top">
                          <strong>{cp.courseName}</strong>
                          <span className="rra-pc-course-badge">
                            {cp.overallScore !== null ? `${cp.overallScore}% (${cp.grade})` : cp.status}
                          </span>
                        </div>
                        <small>
                          Attendance: <strong>{cp.ratePct}%</strong> ({cp.presentCount}/{cp.totalSessions} classes)
                          {cp.masterName ? ` · Master: ${cp.masterName}` : ''}
                        </small>
                      </div>
                    ))}
                    {(attendance.byCourse || [])
                      .filter((c) => c.status === 'dropped' && c.totalSessions > 0)
                      .map((pc) => (
                        <div className="rra-pc-course-pill" key={`prior-${pc.courseName}`} style={{ opacity: 0.82 }}>
                          <div className="rra-pc-course-top">
                            <strong>{pc.courseName}</strong>
                            <span className="rra-pc-course-badge">Previous</span>
                          </div>
                          <small>
                            Attendance: <strong>{pc.ratePct}%</strong> ({pc.presentCount}/{pc.totalSessions} classes)
                          </small>
                        </div>
                      ))}
                  </div>
                </section>
              )}

              {/* Skill & Evaluation Breakdown */}
              <section className="rra-pc-section">
                <div className="rra-pc-divider-title">
                  <span />
                  <h2>Skill &amp; Evaluation Assessment Breakdown</h2>
                  <span />
                </div>

                <div className="rra-pc-table-wrap">
                <table className="rra-pc-skill-table">
                  <thead>
                    <tr>
                      <th style={{ width: '36px' }}>#</th>
                      <th style={{ width: '32%' }}>Progress</th>
                      <th style={{ width: '36%' }}>Score</th>
                      <th>Evaluation Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {performance.skills.length > 0 ? (
                      performance.skills.map((skill, idx) => (
                        <tr key={skill.key}>
                          <td className="rra-pc-num" data-label="#">{idx + 1}</td>
                          <td data-label="Skill">
                            <strong>{skill.label}</strong>
                            <small>{skill.subtitle}</small>
                          </td>
                          <td data-label="Score">
                            <div className="rra-pc-bar-row">
                              <span>{skill.score}%</span>
                              <div className="rra-pc-bar-track">
                                <div className="rra-pc-bar-fill" style={{ width: `${skill.score}%` }} />
                              </div>
                            </div>
                          </td>
                          <td data-label="Notes">
                            {idx === 0 && performance.latestEvaluation?.deductions > 0
                              ? `${scoreRemark(skill.score, performance.latestEvaluation.deductions)} (-${performance.latestEvaluation.deductions} pts)`
                              : scoreRemark(skill.score, 0)}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="rra-pc-empty-cell">
                          Evaluation pending — skill ratings will appear once recorded by your Course Instructor.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
                </div>
              </section>

              {/* Awards & Honors */}
              <section className="rra-pc-awards-box">
                <div className="rra-pc-awards-pill">AWARDS &amp; HONORS RECEIVED</div>
                {competitionStats.length > 0 && (
                  <div
                    style={{
                      marginBottom: 10,
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: '#fffbeb',
                      border: '1px solid #fde68a',
                      fontSize: '0.82rem',
                      color: '#451a03',
                    }}
                  >
                    <div style={{ fontWeight: 700, marginBottom: 4 }}>
                      Competitions — Total Participations: {awardsSummary.totalParticipations || 0} / Total Won: {awardsSummary.totalWon || 0}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px' }}>
                      {competitionStats.map((c) => (
                        <span key={c.level}>
                          <strong>{c.level.replace(' Competition', '')}:</strong> {c.won} Won / {c.participations} Participated
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {awards.length > 0 ? (
                  <ul className="rra-pc-awards-list">
                    {awards.map((award) => {
                      const badge = categoryBadge(award.category);
                      return (
                        <li key={award.id}>
                          <span className="rra-pc-award-ico">{badge.symbol}</span>
                          <div>
                            <strong>{award.title}</strong>
                            {award.eventName ? ` – ${award.eventName}` : ''}
                            {award.awardDate ? ` (${formatCardDate(award.awardDate)})` : ''}
                            {` • ${badge.label}`}
                            {award.notes ? ` — ${award.notes}` : ''}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : competitionStats.length === 0 ? (
                  <p className="rra-pc-empty-awards">No awards or stage honors recorded yet.</p>
                ) : null}
              </section>

              {/* Instructor Feedback */}
              <section className="rra-pc-feedback">
                <h3>Instructor&apos;s Evaluation &amp; Feedback</h3>
                <p>
                  {performance.latestEvaluation?.notes ||
                    'Evaluation pending — personalized instructor feedback and stage growth observations will be added after your periodic assessment.'}
                </p>
              </section>

              {/* Signatures & Seal Footer */}
              <footer className="rra-pc-footer" style={{ justifyContent: 'flex-end' }}>
                <div className="rra-pc-signoff-right">
                  <div className="rra-pc-sig-block">
                    <div className="rra-pc-sig-script">Rock Rajesh</div>
                    <div className="rra-pc-sig-line" />
                    <strong>{signOffs.founderName}</strong>
                    <span>Founder &amp; Director, Rock Rajesh Academy</span>
                    <small>Date of Issue: {formatCardDate(card.generatedAt)}</small>
                  </div>

                  <div className="rra-pc-seal" aria-hidden="true">
                    <svg viewBox="0 0 90 90" width="76" height="76">
                      <circle cx="45" cy="45" r="39" fill="#f7e9c2" stroke="#c59734" strokeWidth="2.2" />
                      <circle cx="45" cy="45" r="33" fill="none" stroke="#b68726" strokeWidth="1" strokeDasharray="3 2" />
                      <text x="45" y="21" textAnchor="middle" fill="#8b6516" fontSize="6.5" fontWeight="800">ROCK RAJESH ACADEMY</text>
                      <text x="45" y="51" textAnchor="middle" fill="#9a721a" fontSize="22" fontWeight="800" fontFamily="Georgia, serif">RR</text>
                      <text x="45" y="72" textAnchor="middle" fill="#8b6516" fontSize="6" fontWeight="800">OFFICIAL SEAL</text>
                    </svg>
                  </div>
                </div>
              </footer>
            </article>
          ) : null}
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modalNode;
  return createPortal(modalNode, document.body);
}
