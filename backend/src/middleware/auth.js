import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: env.isProd ? 'none' : 'lax',
    secure: env.isProd,
    path: '/',
    maxAge: SEVEN_DAYS_MS,
  };
}

export function issueSessionCookie(res, user) {
  const token = jwt.sign(
    {
      sub: user.id,
      academyId: user.academy_id ?? user.academyId,
      role: user.role,
      branchId: user.branch_id ?? user.branchId ?? null,
    },
    env.jwtSecret,
    { expiresIn: '7d' }
  );
  res.cookie(env.cookieName, token, getCookieOptions());
  return token;
}

export function clearSessionCookie(res) {
  res.clearCookie(env.cookieName, {
    httpOnly: true,
    sameSite: env.isProd ? 'none' : 'lax',
    secure: env.isProd,
    path: '/',
  });
}

export function requireAuth(req, res, next) {
  const token = req.cookies?.[env.cookieName];
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    req.user = jwt.verify(token, env.jwtSecret);
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission for this action' });
    }
    return next();
  };
}
