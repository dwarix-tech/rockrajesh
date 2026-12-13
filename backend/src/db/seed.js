import bcrypt from 'bcryptjs';

const INITIAL_BRANCHES = [
  {
    id: 'bhimadolu',
    name: 'Bhimadolu',
    badge: 'Head of Branches',
    address: 'Branch address to be updated',
    phone: '+91 90630 30366 / +91 79893 06616',
    timings: 'Mon – Sun · 10:00 AM – 8:00 PM',
  },
  {
    id: 'dwaraka-tirumala',
    name: 'Dwaraka Tirumala',
    badge: 'Cultural Activity Branch',
    address: 'Branch address to be updated',
    phone: '+91 90630 30366 / +91 79893 06616',
    timings: 'Mon – Sun · 10:00 AM – 8:00 PM',
  },
  {
    id: 'narayanapuram',
    name: 'Narayanapuram',
    badge: null,
    address: 'Branch address to be updated',
    phone: '+91 90630 30366 / +91 79893 06616',
    timings: 'Mon – Sun · 10:00 AM – 8:00 PM',
  },
  {
    id: 'gundugolunu',
    name: 'Gundugolunu',
    badge: null,
    address: 'Branch address to be updated',
    phone: '+91 90630 30366 / +91 79893 06616',
    timings: 'Mon – Sun · 10:00 AM – 8:00 PM',
  },
  {
    id: 'pulla',
    name: 'Pulla',
    badge: null,
    address: 'Branch address to be updated',
    phone: '+91 90630 30366 / +91 79893 06616',
    timings: 'Mon – Sun · 10:00 AM – 8:00 PM',
  },
];

const DEMO_USERS = [
  {
    uid: 'rockrajeshacademy@gmail.com',
    role: 'admin',
    name: 'Rock Rajesh Dance Master',
    email: 'rockrajeshacademy@gmail.com',
    phone: '9063030366',
    branch_id: 'bhimadolu',
    course: 'All Disciplines',
    password: 'Admin@2026',
  },
  {
    uid: 'BA-BHIMADOLU',
    role: 'branch',
    name: 'Bhimadolu Branch Coordinator',
    email: 'bhimadolu@rockrajeshacademy.in',
    phone: '9063030366',
    branch_id: 'bhimadolu',
    course: null,
    password: 'Branch@2026',
  },
  {
    uid: 'MAS-001',
    role: 'master',
    name: 'Kuchipudi Senior Master',
    email: null,
    phone: '7989306616',
    branch_id: 'bhimadolu',
    course: 'Kuchipudi',
    password: 'Master@2026',
  },
  {
    uid: 'RRA-2026-0001',
    role: 'student',
    name: 'Nagireddy Darshini',
    email: null,
    phone: '9063030366',
    branch_id: 'bhimadolu',
    course: 'Kuchipudi',
    password: 'Student@2026',
  },
  {
    uid: '9063030366',
    role: 'parent',
    name: 'Nagireddy Priya',
    email: null,
    phone: '9063030366',
    branch_id: 'bhimadolu',
    course: 'Kuchipudi',
    password: 'Parent@2026',
  },
];

export function seedDatabase(db) {
  const insertBranch = db.prepare(`
    INSERT OR IGNORE INTO branches (id, name, badge, address, phone, timings)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const b of INITIAL_BRANCHES) {
    insertBranch.run(b.id, b.name, b.badge, b.address, b.phone, b.timings);
  }

  const findUser = db.prepare('SELECT id FROM users WHERE uid = ? AND role = ?');
  const insertUser = db.prepare(`
    INSERT INTO users (uid, role, name, email, phone, branch_id, course, password_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const now = new Date().toISOString();
  for (const u of DEMO_USERS) {
    if (!findUser.get(u.uid, u.role)) {
      const hash = bcrypt.hashSync(u.password, 10);
      insertUser.run(u.uid, u.role, u.name, u.email, u.phone, u.branch_id, u.course, hash, now);
    }
  }
}
