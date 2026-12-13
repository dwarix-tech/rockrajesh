import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';

export function createAuthRouter(db) {
  const router = Router();

  router.post('/login', (req, res) => {
    const role = String(req.body?.role || '').trim();
    const uid = String(req.body?.uid || '').trim();
    const password = String(req.body?.password || '');

    if (!role || !uid || !password) {
      return res.status(400).json({ error: 'Role, ID and password are required' });
    }

    const user = db.prepare(`
      SELECT u.*, b.name AS branch_name
      FROM users u
      LEFT JOIN branches b ON b.id = u.branch_id
      WHERE LOWER(u.uid) = LOWER(?) AND u.role = ?
    `).get(uid, role);

    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid login credentials for this role' });
    }

    const payload = {
      sub: user.id,
      uid: user.uid,
      role: user.role,
      name: user.name,
      branchId: user.branch_id,
      branchName: user.branch_name,
      course: user.course,
    };

    const token = jwt.sign(payload, env.jwtSecret, { expiresIn: '7d' });

    return res.json({
      token,
      user: {
        id: user.id,
        uid: user.uid,
        role: user.role,
        name: user.name,
        email: user.email,
        phone: user.phone,
        branchId: user.branch_id,
        branchName: user.branch_name,
        course: user.course,
      },
    });
  });

  router.get('/me', requireAuth, (req, res) => {
    const user = db.prepare(`
      SELECT u.id, u.uid, u.role, u.name, u.email, u.phone, u.branch_id, u.course, u.created_at, b.name AS branch_name
      FROM users u
      LEFT JOIN branches b ON b.id = u.branch_id
      WHERE u.id = ?
    `).get(req.user.sub);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.json({
      user: {
        id: user.id,
        uid: user.uid,
        role: user.role,
        name: user.name,
        email: user.email,
        phone: user.phone,
        branchId: user.branch_id,
        branchName: user.branch_name,
        course: user.course,
      },
    });
  });

  return router;
}
