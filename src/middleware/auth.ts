import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { users, roles, profiles, teachers, students, classes } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  SESSION_COOKIE_NAME,
  hashPassword,
  parseCookies,
  verifySessionToken,
} from '../server/security.ts';

export type RoleName = 'admin' | 'guru' | 'siswa';

export interface AuthUserContext {
  id: number;
  uid: string | null;
  username: string;
  email: string;
  role: RoleName;
  mustChangePassword: boolean;
  fullName: string;
  pseudonym: string;
  avatarUrl: string;
  xp: number;
  level: number;
  teacherId?: number;
  studentId?: number;
  classId?: number | null;
  className?: string;
  gradeLevel?: string;
  nis?: string;
  nisn?: string;
}

export interface AuthRequest extends Request {
  authUser?: AuthUserContext;
}

const ADMIN_OWNER_EMAIL = 'faisolindra74@gmail.com';
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export async function loadAuthUserById(userId: number): Promise<AuthUserContext | null> {
  const rows = await db
    .select({
      user: users,
      role: roles,
      profile: profiles,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .where(eq(users.id, userId))
    .limit(1);

  if (rows.length === 0 || !rows[0].user.isActive) return null;
  const { user, role, profile } = rows[0];
  const roleName = role.name as RoleName;

  const ctx: AuthUserContext = {
    id: user.id,
    uid: user.uid,
    username: user.username,
    email: user.email,
    role: roleName,
    mustChangePassword: Boolean(user.mustChangePassword),
    fullName: profile?.fullName || user.username,
    pseudonym: profile?.pseudonym || `Santri_${user.id}`,
    avatarUrl: profile?.avatarUrl || '',
    xp: profile?.xp || 0,
    level: profile?.level || 1,
  };

  if (roleName === 'guru') {
    const tRows = await db.select().from(teachers).where(eq(teachers.userId, user.id)).limit(1);
    if (tRows[0]) ctx.teacherId = tRows[0].id;
  } else if (roleName === 'siswa') {
    const sRows = await db
      .select({ student: students, cls: classes })
      .from(students)
      .leftJoin(classes, eq(students.classId, classes.id))
      .where(eq(students.userId, user.id))
      .limit(1);
    if (sRows[0]) {
      ctx.studentId = sRows[0].student.id;
      ctx.classId = sRows[0].student.classId;
      ctx.nis = sRows[0].student.nis;
      ctx.nisn = sRows[0].student.nisn;
      ctx.className = sRows[0].cls?.name || 'Belum Ditempatkan';
      ctx.gradeLevel = sRows[0].cls?.gradeLevel || 'X';
    }
  }
  return ctx;
}

export async function resolveFirebaseUser(
  uid: string,
  email: string,
  displayName?: string
): Promise<AuthUserContext | null> {
  const normalizedEmail = email.toLowerCase();
  const existingByUid = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (existingByUid[0]) {
    return loadAuthUserById(existingByUid[0].id);
  }

  const existingByEmail = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
  if (existingByEmail[0]) {
    await db
      .update(users)
      .set({ uid, lastLoginAt: new Date() })
      .where(eq(users.id, existingByEmail[0].id));
    return loadAuthUserById(existingByEmail[0].id);
  }

  // Only the verified application owner email can auto-link as Admin;
  // other Google accounts must be registered beforehand by an Admin (no self-elevation).
  if (normalizedEmail !== ADMIN_OWNER_EMAIL) {
    return null;
  }

  const roleRow = await db.select().from(roles).where(eq(roles.name, 'admin')).limit(1);
  if (!roleRow[0]) return null;

  const inserted = await db
    .insert(users)
    .values({
      uid,
      username: normalizedEmail.split('@')[0] + '_admin',
      email: normalizedEmail,
      passwordHash: hashPassword(uid + Date.now()),
      roleId: roleRow[0].id,
      isActive: true,
      mustChangePassword: false,
      lastLoginAt: new Date(),
    })
    .onConflictDoUpdate({
      target: users.email,
      set: { uid, lastLoginAt: new Date() },
    })
    .returning();

  const user = inserted[0];
  await db
    .insert(profiles)
    .values({
      userId: user.id,
      fullName: displayName || 'Administrator Madrasah',
      pseudonym: 'Admin_MH',
    })
    .onConflictDoNothing();

  return loadAuthUserById(user.id);
}

function hasValidCsrfHeader(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host.split(',')[0].trim()) return true;
    } catch {
      return false;
    }
  }
  return false;
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  let token = '';
  let authenticatedViaCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice('Bearer '.length).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME];
      authenticatedViaCookie = true;
    }
  }

  if (!token) {
    return res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan masuk terlebih dahulu.' });
  }

  // CSRF check for cookie-only mutating requests
  if (authenticatedViaCookie && MUTATING_METHODS.has(req.method.toUpperCase())) {
    if (!hasValidCsrfHeader(req)) {
      return res.status(403).json({ error: 'Permintaan ditolak demi keamanan sesi (CSRF).' });
    }
  }

  try {
    // 1. Custom signed session token
    if (token.startsWith('mh.')) {
      const payload = verifySessionToken(token);
      if (!payload) {
        return res.status(401).json({ error: 'Sesi telah kedaluwarsa. Silakan masuk kembali.' });
      }
      const userCtx = await loadAuthUserById(payload.userId);
      if (!userCtx) {
        return res.status(401).json({ error: 'Akun tidak aktif atau tidak ditemukan.' });
      }
      req.authUser = userCtx;
      return next();
    }

    // 2. Firebase ID token verification
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email) {
      return res.status(401).json({ error: 'Token Firebase tidak memiliki alamat email.' });
    }
    const userCtx = await resolveFirebaseUser(decoded.uid, decoded.email, decoded.name);
    if (!userCtx) {
      return res.status(403).json({
        error:
          'Akun Google Anda belum terdaftar oleh Admin Madrasah. Hubungi operator MA Mafatihul Huda.',
      });
    }
    req.authUser = userCtx;
    return next();
  } catch (err) {
    console.error('Auth verification error:', err);
    return res.status(401).json({ error: 'Token autentikasi tidak valid.' });
  }
};

export const requireRole = (...allowed: RoleName[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Autentikasi diperlukan.' });
    }
    if (!allowed.includes(req.authUser.role)) {
      return res.status(403).json({ error: 'Anda tidak memiliki hak akses untuk fitur ini.' });
    }
    return next();
  };
};
