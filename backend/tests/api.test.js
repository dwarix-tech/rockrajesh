import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { newDb } from 'pg-mem';
import { createApp } from '../src/app.js';
import { INITIAL_BRANCHES, runMigrations } from '../src/db/migrate.js';
import { seedSuperAdmin } from '../src/db/seedAdmin.js';
import { resolveCloudinaryConfig } from '../src/config/env.js';

function createMemPool() {
  const db = newDb({ autoCreateForeignKeyIndices: true, noAstCoverageCheck: true });
  const { Pool } = db.adapters.createPg();
  return new Pool();
}

function createMockPhotoService() {
  const uploads = [];
  const deletions = [];
  return {
    uploads,
    deletions,
    folderFor(role, branchName) {
      const safeBranch = String(branchName || 'general').trim().replace(/\s+/g, '-');
      const roleFolder = role === 'master' ? 'masters' : 'students';
      return `rock-rajesh-academy/${roleFolder}/${safeBranch}`;
    },
    async uploadPhoto(_buffer, { role, branchName }) {
      const folder = this.folderFor(role, branchName);
      const id = `${folder}/photo_${uploads.length + 1}`;
      uploads.push({ folder, role, branchName, publicId: id });
      return {
        photoUrl: `https://res.cloudinary.com/demo/image/upload/${id}.jpg`,
        photoPublicId: id,
      };
    },
    async deletePhoto(publicId) {
      deletions.push(publicId);
    },
  };
}

async function startTestServer(pool, photoService) {
  const { app } = createApp({ pool, photoService, corsOrigin: 'http://localhost:5173' });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    close: () => new Promise((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))),
  };
}

function extractCookie(res) {
  const raw = res.headers.get('set-cookie');
  if (!raw) return '';
  return raw.split(';')[0];
}

