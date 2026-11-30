import { eq, and } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { activityLogs, notifications, profiles, achievements, users, roles } from '../db/schema.ts';
import { calculateLevelFromXp } from '../utils/scoring.ts';

export async function logActivity(params: {
  userId?: number | null;
  action: string;
  entityType?: string;
  entityId?: string | number;
  details?: string;
  ipAddress?: string;
}) {
  try {
    await db.insert(activityLogs).values({
      userId: params.userId ?? null,
      action: params.action,
      entityType: params.entityType || 'system',
      entityId: params.entityId !== undefined ? String(params.entityId) : '',
      details: params.details || '',
      ipAddress: params.ipAddress || '',
    });
  } catch (err) {
    console.error('Failed to write activity log:', err);
  }
}

export async function notifyUser(params: {
  userId: number;
  type: string;
  title: string;
  message: string;
  linkTarget?: string;
}) {
  try {
    await db.insert(notifications).values({
      userId: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      linkTarget: params.linkTarget || 'dashboard',
    });
  } catch (err) {
    console.error('Failed to send notification:', err);
  }
}

export async function notifyRole(params: {
  roleName: 'admin' | 'guru' | 'siswa';
  type: string;
  title: string;
  message: string;
  linkTarget?: string;
}) {
  try {
    const roleRows = await db.select().from(roles).where(eq(roles.name, params.roleName)).limit(1);
    if (!roleRows[0]) return;
    const targetUsers = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.roleId, roleRows[0].id), eq(users.isActive, true)));

    if (targetUsers.length === 0) return;
    await db.insert(notifications).values(
      targetUsers.map((u) => ({
        userId: u.id,
        type: params.type,
        title: params.title,
        message: params.message,
        linkTarget: params.linkTarget || 'dashboard',
      }))
    );
  } catch (err) {
    console.error('Failed to notify role:', err);
  }
}

export async function awardXp(
  userId: number,
  xpDelta: number,
  extraReadMinutes = 0
): Promise<{ xp: number; level: number }> {
  const existing = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1);
  if (!existing[0]) return { xp: 0, level: 1 };

  const newXp = Math.max(0, existing[0].xp + xpDelta);
  const { level } = calculateLevelFromXp(newXp);
  const newMinutes = existing[0].todayReadMinutes + Math.max(0, extraReadMinutes);

  await db
    .update(profiles)
    .set({ xp: newXp, level, todayReadMinutes: newMinutes })
    .where(eq(profiles.userId, userId));

  return { xp: newXp, level };
}

export async function grantAchievementIfNew(params: {
  userId: number;
  code: string;
  title: string;
  description: string;
  icon: string;
  xpReward: number;
}) {
  try {
    const existing = await db
      .select()
      .from(achievements)
      .where(and(eq(achievements.userId, params.userId), eq(achievements.code, params.code)))
      .limit(1);

    if (existing.length > 0) return false;

    await db.insert(achievements).values({
      userId: params.userId,
      code: params.code,
      title: params.title,
      description: params.description,
      icon: params.icon,
      xpReward: params.xpReward,
    });
    await awardXp(params.userId, params.xpReward);
    return true;
  } catch (err) {
    console.error('Failed to grant achievement:', err);
    return false;
  }
}
