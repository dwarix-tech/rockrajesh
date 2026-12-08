import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { branches, courseCategories } from '../data/siteData.js';
import { usePageTitle } from '../hooks.js';
import PageHero from '../components/PageHero.jsx';
import Icon from '../components/Icon.jsx';

const allCourses = Object.values(courseCategories).flatMap((c) =>
  c.courses.map((x) => ({ group: c.eyebrow, name: x.name }))
);

const empty = {
  fullName: '', dob: '', gender: '', parentName: '', relation: '', mobile: '',
  altMobile: '', email: '', address: '', branch: '', course: '', notes: '',
};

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
  usePageTitle('Online Registration');
  const [params] = useSearchParams();
  const [form, setForm] = useState({
    ...empty,
    branch: params.get('branch') || '',
    course: params.get('course') || '',
  });
  const [photo, setPhoto] = useState(null);
  const [errors, setErrors] = useState({});
  const [done, setDone] = useState(null);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const onPhoto = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPhoto(reader.result);
    reader.readAsDataURL(file);
  };

  const submit = (e) => {
    e.preventDefault();
    const err = {};
    if (!form.fullName.trim()) err.fullName = 'Please enter the student’s full name';
    if (!form.dob) err.dob = 'Date of birth is required';
    if (!form.parentName.trim()) err.parentName = 'Parent / guardian name is required';
    if (!/^[6-9]\d{9}$/.test(form.mobile.trim())) err.mobile = 'Enter a valid 10-digit mobile number';
    if (!form.address.trim()) err.address = 'Address is required';
    if (!form.branch) err.branch = 'Please select a branch';
    if (!form.course) err.course = 'Please select a course';
    setErrors(err);
    if (Object.keys(err).length) return;
    const ref = `RRA-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9000) + 1000)}`;
    setDone({ ref, name: form.fullName, branch: branches.find((b) => b.id === form.branch)?.name, course: form.course });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const reset = () => { setForm(empty); setPhoto(null); setDone(null); setErrors({}); };

  return (
    <>
      <PageHero eyebrow="Join us" title="Online Student Registration" sub="Fill in the form below and our team will confirm your admission." crumb="Registration" />
      <section className="section">
        <div className="container narrow">
          {done ? (
            <div className="success-box card">
              <span className="success-icon"><Icon name="check" size={34} /></span>
              <h2>Application Received!</h2>
              <p>Thank you, <strong>{done.name}</strong>. Your registration request for <strong>{done.course}</strong> at <strong>{done.branch}</strong> branch has been noted.</p>
              <div className="ref-box">Reference No: <strong>{done.ref}</strong></div>
              <p className="muted">Demo only – this form is not yet connected to a database. Student IDs and admissions will be handled by the backend in the next phase.</p>
              <button className="btn btn-gold" onClick={reset}>Register Another Student</button>
            </div>
          ) : (
            <form className="form card pad" onSubmit={submit} noValidate>
              <h3 className="form-h">Student Details</h3>
              <div className="photo-row">
                <div className="photo-box">
                  {photo ? <img src={photo} alt="Student preview" /> : <Icon name="user" size={40} />}
                </div>
                <label className="btn btn-outline btn-sm upload-btn">
                  <Icon name="upload" size={16} /> Upload Photo
                  <input type="file" accept="image/*" onChange={onPhoto} hidden />
                </label>
              </div>
              <div className="field-grid">
                <Field id="fullName" error={errors.fullName} label="Full Name *" full>
                  <input id="fullName" value={form.fullName} onChange={set('fullName')} placeholder="Student’s full name" />
                </Field>
                <Field id="dob" error={errors.dob} label="Date of Birth *">
                  <input id="dob" type="date" value={form.dob} onChange={set('dob')} />
                </Field>
                <Field id="gender" error={errors.gender} label="Gender">
                  <select id="gender" value={form.gender} onChange={set('gender')}>
                    <option value="">Select</option>
                    <option>Female</option>
                    <option>Male</option>
                    <option>Other</option>
                  </select>
                </Field>
              </div>

              <h3 className="form-h">Parent / Guardian</h3>
              <div className="field-grid">
                <Field id="parentName" error={errors.parentName} label="Parent / Guardian Name *">
                  <input id="parentName" value={form.parentName} onChange={set('parentName')} />
                </Field>
                <Field id="relation" error={errors.relation} label="Relationship">
                  <select id="relation" value={form.relation} onChange={set('relation')}>
                    <option value="">Select</option>
                    <option>Father</option>
                    <option>Mother</option>
                    <option>Guardian</option>
                  </select>
                </Field>
                <Field id="mobile" error={errors.mobile} label="Mobile Number *">
                  <input id="mobile" inputMode="numeric" maxLength={10} value={form.mobile} onChange={set('mobile')} placeholder="10-digit number" />
                </Field>
                <Field id="altMobile" error={errors.altMobile} label="Alternate Number">
                  <input id="altMobile" inputMode="numeric" maxLength={10} value={form.altMobile} onChange={set('altMobile')} />
                </Field>
                <Field id="email" error={errors.email} label="Email (optional)" full>
                  <input id="email" type="email" value={form.email} onChange={set('email')} />
                </Field>
                <Field id="address" error={errors.address} label="Address *" full>
                  <textarea id="address" rows={3} value={form.address} onChange={set('address')} />
                </Field>
              </div>

              <h3 className="form-h">Course & Branch</h3>
              <div className="field-grid">
                <Field id="branch" error={errors.branch} label="Branch *">
                  <select id="branch" value={form.branch} onChange={set('branch')}>
                    <option value="">Select branch</option>
                    {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </Field>
                <Field id="course" error={errors.course} label="Course *">
                  <select id="course" value={form.course} onChange={set('course')}>
                    <option value="">Select course</option>
                    {Object.values(courseCategories).map((cat) => (
                      <optgroup key={cat.eyebrow} label={cat.eyebrow}>
                        {allCourses.filter((x) => x.group === cat.eyebrow).map((x) => (
                          <option key={x.name}>{x.name}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </Field>
                <Field id="notes" error={errors.notes} label="Anything else we should know?" full>
                  <textarea id="notes" rows={3} value={form.notes} onChange={set('notes')} />
                </Field>
              </div>

              <button type="submit" className="btn btn-gold btn-block">Submit Registration</button>
              <p className="form-note">By submitting, you agree to be contacted by the academy regarding admission.</p>
            </form>
          )}
        </div>
      </section>
    </>
  );
}
