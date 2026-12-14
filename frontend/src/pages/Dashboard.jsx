import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { pageCovers, pageCoverPositions } from '../data/siteData.js';
import { apiFetch, apiUrl, clearSession, getStoredUser, getToken } from '../api/client.js';
import { usePageTitle } from '../hooks.js';
import PageHero from '../components/PageHero.jsx';
import Icon from '../components/Icon.jsx';

const ADMISSION_STATUSES = ['pending', 'approved', 'enrolled', 'rejected'];
const ENQUIRY_STATUSES = ['new', 'contacted', 'resolved'];

const ROLE_TITLES = {
  admin: 'Super Admin Portal',
  branch: 'Branch Admin Portal',
  master: 'Master Faculty Portal',
  student: 'Student Portal',
  parent: 'Parent Portal',
};

export default function Dashboard() {
  usePageTitle('Portal');
  const navigate = useNavigate();
  const [user, setUser] = useState(() => getStoredUser());
  const [metrics, setMetrics] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [enquiries, setEnquiries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadPortal = useCallback(async () => {
    const token = getToken();
    if (!token) {
      navigate('/login');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const meData = await apiFetch('/api/auth/me');
      setUser(meData.user);
      const summary = await apiFetch('/api/dashboard/summary');
      setMetrics(summary.metrics || []);

      if (meData.user.role === 'admin' || meData.user.role === 'branch') {
        const [admRes, enqRes] = await Promise.all([
          apiFetch('/api/admissions'),
          apiFetch('/api/enquiries'),
        ]);
        setAdmissions(admRes.admissions || []);
        setEnquiries(enqRes.enquiries || []);
      }
    } catch (err) {
      if (err.status === 401) {
        clearSession();
        navigate('/login');
        return;
      }
      setError(err.message || 'Failed to load portal data');
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const logout = () => {
    clearSession();
    navigate('/login');
  };

  const updateAdmissionStatus = async (id, status) => {
    try {
      await apiFetch(`/api/admissions/${id}/status`, { method: 'PATCH', body: { status } });
      setAdmissions((list) => list.map((a) => (a.id === id ? { ...a, status } : a)));
      const summary = await apiFetch('/api/dashboard/summary');
      setMetrics(summary.metrics || []);
    } catch (err) {
      setError(err.message || 'Could not update admission status');
    }
  };

  const updateEnquiryStatus = async (id, status) => {
    try {
      await apiFetch(`/api/enquiries/${id}/status`, { method: 'PATCH', body: { status } });
      setEnquiries((list) => list.map((q) => (q.id === id ? { ...q, status } : q)));
    } catch (err) {
      setError(err.message || 'Could not update enquiry status');
    }
  };

  const isStaff = user?.role === 'admin' || user?.role === 'branch';

  return (
    <>
      <PageHero
        eyebrow={ROLE_TITLES[user?.role] || 'Academy Portal'}
        title={user?.name || 'Portal Dashboard'}
        sub={user?.branchName ? `${user.branchName} Branch · ID: ${user.uid}` : `ID: ${user?.uid || ''}`}
        crumb="Portal"
        image={pageCovers.portal}
        pos={pageCoverPositions.portal}
      />

      <section className="section">
        <div className="container">
          <div className="portal-bar">
            <div className="portal-tags">
              <span className="tag">{user?.role || 'member'}</span>
              {user?.branchName && <span className="tag alt">{user.branchName}</span>}
              {user?.course && <span className="tag alt">{user.course}</span>}
            </div>
            <div className="portal-actions">
              <button type="button" className="btn btn-outline btn-sm" onClick={loadPortal}>
                Refresh
              </button>
              <button type="button" className="btn btn-gold btn-sm" onClick={logout}>
                Logout
              </button>
            </div>
          </div>

          {error && <div className="err-box">{error}</div>}

          {loading ? (
            <div className="card pad center-text">Loading portal data...</div>
          ) : (
            <>
              <div className="grid g4 portal-metrics">
                {metrics.map((m) => (
                  <div className="hl-card" key={m.label}>
                    <div className="hl-value">{m.value}</div>
                    <div className="hl-title">{m.label}</div>
                  </div>
                ))}
              </div>

              {isStaff ? (
                <div className="portal-panels">
                  <div className="card pad">
                    <div className="portal-head">
                      <h3>Online Admissions ({admissions.length})</h3>
                      <Link to="/register" className="btn btn-outline btn-sm">+ New Admission</Link>
                    </div>
                    {admissions.length === 0 ? (
                      <p className="muted">No admission applications submitted yet.</p>
                    ) : (
                      <div className="table-wrap">
                        <table className="portal-table">
                          <thead>
                            <tr>
                              <th>Ref No</th>
                              <th>Student</th>
                              <th>Course &amp; Branch</th>
                              <th>Parent / Mobile</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {admissions.map((a) => (
                              <tr key={a.id}>
                                <td><strong>{a.ref_no}</strong></td>
                                <td>
                                  <div className="student-cell">
                                    {a.photo_url ? (
                                      <img src={apiUrl(a.photo_url)} alt={a.full_name} className="mini-avatar" />
                                    ) : (
                                      <span className="mini-avatar placeholder">{a.full_name.charAt(0)}</span>
                                    )}
                                    <div>
                                      <strong>{a.full_name}</strong>
                                      <small>{a.dob}</small>
                                    </div>
                                  </div>
                                </td>
                                <td>
                                  <strong>{a.course}</strong>
                                  <small>{a.branch_name}</small>
                                </td>
                                <td>
                                  <strong>{a.parent_name}</strong>
                                  <small>{a.mobile}</small>
                                </td>
                                <td>
                                  <select
                                    className={`status-select st-${a.status}`}
                                    value={a.status}
                                    onChange={(e) => updateAdmissionStatus(a.id, e.target.value)}
                                    aria-label={`Status for ${a.full_name}`}
                                  >
                                    {ADMISSION_STATUSES.map((s) => (
                                      <option key={s} value={s}>{s}</option>
                                    ))}
                                  </select>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div className="card pad">
                    <div className="portal-head">
                      <h3>Contact Enquiries ({enquiries.length})</h3>
                    </div>
                    {enquiries.length === 0 ? (
                      <p className="muted">No contact messages yet.</p>
                    ) : (
                      <div className="table-wrap">
                        <table className="portal-table">
                          <thead>
                            <tr>
                              <th>Name</th>
                              <th>Phone</th>
                              <th>Branch</th>
                              <th>Message</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {enquiries.map((q) => (
                              <tr key={q.id}>
                                <td><strong>{q.name}</strong></td>
                                <td>{q.phone}</td>
                                <td>{q.branch || 'Any'}</td>
                                <td className="msg-cell">{q.message}</td>
                                <td>
                                  <select
                                    className={`status-select st-${q.status}`}
                                    value={q.status}
                                    onChange={(e) => updateEnquiryStatus(q.id, e.target.value)}
                                    aria-label={`Status for enquiry from ${q.name}`}
                                  >
                                    {ENQUIRY_STATUSES.map((s) => (
                                      <option key={s} value={s}>{s}</option>
                                    ))}
                                  </select>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="card pad portal-note">
                  <Icon name="star" size={28} />
                  <h3>Welcome to your {ROLE_TITLES[user?.role] || 'Academy Portal'}</h3>
                  <p>
                    Your account is authenticated and connected to the academy backend. Attendance logs,
                    fee receipts, QR ID cards, and downloadable certificates will appear here in the next module.
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
}
