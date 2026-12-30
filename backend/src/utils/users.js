export const MOBILE_RE = /^[6-9]\d{9}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const VALID_BLOOD_GROUPS = new Set(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']);

export function cleanOptionalText(val) {
  const s = String(val ?? '').trim();
  return s ? s : null;
}

export function cleanBloodGroup(val) {
  const s = String(val ?? '').trim().toUpperCase();
  if (!s) return null;
  return VALID_BLOOD_GROUPS.has(s) ? s : null;
}

export function cleanOptionalDate(val) {
  const s = String(val ?? '').trim();
  if (!s) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

export function serializeUser(row, profile = null) {
  if (!row) return null;
  const user = {
    id: row.id,
    academyId: row.academy_id,
    role: row.role,
    branchId: row.branch_id ?? null,
    branchName: row.branch_name ?? null,
    branchCode: row.branch_code ?? null,
    fullName: row.full_name,
    mobileNumber: row.mobile_number,
    email: row.email ?? null,
    photoUrl: row.photo_url ?? null,
    photoPublicId: row.photo_public_id ?? null,
    bloodGroup: row.blood_group ?? null,
    status: row.status,
    lastLoginAt: row.last_login_at ?? null,
    createdAt: row.created_at ?? null,
  };
  if (profile) {
    user.profile = profile;
  }
  return user;
}

export async function findBranchById(clientOrPool, branchId) {
  const id = Number(branchId);
  if (!Number.isInteger(id) || id <= 0) return null;
  const res = await clientOrPool.query(
    `SELECT id, name, base_code, is_active
     FROM branches
     WHERE id = $1 AND is_active = TRUE
     LIMIT 1`,
    [id]
  );
  return res.rows[0] || null;
}

export async function checkDuplicates(clientOrPool, { mobileNumber, email, excludeUserId = null }) {
  const fields = {};
  if (mobileNumber) {
    const m = excludeUserId
      ? await clientOrPool.query(
          'SELECT 1 FROM users WHERE mobile_number = $1 AND id <> $2 LIMIT 1',
          [mobileNumber, excludeUserId]
        )
      : await clientOrPool.query(
          'SELECT 1 FROM users WHERE mobile_number = $1 LIMIT 1',
          [mobileNumber]
        );
    if (m.rowCount > 0) {
      fields.mobile_number = 'This mobile number is already registered';
    }
  }
  if (email) {
    const e = excludeUserId
      ? await clientOrPool.query(
          'SELECT 1 FROM users WHERE LOWER(email) = LOWER($1) AND id <> $2 LIMIT 1',
          [email, excludeUserId]
        )
      : await clientOrPool.query(
          'SELECT 1 FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
          [email]
        );
    if (e.rowCount > 0) {
      fields.email = 'This email address is already registered';
    }
  }
  return fields;
}

export function validateBaseRegistration(body, { requireBranch = true } = {}) {
  const fullName = String(body.full_name ?? body.fullName ?? '').trim();
  const mobileNumber = String(body.mobile_number ?? body.mobileNumber ?? body.mobile ?? '').trim();
  const emailRaw = String(body.email ?? '').trim().toLowerCase();
  const email = emailRaw || null;
  const password = String(body.password ?? '');
  const branchId = body.branch_id ?? body.branchId ?? body.branch;

  const fields = {};
  if (!fullName || fullName.length < 2) {
    fields.full_name = 'Full name is required';
  }
  if (!MOBILE_RE.test(mobileNumber)) {
    fields.mobile_number = 'Enter a valid 10-digit Indian mobile number';
  }
  if (email && !EMAIL_RE.test(email)) {
    fields.email = 'Enter a valid email address';
  }
  if (!password || password.length < 6) {
    fields.password = 'Password must be at least 6 characters';
  }
  if (requireBranch && (!branchId || !Number.isInteger(Number(branchId)) || Number(branchId) <= 0)) {
    fields.branch_id = 'Please select a valid branch';
  }

  return {
    fields,
    data: {
      fullName,
      mobileNumber,
      email,
      password,
      branchId: branchId ? Number(branchId) : null,
    },
  };
}

export function mapUniqueError(err) {
  if (err?.code !== '23505') return null;
  const detail = String(err.detail || err.message || '').toLowerCase();
  if (detail.includes('email')) {
    return { error: 'This email address is already registered', fields: { email: 'Email is already in use' } };
  }
  if (detail.includes('mobile')) {
    return { error: 'This mobile number is already registered', fields: { mobile_number: 'Mobile number is already in use' } };
  }
  return { error: 'An account with these details already exists', fields: {} };
}
