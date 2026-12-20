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
});
