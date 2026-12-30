import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { branches as fallbackBranches } from '../data/siteData.js';
import { BLOOD_GROUP_OPTIONS, SPECIALIZATION_GROUPS } from '../data/specializations.js';
import { apiFetch } from '../api/client.js';
import { usePageTitle } from '../hooks.js';
import Icon from '../components/Icon.jsx';
import PasswordInput from '../components/PasswordInput.jsx';

const emptyForm = {
  branch_id: '',
  full_name: '',
  mobile_number: '',
  email: '',
  password: '',
  confirmPassword: '',
  gender: '',
  date_of_birth: '',
  guardian_name: '',
  guardian_rel: '',
  alt_mobile: '',
  address: '',
  joining_date: '',
  specialization: '',
  blood_group: '',
};

const FALLBACK_BRANCH_OPTIONS = fallbackBranches.map((b, idx) => ({
  id: idx + 1,
  slug: b.id,
  name: b.name,
  base_code: (idx + 1) * 1000,
}));

function Field({ id, label, children, full, error }) {
  return (
    <div className={`field ${full ? 'full' : ''} ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <span className="err">{error}</span>}
    </div>
  );
}

export default function Register() {
  usePageTitle('Registration');
  const [params] = useSearchParams();
  const [regType, setRegType] = useState('student'); // 'student' | 'master'
  const [branchOptions, setBranchOptions] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [photo, setPhoto] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdUser, setCreatedUser] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch('/api/branches')
      .then((data) => {
        if (!active) return;
        const rows = data.branches || [];
        setBranchOptions(rows);
        const branchParam = (params.get('branch') || '').toLowerCase();
        const courseParam = (params.get('course') || '').trim();
        if (branchParam && rows.length) {
          const match = rows.find((r) =>
            r.name.toLowerCase().replace(/\s+/g, '-') === branchParam ||
            String(r.id) === branchParam
          );
          if (match) setForm((f) => ({ ...f, branch_id: String(match.id) }));
        }
        if (courseParam) {
          setForm((f) => ({ ...f, specialization: courseParam }));
        }
      })
      .catch(() => {
        if (active) setBranchOptions(FALLBACK_BRANCH_OPTIONS);
      });
    return () => { active = false; };
  }, [params]);

  const set = (k) => (e) => {
    const val = e.target.value;
    setForm((f) => ({ ...f, [k]: val }));
    if (errors[k]) setErrors((prev) => ({ ...prev, [k]: '' }));
  };

  const onPhoto = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = () => setPhoto(reader.result);
    reader.readAsDataURL(file);
  };

  const switchTab = (next) => {
    setRegType(next);
    setErrors({});
    setSubmitError('');
  };

  const submit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    const err = {};
    if (!form.branch_id) err.branch_id = 'Please select a branch';
    if (!form.full_name.trim() || form.full_name.trim().length < 2) err.full_name = 'Full name is required';
    if (!/^[6-9]\d{9}$/.test(form.mobile_number.trim())) err.mobile_number = 'Enter a valid 10-digit mobile number';
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) err.email = 'Enter a valid email address';
    if (!form.password || form.password.length < 6) err.password = 'Password must be at least 6 characters';
    if (form.password !== form.confirmPassword) err.confirmPassword = 'Passwords do not match';
    if (regType === 'student' && form.alt_mobile.trim() && !/^[6-9]\d{9}$/.test(form.alt_mobile.trim())) {
      err.alt_mobile = 'Enter a valid 10-digit alternate mobile';
    }

    setErrors(err);
    if (Object.keys(err).length) return;

    setSubmitting(true);
    try {
      const payload = new FormData();
      payload.append('branch_id', form.branch_id);
      payload.append('full_name', form.full_name.trim());
      payload.append('mobile_number', form.mobile_number.trim());
      payload.append('password', form.password);
      if (form.email.trim()) payload.append('email', form.email.trim());
      if (form.blood_group) payload.append('blood_group', form.blood_group);
      if (form.joining_date) payload.append('joining_date', form.joining_date);

      if (regType === 'student') {
        if (form.specialization) payload.append('specialization', form.specialization);
        if (form.gender) payload.append('gender', form.gender);
        if (form.date_of_birth) payload.append('date_of_birth', form.date_of_birth);
        if (form.guardian_name.trim()) payload.append('guardian_name', form.guardian_name.trim());
        if (form.guardian_rel) payload.append('guardian_rel', form.guardian_rel);
        if (form.alt_mobile.trim()) payload.append('alt_mobile', form.alt_mobile.trim());
        if (form.address.trim()) payload.append('address', form.address.trim());
      } else if (form.specialization.trim()) {
        payload.append('specialization', form.specialization.trim());
      }

      if (photoFile) {
        payload.append('photo', photoFile);
      }

      const endpoint = regType === 'master' ? '/api/auth/register/master' : '/api/auth/register/student';
      const data = await apiFetch(endpoint, { method: 'POST', body: payload });
      setCreatedUser(data.user);
      setCopied(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      if (error.fields) setErrors(error.fields);
      setSubmitError(error.message || 'Unable to complete registration');
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setForm(emptyForm);
    setPhoto(null);
    setPhotoFile(null);
    setCreatedUser(null);
    setErrors({});
    setSubmitError('');
  };

  const copyId = async () => {
    if (!createdUser?.academyId || !navigator?.clipboard) return;
    try {
      await navigator.clipboard.writeText(createdUser.academyId);
      setCopied(true);
    } catch {
      // Ignore clipboard failures on non-HTTPS origins
    }
  };

  return (
    <section className="section no-hero">
      <div className="container narrow">
        <div className="section-head" style={{ marginBottom: 28 }}>
          <span className="eyebrow">Join Us</span>
          <h1>Academy Registration</h1>
          <p className="lead">
            Register as a Student / Parent or Instructor (Master) to receive your unique Rock Rajesh Academy ID.
          </p>
        </div>
        {createdUser ? (
            <div className="success-box card">
              <span className="success-icon"><Icon name="check" size={34} /></span>
              <h2>Registration Successful!</h2>
              <p>
                Welcome, <strong>{createdUser.fullName}</strong>! Your{' '}
                <strong>{createdUser.role === 'master' ? 'Master (Instructor)' : 'Student / Parent'}</strong>{' '}
                account at <strong>{createdUser.branchName}</strong> branch has been created.
              </p>

              <div className="id-highlight-box">
                <small>Your Unique Academy ID (Save this for Login)</small>
                <div className="id-code-row">
                  <strong>{createdUser.academyId}</strong>
                  <button type="button" className="btn btn-outline btn-sm" onClick={copyId}>
                    {copied ? 'Copied!' : 'Copy ID'}
                  </button>
                </div>
              </div>

              <div className="chip-row center">
                <span className="chip">Status: {createdUser.status.replace('_', ' ')}</span>
                <span className="chip">Mobile: {createdUser.mobileNumber}</span>
              </div>

              <p className="muted">
                You can now sign in on the login page using either your mobile number ({createdUser.mobileNumber})
                or your Academy ID ({createdUser.academyId}).
              </p>

              <div className="btn-row center">
                <Link to="/login" className="btn btn-gold">Go to Login</Link>
                <button type="button" className="btn btn-outline" onClick={reset}>Register Another</button>
              </div>
            </div>
          ) : (
            <form className="form card pad" onSubmit={submit} noValidate>
              <div className="tabs reg-role-tabs" role="tablist" aria-label="Account type">
                <button
                  type="button"
                  role="tab"
                  aria-selected={regType === 'student'}
                  className={regType === 'student' ? 'on' : ''}
                  onClick={() => switchTab('student')}
                >
                  Student / Parent Registration
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={regType === 'master'}
                  className={regType === 'master' ? 'on' : ''}
                  onClick={() => switchTab('master')}
                >
                  Master (Instructor) Registration
                </button>
              </div>

              <h3 className="form-h">Photo &amp; Account Credentials</h3>
              <div className="photo-row">
                <div className="photo-box">
                  {photo ? <img src={photo} alt="Preview" /> : <Icon name="user" size={40} />}
                </div>
                <div className="photo-actions">
                  <label className="btn btn-outline btn-sm upload-btn">
                    <Icon name="upload" size={16} /> Upload Photo
                    <input type="file" accept="image/*" onChange={onPhoto} hidden />
                  </label>
                  <label className="btn btn-outline btn-sm upload-btn">
                    <Icon name="image" size={16} /> Take Camera Photo
                    <input type="file" accept="image/*" capture="user" onChange={onPhoto} hidden />
                  </label>
                </div>
              </div>

              <div className="field-grid">
                <Field id="branch_id" error={errors.branch_id} label="Branch *">
                  <select id="branch_id" value={form.branch_id} onChange={set('branch_id')}>
                    <option value="">Select branch</option>
                    {branchOptions.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.base_code})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field id="full_name" error={errors.full_name} label="Full Name *">
                  <input id="full_name" value={form.full_name} onChange={set('full_name')} placeholder="Full legal name" />
                </Field>
                <Field id="mobile_number" error={errors.mobile_number} label="Mobile Number *">
                  <input
                    id="mobile_number"
                    inputMode="numeric"
                    maxLength={10}
                    value={form.mobile_number}
                    onChange={set('mobile_number')}
                    placeholder="10-digit mobile number"
                  />
                </Field>
                <Field id="email" error={errors.email} label="Email (optional)">
                  <input id="email" type="email" value={form.email} onChange={set('email')} placeholder="name@example.com" />
                </Field>
                <Field id="blood_group" error={errors.blood_group} label="Blood Group">
                  <select id="blood_group" value={form.blood_group} onChange={set('blood_group')}>
                    <option value="">Select blood group</option>
                    {BLOOD_GROUP_OPTIONS.map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </Field>
                <Field id="password" error={errors.password} label="Create Password *">
                  <PasswordInput id="password" value={form.password} onChange={set('password')} placeholder="Minimum 6 characters" />
                </Field>
                <Field id="confirmPassword" error={errors.confirmPassword} label="Confirm Password *">
                  <PasswordInput id="confirmPassword" value={form.confirmPassword} onChange={set('confirmPassword')} placeholder="Re-enter password" />
                </Field>
              </div>

              {regType === 'student' ? (
                <>
                  <h3 className="form-h">Student &amp; Parent Details (Optional)</h3>
                  <div className="field-grid">
                    <Field id="student_specialization" error={errors.specialization} label="Specialization / Preferred Course">
                      <select id="student_specialization" value={form.specialization} onChange={set('specialization')}>
                        <option value="">Select specialization / course</option>
                        {SPECIALIZATION_GROUPS.map((grp) => (
                          <optgroup key={grp.group} label={grp.group}>
                            {grp.options.map((opt) => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </Field>
                    <Field id="date_of_birth" error={errors.date_of_birth} label="Date of Birth">
                      <input id="date_of_birth" type="date" value={form.date_of_birth} onChange={set('date_of_birth')} />
                    </Field>
                    <Field id="gender" error={errors.gender} label="Gender">
                      <select id="gender" value={form.gender} onChange={set('gender')}>
                        <option value="">Select</option>
                        <option value="Female">Female</option>
                        <option value="Male">Male</option>
                        <option value="Other">Other</option>
                      </select>
                    </Field>
                    <Field id="guardian_name" error={errors.guardian_name} label="Parent / Guardian Name">
                      <input id="guardian_name" value={form.guardian_name} onChange={set('guardian_name')} />
                    </Field>
                    <Field id="guardian_rel" error={errors.guardian_rel} label="Relationship">
                      <select id="guardian_rel" value={form.guardian_rel} onChange={set('guardian_rel')}>
                        <option value="">Select</option>
                        <option value="Father">Father</option>
                        <option value="Mother">Mother</option>
                        <option value="Guardian">Guardian</option>
                      </select>
                    </Field>
                    <Field id="alt_mobile" error={errors.alt_mobile} label="Alternate Mobile">
                      <input id="alt_mobile" inputMode="numeric" maxLength={10} value={form.alt_mobile} onChange={set('alt_mobile')} />
                    </Field>
                    <Field id="joining_date" error={errors.joining_date} label="Preferred Joining Date">
                      <input id="joining_date" type="date" value={form.joining_date} onChange={set('joining_date')} />
                    </Field>
                    <Field id="address" error={errors.address} label="Address" full>
                      <textarea id="address" rows={3} value={form.address} onChange={set('address')} />
                    </Field>
                  </div>
                </>
              ) : (
                <>
                  <h3 className="form-h">Instructor Profile Details (Optional)</h3>
                  <div className="field-grid">
                    <Field id="specialization" error={errors.specialization} label="Specialization">
                      <select id="specialization" value={form.specialization} onChange={set('specialization')}>
                        <option value="">Select specialization</option>
                        {SPECIALIZATION_GROUPS.map((grp) => (
                          <optgroup key={grp.group} label={grp.group}>
                            {grp.options.map((opt) => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </Field>
                    <Field id="joining_date" error={errors.joining_date} label="Joining Date">
                      <input id="joining_date" type="date" value={form.joining_date} onChange={set('joining_date')} />
                    </Field>
                  </div>
                </>
              )}

              {submitError && <div className="err-box">{submitError}</div>}

              <button type="submit" className="btn btn-gold btn-block" disabled={submitting}>
                {submitting
                  ? 'Creating Account...'
                  : regType === 'master'
                    ? 'Register as Master'
                    : 'Register Student / Parent'}
              </button>

              <p className="form-note">
                Already registered? <Link to="/login">Login with Mobile Number or Academy ID</Link>
              </p>
            </form>
          )}
      </div>
    </section>
  );
}
