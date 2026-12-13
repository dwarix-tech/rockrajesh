import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';

let server;
let dbInstance;
let baseUrl;
let tempDir;

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rra-api-test-'));
  const { app, db } = createApp({
    dbPath: path.join(tempDir, 'test.db'),
    uploadDir: path.join(tempDir, 'uploads'),
    corsOrigin: '*',
  });
  dbInstance = db;
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (dbInstance) {
    dbInstance.close();
  }
  if (tempDir) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

describe('Rock Rajesh Academy API', () => {
  it('returns health and seeded branches', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.branches, 5);

    const bRes = await fetch(`${baseUrl}/api/branches`);
    assert.equal(bRes.status, 200);
    const bData = await bRes.json();
    assert.equal(bData.branches.length, 5);
  });

  it('validates and creates an admission with photo upload and sequential refNo', async () => {
    const badRes = await fetch(`${baseUrl}/api/admissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'Test' }),
    });
    assert.equal(badRes.status, 400);

    const form = new FormData();
    form.append('fullName', 'Ananya Rao');
    form.append('dob', '2014-05-12');
    form.append('gender', 'Female');
    form.append('parentName', 'Srinivas Rao');
    form.append('relation', 'Father');
    form.append('mobile', '9876543210');
    form.append('address', 'Main Road, Bhimadolu');
    form.append('branch', 'bhimadolu');
    form.append('course', 'Kuchipudi');
    form.append('photo', new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' }), 'student.jpg');

    const res = await fetch(`${baseUrl}/api/admissions`, { method: 'POST', body: form });
    assert.equal(res.status, 201);
    const data = await res.json();
    assert.match(data.admission.refNo, /^RRA-\d{4}-0001$/);
    assert.equal(data.admission.branchName, 'Bhimadolu');
    assert.ok(data.admission.photoUrl.startsWith('/uploads/'));

    const photoRes = await fetch(`${baseUrl}${data.admission.photoUrl}`);
    assert.equal(photoRes.status, 200);
  });

  it('creates contact enquiries and enforces role auth on admin/branch/student routes', async () => {
    const eqRes = await fetch(`${baseUrl}/api/enquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Lakshmi',
        phone: '9848012345',
        branch: 'Bhimadolu',
        message: 'Looking for weekend Kuchipudi batch timings.',
      }),
    });
    assert.equal(eqRes.status, 201);

    // Unauthenticated access blocked
    const unauth = await fetch(`${baseUrl}/api/admissions`);
    assert.equal(unauth.status, 401);

    // Student login succeeds, but cannot list all admissions
    const sLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'student', uid: 'RRA-2026-0001', password: 'Student@2026' }),
    });
    assert.equal(sLogin.status, 200);
    const { token: studentToken } = await sLogin.json();

    const forbidden = await fetch(`${baseUrl}/api/admissions`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(forbidden.status, 403);

    // Super admin login succeeds and can approve admission
    const aLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'admin', uid: 'rockrajeshacademy@gmail.com', password: 'Admin@2026' }),
    });
    assert.equal(aLogin.status, 200);
    const { token: adminToken } = await aLogin.json();

    const listRes = await fetch(`${baseUrl}/api/admissions`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.equal(listData.admissions.length, 1);

    const patchRes = await fetch(`${baseUrl}/api/admissions/${listData.admissions[0].id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status: 'approved' }),
    });
    assert.equal(patchRes.status, 200);
    const patchData = await patchRes.json();
    assert.equal(patchData.status, 'approved');
  });
});