test('Phase 1: migrations, branches seed, concurrency-safe IDs, multi-identifier login, isolated admin auth', async (t) => {
  const pool = createMemPool();
  const photoService = createMockPhotoService();

  await runMigrations(pool);
  // Idempotency check
  await runMigrations(pool);

  const seedResult = await seedSuperAdmin(pool, {
    name: 'Master Rajesh',
    mobile: '9999988888',
    email: 'superadmin@rockrajesh.test',
    password: 'SuperPassword123!',
  });
  assert.equal(seedResult.created, true);
  assert.equal(seedResult.user.role, 'super_admin');

  const secondSeed = await seedSuperAdmin(pool, {
    name: 'Master Rajesh',
    mobile: '9999988888',
    email: 'superadmin@rockrajesh.test',
    password: 'SuperPassword123!',
  });
  assert.equal(secondSeed.created, false);

  const { baseUrl, close } = await startTestServer(pool, photoService);
  t.after(async () => {
    await close();
    await pool.end().catch(() => {});
  });

  // 0. Root and lightweight DB-free keep-alive ping
  const rootRes = await fetch(`${baseUrl}/`);
  assert.equal(rootRes.status, 200);
  const rootBody = await rootRes.json();
  assert.equal(rootBody.ok, true);

  const pingRes = await fetch(`${baseUrl}/api/ping`);
  assert.equal(pingRes.status, 200);
  const pingBody = await pingRes.json();
  assert.equal(pingBody.ok, true);

  // 1. Branches seeded properly
  const branchesRes = await fetch(`${baseUrl}/api/branches`);
  assert.equal(branchesRes.status, 200);
  const { branches } = await branchesRes.json();
  assert.equal(branches.length, INITIAL_BRANCHES.length);
  const byName = Object.fromEntries(branches.map((b) => [b.name, b]));
  assert.equal(byName['Bhimadolu'].base_code, 1000);
  assert.equal(byName['Dwaraka Tirumala'].base_code, 2000);
  assert.equal(byName['Pulla'].base_code, 3000);
  assert.equal(byName['Narayanapuram'].base_code, 4000);
  assert.equal(byName['Gundugolanu'].base_code, 5000);

  const year = new Date().getFullYear();

  // 2. Register Student/Parent in Bhimadolu (with photo upload + spoofed role ignored)
  const stuForm = new FormData();
  stuForm.append('branch_id', String(byName['Bhimadolu'].id));
  stuForm.append('full_name', 'Aarav Sharma');
  stuForm.append('mobile_number', '9876543210');
  stuForm.append('email', 'aarav@example.com');
  stuForm.append('password', 'StudentPass1!');
  stuForm.append('guardian_name', 'Srinivas Sharma');
  stuForm.append('guardian_rel', 'Father');
  stuForm.append('role', 'super_admin'); // must be ignored server-side!
  stuForm.append('photo', new Blob([Buffer.from('fake-png-bytes')], { type: 'image/png' }), 'student.png');

  const regStuRes = await fetch(`${baseUrl}/api/auth/register/student`, {
    method: 'POST',
    body: stuForm,
  });
  assert.equal(regStuRes.status, 201);
  const regStuBody = await regStuRes.json();
  assert.equal(regStuBody.user.academyId, `RRA${year}1001`);
  assert.equal(regStuBody.user.role, 'student_parent');
  assert.equal(regStuBody.user.status, 'pending_approval');
  assert.equal(regStuBody.user.password_hash, undefined);
  assert.match(regStuBody.user.photoUrl, /rock-rajesh-academy\/students\/Bhimadolu/);
  assert.equal(photoService.uploads[0].folder, 'rock-rajesh-academy/students/Bhimadolu');

  // 3. Register Student in Dwaraka Tirumala
  const regDtRes = await fetch(`${baseUrl}/api/auth/register/student`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      branch_id: byName['Dwaraka Tirumala'].id,
      full_name: 'Meera Devi',
      mobile_number: '9876543211',
      password: 'StudentPass2!',
    }),
  });
  assert.equal(regDtRes.status, 201);
  const regDtBody = await regDtRes.json();
  assert.equal(regDtBody.user.academyId, `RRA${year}2001`);

  // 4. Duplicate mobile check returns 409
  const dupRes = await fetch(`${baseUrl}/api/auth/register/student`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      branch_id: byName['Bhimadolu'].id,
      full_name: 'Duplicate User',
      mobile_number: '9876543210',
      password: 'StudentPass3!',
    }),
  });
  assert.equal(dupRes.status, 409);

  // 5. Register Masters in Bhimadolu & Gundugolanu with photo folder verification
  const masterForm = new FormData();
  masterForm.append('branch_id', String(byName['Bhimadolu'].id));
  masterForm.append('full_name', 'Master Kiran');
  masterForm.append('mobile_number', '9876543220');
  masterForm.append('password', 'MasterPass1!');
  masterForm.append('specialization', 'Kuchipudi');
  masterForm.append('photo', new Blob([Buffer.from('fake-jpg-bytes')], { type: 'image/jpeg' }), 'master.jpg');

  const regMasterBhimRes = await fetch(`${baseUrl}/api/auth/register/master`, {
    method: 'POST',
    body: masterForm,
  });
  assert.equal(regMasterBhimRes.status, 201);
  const regMasterBhimBody = await regMasterBhimRes.json();
  assert.equal(regMasterBhimBody.user.academyId, `RRA${year}M1001`);
  assert.equal(regMasterBhimBody.user.role, 'master');
  assert.equal(photoService.uploads[1].folder, 'rock-rajesh-academy/masters/Bhimadolu');

  const regMasterGunduRes = await fetch(`${baseUrl}/api/auth/register/master`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      branch_id: byName['Gundugolanu'].id,
      full_name: 'Master Satish',
      mobile_number: '9876543221',
      password: 'MasterPass2!',
      specialization: 'Karate',
    }),
  });
  assert.equal(regMasterGunduRes.status, 201);
  const regMasterGunduBody = await regMasterGunduRes.json();
  assert.equal(regMasterGunduBody.user.academyId, `RRA${year}M5001`);

  // 6. Concurrency-safe parallel student registrations in Bhimadolu
  const concurrentReqs = [0, 1, 2, 3].map((idx) =>
    fetch(`${baseUrl}/api/auth/register/student`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branch_id: byName['Bhimadolu'].id,
        full_name: `Concurrent Student ${idx}`,
        mobile_number: `911111110${idx}`,
        password: 'Password123!',
      }),
    })
  );
  const concurrentRes = await Promise.all(concurrentReqs);
  const concurrentBodies = await Promise.all(concurrentRes.map((r) => r.json()));
  concurrentRes.forEach((r) => assert.equal(r.status, 201));
  const generatedIds = concurrentBodies.map((b) => b.user.academyId).sort();
  assert.deepEqual(generatedIds, [
    `RRA${year}1002`,
    `RRA${year}1003`,
    `RRA${year}1004`,
    `RRA${year}1005`,
  ]);

  // 7. Standard login with Mobile, Academy ID (exact & lowercase), and Master ID
  const loginMobileRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: '9876543210', password: 'StudentPass1!' }),
  });
  assert.equal(loginMobileRes.status, 200);
  const studentCookie = extractCookie(loginMobileRes);
  assert.ok(studentCookie.includes('='));

  const loginUpperIdRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: `RRA${year}1001`, password: 'StudentPass1!' }),
  });
  assert.equal(loginUpperIdRes.status, 200);

  const loginLowerIdRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: `rra${year}1001`, password: 'StudentPass1!' }),
  });
  assert.equal(loginLowerIdRes.status, 200);

  const loginMasterRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: `rra${year}m1001`, password: 'MasterPass1!' }),
  });
  assert.equal(loginMasterRes.status, 200);
  const masterSessionCookie = extractCookie(loginMasterRes);

  // /api/auth/me check (no password_hash)
  const meRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: studentCookie },
  });
  assert.equal(meRes.status, 200);
  const meBody = await meRes.json();
  assert.equal(meBody.user.academyId, `RRA${year}1001`);
  assert.equal(meBody.user.password_hash, undefined);

  // 8. Isolation rules: super_admin rejected on /api/auth/login, student/master rejected on /api/admin/login
  const adminOnPublicRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: '9999988888', password: 'SuperPassword123!' }),
  });
  assert.equal(adminOnPublicRes.status, 401);

  const studentOnAdminRes = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: `RRA${year}1001`, password: 'StudentPass1!' }),
  });
  assert.equal(studentOnAdminRes.status, 401);

  const masterOnAdminRes = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: `RRA${year}M1001`, password: 'MasterPass1!' }),
  });
  assert.equal(masterOnAdminRes.status, 401);

  // Student blocked from POST /api/admin/users
  const studentProvisionRes = await fetch(`${baseUrl}/api/admin/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
    body: JSON.stringify({
      role: 'branch_admin',
      branch_id: byName['Pulla'].id,
      full_name: 'Unauth Admin',
      mobile_number: '9000000001',
      password: 'Password123!',
    }),
  });
  assert.equal(studentProvisionRes.status, 403);

  // 9. Super admin login & provisioning branch_admin
  const adminLoginRes = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'superadmin@rockrajesh.test', password: 'SuperPassword123!' }),
  });
  assert.equal(adminLoginRes.status, 200);
  const adminCookie = extractCookie(adminLoginRes);
  assert.ok(adminCookie.includes('='));

  const createBranchAdminRes = await fetch(`${baseUrl}/api/admin/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      role: 'branch_admin',
      branch_id: byName['Pulla'].id,
      full_name: 'Pulla Branch Admin',
      mobile_number: '9888877771',
      email: 'pulla.admin@rockrajesh.test',
      password: 'BranchAdmin123!',
    }),
  });
  assert.equal(createBranchAdminRes.status, 201);
  const branchAdminBody = await createBranchAdminRes.json();
  assert.equal(branchAdminBody.user.role, 'branch_admin');
  assert.equal(branchAdminBody.user.status, 'active');

  // branch_admin can login at /api/admin/login, but CANNOT create another admin
  const branchLoginRes = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: '9888877771', password: 'BranchAdmin123!' }),
  });
  assert.equal(branchLoginRes.status, 200);
  const branchCookie = extractCookie(branchLoginRes);

  const branchCreatesAdminRes = await fetch(`${baseUrl}/api/admin/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: branchCookie },
    body: JSON.stringify({
      role: 'branch_admin',
      branch_id: byName['Bhimadolu'].id,
      full_name: 'Unauthorized Sub-Admin',
      mobile_number: '9888877772',
      password: 'BranchAdmin123!',
    }),
  });
  assert.equal(branchCreatesAdminRes.status, 403);

  // 10. Admin Dashboard overview + approval workflow + branch isolation
  const dashRes = await fetch(`${baseUrl}/api/admin/dashboard`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(dashRes.status, 200);
  const dashBody = await dashRes.json();
  assert.equal(dashBody.summary.totalStudents, 6);
  assert.equal(dashBody.summary.totalMasters, 2);
  assert.equal(dashBody.summary.pendingApprovals, 8);
  assert.equal(dashBody.summary.totalBranches, 5);
  assert.ok(dashBody.recentLogins.length >= 2);
  assert.ok(dashBody.staffBreakdown.some((s) => s.specialization === 'Kuchipudi' && s.count === 1));

  // Student cannot access admin dashboard
  const studentDashRes = await fetch(`${baseUrl}/api/admin/dashboard`, {
    headers: { Cookie: studentCookie },
  });
  assert.equal(studentDashRes.status, 403);

  // Branch admin (Pulla) cannot approve student in Bhimadolu
  const crossBranchApproveRes = await fetch(`${baseUrl}/api/admin/users/${regStuBody.user.id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: branchCookie },
    body: JSON.stringify({ status: 'active' }),
  });
  assert.equal(crossBranchApproveRes.status, 403);

  // Super admin approves Aarav (Bhimadolu)
  const approveRes = await fetch(`${baseUrl}/api/admin/users/${regStuBody.user.id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ status: 'active' }),
  });
  assert.equal(approveRes.status, 200);
  const approvedBody = await approveRes.json();
  assert.equal(approvedBody.user.status, 'active');

  // Verify dashboard pending count decrements cleanly
  const dashAfterRes = await fetch(`${baseUrl}/api/admin/dashboard`, {
    headers: { Cookie: adminCookie },
  });
  const dashAfterBody = await dashAfterRes.json();
  assert.equal(dashAfterBody.summary.activeStudents, 1);
  assert.equal(dashAfterBody.summary.pendingApprovals, 7);

  // 11. Student password reset endpoint
  const wrongPwRes = await fetch(`${baseUrl}/api/auth/change-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
    body: JSON.stringify({ currentPassword: 'WrongPassword!', newPassword: 'NewStudentPass1!' }),
  });
  assert.equal(wrongPwRes.status, 401);

  const changePwRes = await fetch(`${baseUrl}/api/auth/change-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
    body: JSON.stringify({ currentPassword: 'StudentPass1!', newPassword: 'NewStudentPass1!' }),
  });
  assert.equal(changePwRes.status, 200);

  const reloginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: `RRA${year}1001`, password: 'NewStudentPass1!' }),
  });
  assert.equal(reloginRes.status, 200);

  // 12. Master Portal API tests (overview, punch-in/out, choreographies, student forbidden)
  const studentMasterBlocked = await fetch(`${baseUrl}/api/master/dashboard`, {
    headers: { Cookie: studentCookie },
  });
  assert.equal(studentMasterBlocked.status, 403);

  const punchInRes = await fetch(`${baseUrl}/api/master/attendance/punch-in`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: masterSessionCookie },
    body: JSON.stringify({}),
  });
  assert.equal(punchInRes.status, 201);

  const punchOutRes = await fetch(`${baseUrl}/api/master/attendance/punch-out`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: masterSessionCookie },
    body: JSON.stringify({}),
  });
  assert.equal(punchOutRes.status, 200);

  const addChoreoRes = await fetch(`${baseUrl}/api/master/choreographies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: masterSessionCookie },
    body: JSON.stringify({
      title: 'Telugu Folk Fusion (Stage Routine 1)',
      category: 'Folk Dance',
      progressPct: 100,
      studentsCount: 18,
    }),
  });
  assert.equal(addChoreoRes.status, 201);

  const masterDashRes = await fetch(`${baseUrl}/api/master/dashboard`, {
    headers: { Cookie: masterSessionCookie },
  });
  assert.equal(masterDashRes.status, 200);
  const masterDashBody = await masterDashRes.json();
  assert.equal(masterDashBody.summary.monthlyDaysPresent, 1);
  assert.equal(masterDashBody.summary.completedChoreographies, 1);
  assert.equal(masterDashBody.students.length, 5); // 5 Bhimadolu students created in tests above!

  // Logout clears cookie
  const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Cookie: studentCookie },
  });
  assert.equal(logoutRes.status, 200);
  const setCookie = logoutRes.headers.get('set-cookie') || '';
  assert.match(setCookie, /Max-Age=0|Expires=/i);

  // 13. Cloudinary URL parsing ignores placeholders and resolves credentials
  const parsedFromUrl = resolveCloudinaryConfig({
    CLOUDINARY_CLOUD_NAME: 'your_cloud_name',
    CLOUDINARY_API_KEY: 'your_api_key',
    CLOUDINARY_API_SECRET: 'your_api_secret',
    CLOUDINARY_URL: 'cloudinary://123456:secret_abc@my_academy_cloud',
  });
  assert.deepEqual(parsedFromUrl, {
    cloudName: 'my_academy_cloud',
    apiKey: '123456',
    apiSecret: 'secret_abc',
  });

  // 14. PHASE 2: Multi-Course Approval + Initial Advance + Cycle-Based Monthly Billing
  const approveMultiRes = await fetch(`${baseUrl}/api/admin/users/${regDtBody.user.id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      status: 'active',
      joining_date: '2026-10-15',
      courses: ['Kuchipudi', 'Western Dance'],
      custom_monthly_fee: 1500,
      sibling_concession: 200,
      initial_advance_paid: true,
    }),
  });
  assert.equal(approveMultiRes.status, 200);
  const approveMultiBody = await approveMultiRes.json();
  assert.equal(approveMultiBody.user.academyId, `RRA${year}2001`);
  assert.equal(approveMultiBody.enrollments.length, 2);
  assert.equal(approveMultiBody.billing.payableAmount, 1300);
  assert.equal(approveMultiBody.billing.advanceInvoice.status, 'advance');
  assert.ok(approveMultiBody.whatsappUrl.startsWith('https://wa.me/'));

  // Before next cycle day (Nov 14): must NOT create Nov pending invoice (strictly non-prorated monthly cycles)
  const syncBeforeRes = await fetch(`${baseUrl}/api/admin/fees/sync-cycles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ branchId: byName['Dwaraka Tirumala'].id, referenceDate: '2026-11-14' }),
  });
  assert.equal(syncBeforeRes.status, 200);
  const syncBeforeBody = await syncBeforeRes.json();
  assert.equal(syncBeforeBody.createdCount, 0);

  // On cycle day (Nov 15): creates exactly 1 pending invoice for Rs.1300
  const syncOnRes = await fetch(`${baseUrl}/api/admin/fees/sync-cycles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ branchId: byName['Dwaraka Tirumala'].id, referenceDate: '2026-11-15' }),
  });
  assert.equal(syncOnRes.status, 200);
  const syncOnBody = await syncOnRes.json();
  assert.equal(syncOnBody.createdCount, 1);
  assert.equal(Number(syncOnBody.invoices[0].amount_due), 1300);
  assert.equal(syncOnBody.invoices[0].status, 'pending');

  // Re-running sync on same day is idempotent (0 duplicates)
  const syncRepeatRes = await fetch(`${baseUrl}/api/admin/fees/sync-cycles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ branchId: byName['Dwaraka Tirumala'].id, referenceDate: '2026-11-15' }),
  });
  const syncRepeatBody = await syncRepeatRes.json();
  assert.equal(syncRepeatBody.createdCount, 0);

  // Bulk WhatsApp fee reminder links
  const waRemRes = await fetch(`${baseUrl}/api/admin/notifications/whatsapp-reminders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ branchId: byName['Dwaraka Tirumala'].id, mode: 'pending_fees' }),
  });
  assert.equal(waRemRes.status, 200);
  const waRemBody = await waRemRes.json();
  assert.equal(waRemBody.count, 1);
  assert.match(waRemBody.notifications[0].whatsappUrl, /^https:\/\/wa\.me\/919876543211/);

  // Mark Received flips Red pending -> Green paid & creates receipt
  const markRecRes = await fetch(`${baseUrl}/api/admin/fees/${syncOnBody.invoices[0].id}/mark-received`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ paymentMethod: 'UPI' }),
  });
  assert.equal(markRecRes.status, 200);
  const markRecBody = await markRecRes.json();
  assert.equal(markRecBody.invoice.status, 'paid');
  assert.match(markRecBody.payment.receipt_number, /^RRA-RCP-/);
  assert.ok(markRecBody.whatsappUrl.includes('CLEARED'));

  // Student A (Bhimadolu) CANNOT view Student B (Dwaraka Tirumala) receipt!
  const otherReceiptRes = await fetch(`${baseUrl}/api/portal/fees/receipts/${markRecBody.payment.id}`, {
    headers: { Cookie: studentCookie },
  });
  assert.equal(otherReceiptRes.status, 403);

  // Login as Student B (Meera) & fetch own receipt + portal dashboard
  const meeraLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: `RRA${year}2001`, password: 'StudentPass2!' }),
  });
  const meeraCookie = extractCookie(meeraLoginRes);
  const ownReceiptRes = await fetch(`${baseUrl}/api/portal/fees/receipts/${markRecBody.payment.id}`, {
    headers: { Cookie: meeraCookie },
  });
  assert.equal(ownReceiptRes.status, 200);

  // 15. Re-enrollment Lookup preserves original Academy ID
  const directStuRes = await fetch(`${baseUrl}/api/admin/students/direct`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      branch_id: byName['Bhimadolu'].id,
      full_name: 'Direct Walkin Student',
      mobile_number: '9777766665',
      password: 'WalkinPass1!',
      courses: ['Shotokan Karate'],
      initial_advance_paid: true,
    }),
  });
  assert.equal(directStuRes.status, 201);
  const directStuBody = await directStuRes.json();
  const originalWalkinId = directStuBody.user.academyId;

  // Deactivate then lookup & re-enroll under exact same Academy ID
  await fetch(`${baseUrl}/api/admin/users/${directStuBody.user.id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ status: 'inactive' }),
  });
  const lookupRes = await fetch(`${baseUrl}/api/admin/students/lookup?q=${originalWalkinId}`, {
    headers: { Cookie: adminCookie },
  });
  const lookupBody = await lookupRes.json();
  assert.equal(lookupBody.students.length, 1);

  const reEnrollRes = await fetch(`${baseUrl}/api/admin/students/${directStuBody.user.id}/re-enroll`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ courses: ['Shotokan Karate', 'Folk Dance'] }),
  });
  assert.equal(reEnrollRes.status, 200);
  const reEnrollBody = await reEnrollRes.json();
  assert.equal(reEnrollBody.user.academyId, originalWalkinId);
  assert.equal(reEnrollBody.user.status, 'active');
  assert.equal(reEnrollBody.enrollments.length, 2);

  // 16. Batches, Master Attendance Marking, Progress Evaluation, Awards & Salary Update
  const createBatchRes = await fetch(`${baseUrl}/api/admin/batches`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      branchId: byName['Bhimadolu'].id,
      name: 'Bhimadolu Evening Kuchipudi',
      courseName: 'Kuchipudi',
      masterUserId: regMasterBhimBody.user.id,
      studentIds: [regStuBody.user.id],
    }),
  });
  assert.equal(createBatchRes.status, 201);
  const createdBatch = (await createBatchRes.json()).batch;

  const markAttRes = await fetch(`${baseUrl}/api/master/batches/${createdBatch.id}/attendance`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: masterSessionCookie },
    body: JSON.stringify({
      attendanceDate: '2026-12-20',
      entries: [{ studentUserId: regStuBody.user.id, status: 'present' }],
    }),
  });
  assert.equal(markAttRes.status, 201);

  const evalRes = await fetch(`${baseUrl}/api/master/evaluations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: masterSessionCookie },
    body: JSON.stringify({
      studentUserId: regStuBody.user.id,
      stagePresence: 9,
      discipline: 10,
      expressions: 9,
      confidence: 9,
      uniformCompliance: 10,
      notes: 'Excellent footwork and expressions',
    }),
  });
  assert.equal(evalRes.status, 201);

  const awardRes = await fetch(`${baseUrl}/api/admin/awards`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      recipientType: 'student',
      userId: regStuBody.user.id,
      title: '1st Prize State Dance Fest',
      category: 'first_prize',
    }),
  });
  assert.equal(awardRes.status, 201);

  const salaryUpdRes = await fetch(`${baseUrl}/api/admin/masters/${regMasterBhimBody.user.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ monthlySalary: 28000 }),
  });
  assert.equal(salaryUpdRes.status, 200);

  // Student portal dashboard reflects 100% live attendance + evaluation + award!
  const stuPortalRes = await fetch(`${baseUrl}/api/portal/dashboard`, {
    headers: { Cookie: studentCookie },
  });
  assert.equal(stuPortalRes.status, 200);
  const stuPortalBody = await stuPortalRes.json();
  assert.equal(stuPortalBody.attendance.attendedCount, 1);
  assert.equal(stuPortalBody.attendance.ratePct, 100);
  assert.equal(stuPortalBody.evaluations.length, 1);
  assert.equal(stuPortalBody.awards.length, 1);

  // 17. Official Student Progress Card API & Strict RBAC Checks
  // 17a. Student self-portal progress card (feeSummary gated off unless ?includeFees=1)
  const selfCardRes = await fetch(`${baseUrl}/api/portal/progress-card`, {
    headers: { Cookie: studentCookie },
  });
  assert.equal(selfCardRes.status, 200);
  const selfCard = await selfCardRes.json();
  assert.equal(selfCard.student.academyId, regStuBody.user.academyId);
  assert.equal(selfCard.attendance.ratePct, 100);
  assert.equal(selfCard.performance.skills.length, 5);
  assert.equal(selfCard.performance.overallScore, 94);
  assert.equal(selfCard.performance.grade, 'A+');
  assert.equal(selfCard.awardsSummary.totalCount, 1);
  assert.equal(selfCard.feeSummary, null);

  const selfCardFeesRes = await fetch(`${baseUrl}/api/portal/progress-card?includeFees=1`, {
    headers: { Cookie: studentCookie },
  });
  assert.equal(selfCardFeesRes.status, 200);
  const selfCardFees = await selfCardFeesRes.json();
  assert.ok(selfCardFees.feeSummary !== null);

  // 17b. Cross-student access blocked for student_parent
  const crossStudentRes = await fetch(`${baseUrl}/api/students/${reEnrollBody.user.id}/progress-card`, {
    headers: { Cookie: studentCookie },
  });
  assert.equal(crossStudentRes.status, 403);

  // 17c. Assigned master can view student progress card (without feeSummary)
  const masterCardRes = await fetch(`${baseUrl}/api/students/${regStuBody.user.id}/progress-card`, {
    headers: { Cookie: masterSessionCookie },
  });
  assert.equal(masterCardRes.status, 200);
  const masterCard = await masterCardRes.json();
  assert.equal(masterCard.feeSummary, null);
  assert.equal(masterCard.signOffs.founderName, 'Sri Rock Rajesh');

  // Unassigned master blocked from unrelated student
  const masterBlockedRes = await fetch(`${baseUrl}/api/students/${reEnrollBody.user.id}/progress-card`, {
    headers: { Cookie: masterSessionCookie },
  });
  assert.equal(masterBlockedRes.status, 403);

  // 17d. Branch admin scoped strictly to assigned branch
  const dtAdminRes = await fetch(`${baseUrl}/api/admin/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      role: 'branch_admin',
      branch_id: byName['Dwaraka Tirumala'].id,
      full_name: 'DT Card Branch Admin',
      mobile_number: '9988776611',
      password: 'DtAdminPassword@123',
    }),
  });
  assert.equal(dtAdminRes.status, 201);

  const dtAdminLoginRes = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: '9988776611', password: 'DtAdminPassword@123' }),
  });
  assert.equal(dtAdminLoginRes.status, 200);
  const dtAdminCookie = extractCookie(dtAdminLoginRes);

  const crossBranchRes = await fetch(`${baseUrl}/api/students/${regStuBody.user.id}/progress-card`, {
    headers: { Cookie: dtAdminCookie },
  });
  assert.equal(crossBranchRes.status, 403);

  // 17e. Super admin gets multi-course student under single academy_id with fee summary
  const adminMultiCardRes = await fetch(`${baseUrl}/api/students/${reEnrollBody.user.id}/progress-card`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(adminMultiCardRes.status, 200);
  const adminMultiCard = await adminMultiCardRes.json();
  assert.equal(adminMultiCard.student.academyId, originalWalkinId);
  assert.equal(adminMultiCard.enrollments.length, 2);
  assert.ok(adminMultiCard.feeSummary !== null);

  // 18. Student Profile Inspector Search & Profile API + Strict Branch RBAC
  // 18a. Super admin search by academy_id, mobile, and partial name
  const searchByIdRes = await fetch(`${baseUrl}/api/admin/students/search?q=${encodeURIComponent(regStuBody.user.academyId)}`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(searchByIdRes.status, 200);
  const searchByIdBody = await searchByIdRes.json();
  assert.equal(searchByIdBody.students.length, 1);
  assert.equal(searchByIdBody.students[0].id, regStuBody.user.id);

  const searchByMobileRes = await fetch(`${baseUrl}/api/admin/students/search?q=${encodeURIComponent(regStuBody.user.mobileNumber)}`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(searchByMobileRes.status, 200);
  const searchByMobileBody = await searchByMobileRes.json();
  assert.equal(searchByMobileBody.students[0].id, regStuBody.user.id);

  const searchByNameRes = await fetch(`${baseUrl}/api/admin/students/search?q=Walk`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(searchByNameRes.status, 200);
  const searchByNameBody = await searchByNameRes.json();
  assert.ok(searchByNameBody.students.some((s) => s.id === reEnrollBody.user.id));

  // Search by category ("dancers") & combined course + branch ("dancer bhimadolu")
  const searchDancersRes = await fetch(`${baseUrl}/api/admin/students/search?q=dancers`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(searchDancersRes.status, 200);
  const searchDancersBody = await searchDancersRes.json();
  assert.ok(searchDancersBody.students.some((s) => s.id === regDtBody.user.id));
  assert.ok(searchDancersBody.students.some((s) => s.id === reEnrollBody.user.id));

  const searchBhimDancerRes = await fetch(`${baseUrl}/api/admin/students/search?q=${encodeURIComponent('dancer bhimadolu')}`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(searchBhimDancerRes.status, 200);
  const searchBhimDancerBody = await searchBhimDancerRes.json();
  assert.ok(searchBhimDancerBody.students.some((s) => s.id === reEnrollBody.user.id));
  assert.ok(!searchBhimDancerBody.students.some((s) => s.id === regDtBody.user.id));
  assert.ok(searchBhimDancerBody.students.every((s) => s.branchName === 'Bhimadolu'));

  const searchDtDancerRes = await fetch(
    `${baseUrl}/api/admin/students/search?q=dancer&branchId=${byName['Dwaraka Tirumala'].id}`,
    { headers: { Cookie: adminCookie } }
  );
  assert.equal(searchDtDancerRes.status, 200);
  const searchDtDancerBody = await searchDtDancerRes.json();
  assert.ok(searchDtDancerBody.students.some((s) => s.id === regDtBody.user.id));
  assert.ok(!searchDtDancerBody.students.some((s) => s.id === reEnrollBody.user.id));

  const searchPullaDancerRes = await fetch(
    `${baseUrl}/api/admin/students/search?q=dancer&branchId=${byName['Pulla'].id}`,
    { headers: { Cookie: adminCookie } }
  );
  assert.equal(searchPullaDancerRes.status, 200);
  const searchPullaDancerBody = await searchPullaDancerRes.json();
  assert.equal(searchPullaDancerBody.students.length, 0);

  // 18b. Super admin fetches aggregated profile for Student Profile Inspector
  const inspectorRes = await fetch(`${baseUrl}/api/admin/students/${regStuBody.user.id}/profile`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(inspectorRes.status, 200);
  const inspectorBody = await inspectorRes.json();
  assert.equal(inspectorBody.profile.academyId, regStuBody.user.academyId);
  assert.equal(inspectorBody.attendance.ratePct, 100);
  assert.equal(inspectorBody.evaluations.latest.overallScore, 94);
  assert.equal(inspectorBody.awardsSummary.totalCount, 1);
  assert.ok(Array.isArray(inspectorBody.fees.invoices));

  // 18c. Branch admin from Dwaraka Tirumala blocked from viewing Bhimadolu student profile or finding via search
  const dtSearchRes = await fetch(`${baseUrl}/api/admin/students/search?q=${encodeURIComponent(regStuBody.user.academyId)}`, {
    headers: { Cookie: dtAdminCookie },
  });
  assert.equal(dtSearchRes.status, 200);
  const dtSearchBody = await dtSearchRes.json();
  assert.equal(dtSearchBody.students.length, 0);

  const dtInspectorBlockRes = await fetch(`${baseUrl}/api/admin/students/${regStuBody.user.id}/profile`, {
    headers: { Cookie: dtAdminCookie },
  });
  assert.equal(dtInspectorBlockRes.status, 403);

  // 19. Phase 3: Branch-Scoped Attendance System (Bhimadolu multi-master + upsert + portal + admin reports)
  // Register & approve a Bhimadolu Music Master and a Bhimadolu Classical Vocal + Folk Dance student
  const musicMasterRegRes = await fetch(`${baseUrl}/api/auth/register/master`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      branch_id: byName['Bhimadolu'].id,
      full_name: 'Bhimadolu Music Master',
      mobile_number: '9666655544',
      password: 'MusicMasterPass@1',
      specialization: 'Classical Vocal',
    }),
  });
  assert.equal(musicMasterRegRes.status, 201);
  const musicMasterUser = (await musicMasterRegRes.json()).user;

  await fetch(`${baseUrl}/api/admin/users/${musicMasterUser.id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ status: 'active' }),
  });

  const musicMasterLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: musicMasterUser.academyId, password: 'MusicMasterPass@1' }),
  });
  assert.equal(musicMasterLoginRes.status, 200);
  const musicMasterCookie = extractCookie(musicMasterLoginRes);

  // Create a Bhimadolu Classical Vocal batch for Music Master + Bhimadolu Dance batch for Dance Master
  const bhimMusicBatchRes = await fetch(`${baseUrl}/api/admin/batches`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      branchId: byName['Bhimadolu'].id,
      name: 'Bhimadolu Morning Vocal',
      courseName: 'Classical Vocal',
      masterUserId: musicMasterUser.id,
    }),
  });
  assert.equal(bhimMusicBatchRes.status, 201);
  const bhimMusicBatch = (await bhimMusicBatchRes.json()).batch;

  // Enroll existing Bhimadolu student into both Classical Vocal and Folk Dance -> syncs into matching Music batch
  const multiEnrollRes = await fetch(`${baseUrl}/api/admin/students/${reEnrollBody.user.id}/re-enroll`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ courses: ['Classical Vocal', 'Folk Dance'] }),
  });
  assert.equal(multiEnrollRes.status, 200);

  // Music Master sees ONLY their own Music batch & roster containing the Bhimadolu Classical Vocal student
  const musicBatchesRes = await fetch(`${baseUrl}/api/master/batches`, {
    headers: { Cookie: musicMasterCookie },
  });
  assert.equal(musicBatchesRes.status, 200);
  const musicBatchesBody = await musicBatchesRes.json();
  assert.equal(musicBatchesBody.batches.length, 1);
  assert.equal(musicBatchesBody.batches[0].id, bhimMusicBatch.id);
  assert.ok(musicBatchesBody.batches[0].students.some((s) => s.id === reEnrollBody.user.id));

  // Dance Master (masterSessionCookie) CANNOT view or mark Music Master's batch roster (403)
  const crossDiscViewRes = await fetch(
    `${baseUrl}/api/master/batches/${bhimMusicBatch.id}/attendance?date=2026-12-21`,
    { headers: { Cookie: masterSessionCookie } }
  );
  assert.equal(crossDiscViewRes.status, 403);

  const crossDiscMarkRes = await fetch(`${baseUrl}/api/master/batches/${bhimMusicBatch.id}/attendance`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: masterSessionCookie },
    body: JSON.stringify({
      attendanceDate: '2026-12-21',
      entries: [{ studentUserId: reEnrollBody.user.id, status: 'present' }],
    }),
  });
  assert.equal(crossDiscMarkRes.status, 403);

  // Saving attendance twice on the same date upserts cleanly without creating duplicates
  const upsert1Res = await fetch(`${baseUrl}/api/master/batches/${bhimMusicBatch.id}/attendance`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: musicMasterCookie },
    body: JSON.stringify({
      attendanceDate: '2026-12-21',
      entries: [{ studentUserId: reEnrollBody.user.id, status: 'present' }],
    }),
  });
  assert.equal(upsert1Res.status, 201);

  const upsert2Res = await fetch(`${baseUrl}/api/master/batches/${bhimMusicBatch.id}/attendance`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: musicMasterCookie },
    body: JSON.stringify({
      attendanceDate: '2026-12-21',
      entries: [{ studentUserId: reEnrollBody.user.id, status: 'absent', notes: 'Updated after check' }],
    }),
  });
  assert.equal(upsert2Res.status, 201);

  const dateRosterRes = await fetch(
    `${baseUrl}/api/master/batches/${bhimMusicBatch.id}/attendance?date=2026-12-21`,
    { headers: { Cookie: musicMasterCookie } }
  );
  assert.equal(dateRosterRes.status, 200);
  const dateRosterBody = await dateRosterRes.json();
  assert.equal(dateRosterBody.roster.find((s) => s.id === reEnrollBody.user.id)?.status, 'absent');

  // Admin branch-scoped student & master attendance reports + RBAC check
  const adminStuAttRes = await fetch(
    `${baseUrl}/api/admin/attendance/students?branchId=${byName['Bhimadolu'].id}&course=Music&date=2026-12-21`,
    { headers: { Cookie: adminCookie } }
  );
  assert.equal(adminStuAttRes.status, 200);
  const adminStuAttBody = await adminStuAttRes.json();
  assert.equal(adminStuAttBody.records.length, 1);
  assert.equal(adminStuAttBody.records[0].status, 'absent');

  const adminMasterAttRes = await fetch(
    `${baseUrl}/api/admin/attendance/masters?branchId=${byName['Bhimadolu'].id}`,
    { headers: { Cookie: adminCookie } }
  );
  assert.equal(adminMasterAttRes.status, 200);
  const adminMasterAttBody = await adminMasterAttRes.json();
  assert.ok(adminMasterAttBody.records.length >= 1);

  // Branch admin from Dwaraka Tirumala blocked (403) when querying Bhimadolu attendance
  const dtBlockedStuAttRes = await fetch(
    `${baseUrl}/api/admin/attendance/students?branchId=${byName['Bhimadolu'].id}`,
    { headers: { Cookie: dtAdminCookie } }
  );
  assert.equal(dtBlockedStuAttRes.status, 403);

  const dtBlockedMasterAttRes = await fetch(
    `${baseUrl}/api/admin/attendance/masters?branchId=${byName['Bhimadolu'].id}`,
    { headers: { Cookie: dtAdminCookie } }
  );
  assert.equal(dtBlockedMasterAttRes.status, 403);

  // Student live portal attendance endpoint
  const portalAttRes = await fetch(`${baseUrl}/api/portal/attendance`, {
    headers: { Cookie: studentCookie },
  });
  assert.equal(portalAttRes.status, 200);
  const portalAttBody = await portalAttRes.json();
  assert.equal(portalAttBody.attendedCount, 1);
  assert.equal(portalAttBody.totalSessions, 1);
  assert.equal(portalAttBody.ratePct, 100);

  // Student Attendance Maker ensure-default idempotency + roster sync
  const ensureRes = await fetch(`${baseUrl}/api/master/batches/ensure-default`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: musicMasterCookie },
    body: JSON.stringify({}),
  });
  assert.equal(ensureRes.status, 200);
  const ensureBody = await ensureRes.json();
  assert.equal(ensureBody.batch.id, bhimMusicBatch.id);
  assert.ok(ensureBody.roster.some((s) => s.id === reEnrollBody.user.id));

  // Public student registration with specialization dropdown value records student_enrollments entry
  const stuSpecRes = await fetch(`${baseUrl}/api/auth/register/student`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      branch_id: byName['Bhimadolu'].id,
      full_name: 'Specialization Student',
      mobile_number: '9555544433',
      password: 'SpecPassword@1',
      specialization: 'Dance',
    }),
  });
  assert.equal(stuSpecRes.status, 201);
  const stuSpecBody = await stuSpecRes.json();
  assert.equal(stuSpecBody.user.specialization, 'Dance');
  assert.equal(stuSpecBody.user.profile.student_name, 'Specialization Student');
  assert.equal(stuSpecBody.user.enrollments.length, 1);
  assert.equal(stuSpecBody.user.enrollments[0].courseName, 'Dance');

  // Edit Student Profile & Courses (super_admin allowed; cross-branch branch_admin blocked 403)
  const dtEditBlockedRes = await fetch(`${baseUrl}/api/admin/students/${stuSpecBody.user.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: dtAdminCookie },
    body: JSON.stringify({ full_name: 'Hacked Name' }),
  });
  assert.equal(dtEditBlockedRes.status, 403);

  const editStuRes = await fetch(`${baseUrl}/api/admin/students/${stuSpecBody.user.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      full_name: 'Specialization Student Updated',
      guardian_name: 'Parent Updated',
      courses: ['Bharatanatyam', 'Kuchipudi'],
    }),
  });
  assert.equal(editStuRes.status, 200);
  const editStuBody = await editStuRes.json();
  assert.equal(editStuBody.user.fullName, 'Specialization Student Updated');
  assert.equal(editStuBody.enrollments.length, 2);

  // Verify markedAt timestamp is returned on attendance endpoints
  assert.ok(adminStuAttBody.records[0].markedAt);
  assert.ok(portalAttBody.recentMarks[0].markedAt);

  // Direct Master Entry (Super Admin only)
  const branchBlockedDirectMaster = await fetch(`${baseUrl}/api/admin/masters/direct`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: dtAdminCookie },
    body: JSON.stringify({
      branch_id: byName['Bhimadolu'].id,
      full_name: 'Blocked Master',
      mobile_number: '9444433322',
      password: 'MasterPassword1!',
      specialization: 'Kuchipudi',
    }),
  });
  assert.equal(branchBlockedDirectMaster.status, 403);

  const directMasterRes = await fetch(`${baseUrl}/api/admin/masters/direct`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      branch_id: byName['Bhimadolu'].id,
      full_name: 'Direct Master Sri',
      mobile_number: '9444433322',
      email: 'direct.master@rockrajesh.test',
      password: 'MasterPassword1!',
      specialization: 'Kuchipudi',
      monthly_salary: 30000,
    }),
  });
  assert.equal(directMasterRes.status, 201);
  const directMasterBody = await directMasterRes.json();
  assert.equal(directMasterBody.user.role, 'master');
  assert.equal(directMasterBody.user.status, 'active');
  assert.equal(directMasterBody.masterProfile.specialization, 'Kuchipudi');
  assert.equal(Number(directMasterBody.masterProfile.monthly_salary), 30000);

  // Full Master Profile Edit (Super Admin)
  const editMasterRes = await fetch(`${baseUrl}/api/admin/masters/${directMasterBody.user.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      fullName: 'Direct Master Sri Updated',
      mobileNumber: '9444433322',
      branchId: byName['Pulla'].id,
      specialization: 'Bharatanatyam',
      monthlySalary: 35000,
      status: 'active',
    }),
  });
  assert.equal(editMasterRes.status, 200);
  const editMasterBody = await editMasterRes.json();
  assert.equal(editMasterBody.user.fullName, 'Direct Master Sri Updated');
  assert.equal(editMasterBody.user.branchName, 'Pulla');
  assert.equal(editMasterBody.masterProfile.specialization, 'Bharatanatyam');
  assert.equal(Number(editMasterBody.masterProfile.monthly_salary), 35000);

  // Full Student Profile Edit (Super Admin)
  const editStudentRes = await fetch(`${baseUrl}/api/admin/students/${stuSpecBody.user.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      full_name: 'Specialization Student Updated',
      mobile_number: '9555544433',
      branch_id: byName['Bhimadolu'].id,
      status: 'active',
      gender: 'Female',
      date_of_birth: '2014-05-12',
      guardian_name: 'Ramesh Rao',
      guardian_rel: 'Father',
      address: 'Main Road, Bhimadolu',
      courses: ['Kuchipudi', 'Classical Vocal'],
      monthly_amount: 1800,
      sibling_concession: 200,
      cycle_day: 5,
      newAwards: [
        {
          title: 'State Cultural First Prize',
          category: 'first_prize',
          eventName: 'Andhra Natyam Utsav',
          awardDate: '2026-12-20',
          notes: 'Outstanding stage grace',
        },
      ],
    }),
  });
  assert.equal(editStudentRes.status, 200);
  const editStudentBody = await editStudentRes.json();
  assert.equal(editStudentBody.user.fullName, 'Specialization Student Updated');
  assert.equal(editStudentBody.user.status, 'active');
  assert.equal(editStudentBody.awards.length, 1);
  assert.equal(editStudentBody.awards[0].title, 'State Cultural First Prize');

  const editedProfileRes = await fetch(`${baseUrl}/api/admin/students/${stuSpecBody.user.id}/profile`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(editedProfileRes.status, 200);
  const editedProfile = await editedProfileRes.json();
  assert.equal(editedProfile.profile.guardianName, 'Ramesh Rao');
  assert.equal(editedProfile.profile.gender, 'Female');
  assert.equal(editedProfile.fees.plan.monthlyAmount, 1800);
  assert.equal(editedProfile.fees.plan.cycleDay, 5);
  assert.equal(editedProfile.awards.length, 1);
  assert.equal(editedProfile.awards[0].eventName, 'Andhra Natyam Utsav');

  // Blood group + Photo upload via FormData on Direct Student & Master Entry
  const directStuFd = new FormData();
  directStuFd.append('branch_id', String(byName['Pulla'].id));
  directStuFd.append('full_name', 'Blood Group Student');
  directStuFd.append('mobile_number', '9333322211');
  directStuFd.append('password', 'StudentPass@1');
  directStuFd.append('blood_group', 'O+');
  directStuFd.append('courses', 'Kuchipudi,Bharatanatyam');
  directStuFd.append('photo', new Blob([Buffer.from('fake-img')], { type: 'image/jpeg' }), 'stu.jpg');

  const directStuPhotoRes = await fetch(`${baseUrl}/api/admin/students/direct`, {
    method: 'POST',
    headers: { Cookie: adminCookie },
    body: directStuFd,
  });
  assert.equal(directStuPhotoRes.status, 201);
  const directStuPhotoBody = await directStuPhotoRes.json();
  assert.equal(directStuPhotoBody.user.bloodGroup, 'O+');
  assert.ok(directStuPhotoBody.user.photoUrl);

  const directMstFd = new FormData();
  directMstFd.append('branch_id', String(byName['Pulla'].id));
  directMstFd.append('full_name', 'Blood Group Master');
  directMstFd.append('mobile_number', '9333322212');
  directMstFd.append('password', 'MasterPass@1');
  directMstFd.append('specialization', 'Kuchipudi');
  directMstFd.append('blood_group', 'AB+');
  directMstFd.append('photo', new Blob([Buffer.from('fake-img')], { type: 'image/jpeg' }), 'mst.jpg');

  const directMstPhotoRes = await fetch(`${baseUrl}/api/admin/masters/direct`, {
    method: 'POST',
    headers: { Cookie: adminCookie },
    body: directMstFd,
  });
  assert.equal(directMstPhotoRes.status, 201);
  const directMstPhotoBody = await directMstPhotoRes.json();
  assert.equal(directMstPhotoBody.user.bloodGroup, 'AB+');
  assert.ok(directMstPhotoBody.user.photoUrl);

  // Multiple punch-in / punch-out sessions per day for Master
  const secondPunchIn = await fetch(`${baseUrl}/api/master/attendance/punch-in`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: masterSessionCookie },
    body: JSON.stringify({}),
  });
  assert.equal(secondPunchIn.status, 201);
  const secondPunchOut = await fetch(`${baseUrl}/api/master/attendance/punch-out`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: masterSessionCookie },
    body: JSON.stringify({}),
  });
  assert.equal(secondPunchOut.status, 200);

  // Universal Master Student Attendance across ALL branches & ALL courses
  const uniRosterRes = await fetch(
    `${baseUrl}/api/master/attendance/roster?branchId=ALL&course=ALL&date=2026-12-30`,
    { headers: { Cookie: masterSessionCookie } }
  );
  assert.equal(uniRosterRes.status, 200);
  const uniRosterBody = await uniRosterRes.json();
  assert.ok(uniRosterBody.students.some((s) => s.id === directStuPhotoBody.user.id));

  const uniMarkRes = await fetch(`${baseUrl}/api/master/attendance/mark`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: masterSessionCookie },
    body: JSON.stringify({
      attendanceDate: '2026-12-30',
      branchId: 'ALL',
      course: 'ALL',
      entries: [{ studentUserId: directStuPhotoBody.user.id, status: 'present', courseName: 'Kuchipudi' }],
    }),
  });
  assert.equal(uniMarkRes.status, 201);
  const uniMarkBody = await uniMarkRes.json();
  assert.equal(uniMarkBody.savedCount, 1);

  // Course-wise evaluation & multi-course progress card verification
  const courseEvalRes = await fetch(`${baseUrl}/api/admin/evaluations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      studentUserId: directStuPhotoBody.user.id,
      courseName: 'Kuchipudi',
      stagePresence: 9,
      discipline: 10,
      expressions: 9,
      confidence: 9,
      uniformCompliance: 10,
      deductions: 0,
      notes: 'Great Kuchipudi posture',
    }),
  });
  assert.equal(courseEvalRes.status, 201);

  const multiCardRes = await fetch(`${baseUrl}/api/students/${directStuPhotoBody.user.id}/progress-card`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(multiCardRes.status, 200);
  const multiCardBody = await multiCardRes.json();
  assert.equal(multiCardBody.courseProgress.length, 2);
  const kuchipudiProg = multiCardBody.courseProgress.find((c) => c.courseName === 'Kuchipudi');
  assert.ok(kuchipudiProg);
  assert.equal(kuchipudiProg.overallScore, 94);
  assert.equal(kuchipudiProg.grade, 'A+');

  // Offline half/partial PhonePe payment + remaining balance Cash payment + WhatsApp reminder check
  const extraInvRes = await fetch(`${baseUrl}/api/admin/fees/extra`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      studentUserId: directStuPhotoBody.user.id,
      bucket: 'extra',
      periodLabel: 'Jan 2027 Monthly Fee',
      amountDue: 1500,
    }),
  });
  assert.equal(extraInvRes.status, 201);
  const extraInv = (await extraInvRes.json()).invoice;

  const halfPayRes = await fetch(`${baseUrl}/api/admin/fees/${extraInv.id}/mark-received`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      amountPaid: 750,
      paymentMethod: 'PhonePe',
      notes: 'PhonePe Txn #9988',
    }),
  });
  assert.equal(halfPayRes.status, 200);
  const halfPayBody = await halfPayRes.json();
  assert.equal(halfPayBody.invoice.status, 'partial');
  assert.equal(halfPayBody.remainingBalance, 750);
  assert.equal(halfPayBody.payment.payment_method, 'PhonePe');

  const partialReminderRes = await fetch(`${baseUrl}/api/admin/notifications/whatsapp-reminders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ branchId: byName['Pulla'].id, mode: 'pending_fees' }),
  });
  assert.equal(partialReminderRes.status, 200);
  const partialReminderBody = await partialReminderRes.json();
  const stuReminder = partialReminderBody.notifications.find((n) => n.studentUserId === directStuPhotoBody.user.id);
  assert.ok(stuReminder);
  assert.equal(stuReminder.totalDue, 750);

  const remPayRes = await fetch(`${baseUrl}/api/admin/fees/${extraInv.id}/mark-received`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      amountPaid: 750,
      paymentMethod: 'Cash',
    }),
  });
  assert.equal(remPayRes.status, 200);
  const remPayBody = await remPayRes.json();
  assert.equal(remPayBody.invoice.status, 'paid');
  assert.equal(remPayBody.remainingBalance, 0);

  // One-step direct offline payment (e.g., ₹2,000 paid via PhonePe) immediately visible in Student Portal
  const directOfflineRes = await fetch(`${baseUrl}/api/admin/fees/record-offline`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      studentUserId: regStuBody.user.id,
      bucket: 'monthly',
      periodLabel: 'Jan 2027 Monthly Fee',
      totalAmount: 2000,
      amountPaid: 2000,
      paymentMethod: 'PhonePe',
      notes: 'Offline PhonePe transfer at branch',
    }),
  });
  assert.equal(directOfflineRes.status, 201);
  const directOfflineBody = await directOfflineRes.json();
  assert.equal(directOfflineBody.invoice.status, 'paid');
  assert.equal(directOfflineBody.invoice.amount_paid, 2000);
  assert.equal(directOfflineBody.payment.payment_method, 'PhonePe');
  assert.equal(directOfflineBody.remainingBalance, 0);

  const portalAfterDirectRes = await fetch(`${baseUrl}/api/portal/dashboard`, {
    headers: { Cookie: studentCookie },
  });
  assert.equal(portalAfterDirectRes.status, 200);
  const portalAfterDirect = await portalAfterDirectRes.json();
  assert.ok(portalAfterDirect.feeSummary.totalPaid >= 2000);
  const directInvInPortal = portalAfterDirect.invoices.find((i) => i.periodLabel === 'Jan 2027 Monthly Fee');
  assert.ok(directInvInPortal);
  assert.equal(directInvInPortal.status, 'paid');
  assert.equal(Number(directInvInPortal.amountPaid), 2000);
  const directPayReceipt = portalAfterDirect.payments.find(
    (p) => p.receiptNumber === directOfflineBody.payment.receipt_number
  );
  assert.ok(directPayReceipt);
  assert.equal(Number(directPayReceipt.amountPaid), 2000);
  assert.equal(directPayReceipt.paymentMethod, 'PhonePe');

  // Self-service Student profile & photo update
  const stuFd = new FormData();
  stuFd.append('full_name', 'Aarav Sharma Updated');
  stuFd.append('blood_group', 'O+');
  stuFd.append('address', '42 Temple Street, Bhimadolu');
  stuFd.append('photo', new Blob([Buffer.from('fake-jpg-student')], { type: 'image/jpeg' }), 'student.jpg');
  const stuProfileRes = await fetch(`${baseUrl}/api/portal/profile`, {
    method: 'PUT',
    headers: { Cookie: studentCookie },
    body: stuFd,
  });
  assert.equal(stuProfileRes.status, 200);
  const stuProfileBody = await stuProfileRes.json();
  assert.equal(stuProfileBody.user.fullName, 'Aarav Sharma Updated');
  assert.equal(stuProfileBody.user.bloodGroup, 'O+');
  assert.equal(stuProfileBody.user.profile.address, '42 Temple Street, Bhimadolu');
  assert.ok(stuProfileBody.user.photoUrl.includes('/students/'));

  // Self-service Master profile & photo update
  const mstFd = new FormData();
  mstFd.append('full_name', 'Master Meena Updated');
  mstFd.append('blood_group', 'AB+');
  mstFd.append('specialization', 'Carnatic Vocal & Classical');
  mstFd.append('photo', new Blob([Buffer.from('fake-png-master')], { type: 'image/png' }), 'master.png');
  const mstProfileRes = await fetch(`${baseUrl}/api/master/profile`, {
    method: 'PUT',
    headers: { Cookie: musicMasterCookie },
    body: mstFd,
  });
  assert.equal(mstProfileRes.status, 200);
  const mstProfileBody = await mstProfileRes.json();
  assert.equal(mstProfileBody.user.fullName, 'Master Meena Updated');
  assert.equal(mstProfileBody.user.bloodGroup, 'AB+');
  assert.equal(mstProfileBody.user.profile.specialization, 'Carnatic Vocal & Classical');
  assert.ok(mstProfileBody.user.photoUrl.includes('/masters/'));

  // Duplicate mobile check on self-service profile update
  const dupProfileRes = await fetch(`${baseUrl}/api/portal/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
    body: JSON.stringify({
      full_name: 'Aarav Sharma Updated',
      mobile_number: mstProfileBody.user.mobileNumber,
    }),
  });
  assert.equal(dupProfileRes.status, 409);

  // Older / historical fee creation (pending -> mark paid -> pending deducted)
  const olderPendingRes = await fetch(`${baseUrl}/api/admin/fees/older`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      studentUserId: regStuBody.user.id,
      bucket: 'monthly',
      periodLabel: 'Oct 2026 Monthly Fee',
      billingCycleDate: '2026-10-05',
      amountDue: 1500,
      status: 'pending',
    }),
  });
  assert.equal(olderPendingRes.status, 201);
  const olderPendingBody = await olderPendingRes.json();
  assert.equal(olderPendingBody.invoice.status, 'pending');
  assert.equal(Number(olderPendingBody.invoice.amount_due), 1500);

  const feesBeforePayRes = await fetch(`${baseUrl}/api/admin/fees`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(feesBeforePayRes.status, 200);
  const feesBeforePay = await feesBeforePayRes.json();
  const pendingBefore = Number(feesBeforePay.summary.pendingTotal);
  assert.ok(pendingBefore >= 1500);

  const markOlderPaidRes = await fetch(`${baseUrl}/api/admin/fees/${olderPendingBody.invoice.id}/mark-received`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ amountPaid: 1500, paymentMethod: 'Cash' }),
  });
  assert.equal(markOlderPaidRes.status, 200);
  const markOlderPaidBody = await markOlderPaidRes.json();
  assert.equal(markOlderPaidBody.invoice.status, 'paid');

  const feesAfterPayRes = await fetch(`${baseUrl}/api/admin/fees`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(feesAfterPayRes.status, 200);
  const feesAfterPay = await feesAfterPayRes.json();
  assert.equal(Number(feesAfterPay.summary.pendingTotal), pendingBefore - 1500);

  // Older fee recorded as already paid with historical paidAt
  const olderPaidRes = await fetch(`${baseUrl}/api/admin/fees/older`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      studentUserId: regStuBody.user.id,
      bucket: 'monthly',
      periodLabel: 'Sep 2026 Monthly Fee',
      billingCycleDate: '2026-09-05',
      amountDue: 1500,
      status: 'paid',
      paymentMethod: 'PhonePe',
      paidAt: '2026-09-06',
    }),
  });
  assert.equal(olderPaidRes.status, 201);
  const olderPaidBody = await olderPaidRes.json();
  assert.equal(olderPaidBody.invoice.status, 'paid');
  assert.ok(olderPaidBody.payment?.receipt_number);

  // Deduct partial payment from total pending balance (FIFO across pending invoices)
  const partialInvRes = await fetch(`${baseUrl}/api/admin/fees/older`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      studentUserId: regStuBody.user.id,
      bucket: 'monthly',
      periodLabel: 'Nov 2026 Monthly Fee',
      billingCycleDate: '2026-11-05',
      amountDue: 1500,
      status: 'pending',
    }),
  });
  assert.equal(partialInvRes.status, 201);

  const deductRes = await fetch(`${baseUrl}/api/admin/fees/deduct-partial`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      studentUserId: regStuBody.user.id,
      amountPaid: 600,
      paymentMethod: 'PhonePe',
      paidAt: '2026-11-10',
      notes: 'Partial fee paid by parent',
    }),
  });
  assert.equal(deductRes.status, 200);
  const deductBody = await deductRes.json();
  assert.equal(deductBody.totalDeducted, 600);
  assert.ok(deductBody.payments.length >= 1);
  assert.equal(deductBody.updatedInvoices[0].status, 'partial');

  // Competition Level Checklist update via Edit Student -> reflected in Profile, Portal & Progress Card
  const compUpdateRes = await fetch(`${baseUrl}/api/admin/students/${regStuBody.user.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      competition_stats: [
        { level: 'National Level Competition', participated: true, participations: 2, won: 1 },
        { level: 'State Level Competition', participated: true, participations: 3, won: 2 },
        { level: 'District Level Competition', participated: false, participations: 0, won: 0 },
        { level: 'Local Level Competition', participated: false, participations: 0, won: 0 },
        { level: 'School Level Competition', participated: true, participations: 1, won: 1 },
      ],
    }),
  });
  assert.equal(compUpdateRes.status, 200);
  const compUpdateBody = await compUpdateRes.json();
  assert.equal(compUpdateBody.competitionStats.length, 5);
  assert.equal(compUpdateBody.competitionStats[0].participations, 2);
  assert.equal(compUpdateBody.competitionStats[0].won, 1);

  const portalCompRes = await fetch(`${baseUrl}/api/portal/dashboard`, {
    headers: { Cookie: studentCookie },
  });
  assert.equal(portalCompRes.status, 200);
  const portalCompBody = await portalCompRes.json();
  assert.equal(portalCompBody.competitionStats.length, 5);

  const pcCompRes = await fetch(`${baseUrl}/api/students/${regStuBody.user.id}/progress-card`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(pcCompRes.status, 200);
  const pcCompBody = await pcCompRes.json();
  assert.equal(pcCompBody.awardsSummary.totalParticipations, 6);
  assert.equal(pcCompBody.awardsSummary.totalWon, 4);
});
