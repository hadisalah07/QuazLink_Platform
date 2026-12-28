import { Router, Request, Response } from 'express';
import prisma from '../prisma';
import { requireAuth } from '../middleware/auth';
import { requireAdmin } from '../middleware/admin';
import { getCountryFlag } from '../lib/geoip';
import { hasEnterpriseCloudAccess, hasActiveSubscription } from './auth';

const router = Router();

// Apply auth + admin guard across all endpoints in this router
router.use(requireAuth, requireAdmin);

/**
 * GET /api/admin/analytics
 * Comprehensive dashboard metrics, user directory, active sessions, and geographic breakdown.
 */
router.get('/analytics', async (req: Request, res: Response) => {
  try {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);

    // 1. Parallel KPI Aggregations
    const [
      totalUsers,
      totalDevices,
      onlineDevicesCount,
      totalJobs,
      completedJobs,
      failedJobs,
      activeJobs,
      totalCampaigns,
      totalSocialAccounts,
      totalPosTerminals,
      activePosTerminals,
      usersRaw,
      onlineDevicesRaw,
      posTerminalsRaw,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.device.count(),
      prisma.device.count({
        where: {
          status: 'online',
          lastHeartbeat: { gte: fiveMinutesAgo },
        },
      }),
      prisma.job.count(),
      prisma.job.count({ where: { status: 'completed' } }),
      prisma.job.count({ where: { status: 'failed' } }),
      prisma.job.count({ where: { status: { in: ['active', 'dispatched', 'pending'] } } }),
      prisma.campaign.count(),
      prisma.socialAccount.count(),
      prisma.posTerminal.count({
        where: {
          NOT: [
            { hardwareId: 'QL-HW-TEST-VERIFY-123' },
            { businessName: 'Supermarket Test' },
          ],
        },
      }),
      prisma.posTerminal.count({
        where: {
          lastSeenAt: { gte: fifteenMinutesAgo },
          NOT: [
            { hardwareId: 'QL-HW-TEST-VERIFY-123' },
            { businessName: 'Supermarket Test' },
          ],
        },
      }),
      prisma.user.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          devices: {
            orderBy: { lastHeartbeat: 'desc' },
          },
          socialAccounts: {
            select: { id: true, platform: true, status: true },
          },
          _count: {
            select: { campaigns: true },
          },
        },
      }),
      prisma.device.findMany({
        where: {
          status: 'online',
          lastHeartbeat: { gte: fiveMinutesAgo },
        },
        include: {
          user: {
            select: { id: true, email: true, name: true },
          },
        },
        orderBy: { lastHeartbeat: 'desc' },
      }),
      prisma.posTerminal.findMany({
        where: {
          NOT: [
            { hardwareId: 'QL-HW-TEST-VERIFY-123' },
            { businessName: 'Supermarket Test' },
          ],
        },
        orderBy: { lastSeenAt: 'desc' },
      }),
    ]);

    // 2. Fetch Jobs count per user
    const userJobCounts = await prisma.job.groupBy({
      by: ['socialAccountId'],
      _count: { id: true },
    });

    // 3. Process Users Directory
    const countryMap = new Map<string, { country: string; countryCode: string; count: number; cities: Set<string> }>();

    const users = usersRaw.map((u) => {
      const isOnline = u.devices.some(
        (d) => d.status === 'online' && d.lastHeartbeat && d.lastHeartbeat >= fiveMinutesAgo
      );

      // Best effort country and city determination
      const primaryDevice = u.devices[0];
      const countryCode = u.countryCode || primaryDevice?.countryCode || 'EG';
      const country = u.country || primaryDevice?.country || 'Egypt';
      const city = u.city || primaryDevice?.city || 'Cairo';
      const flag = getCountryFlag(countryCode);

      // Aggregate geo stats
      const key = countryCode || 'UN';
      if (!countryMap.has(key)) {
        countryMap.set(key, {
          country,
          countryCode: key,
          count: 0,
          cities: new Set<string>(),
        });
      }
      const geoEntry = countryMap.get(key)!;
      geoEntry.count += 1;
      if (city && city !== 'Unknown' && city !== 'City Node') {
        geoEntry.cities.add(city);
      }

      // Calculate social platforms
      const platforms = Array.from(new Set(u.socialAccounts.map((s) => s.platform)));

      const isMasterAdmin = u.email.toLowerCase() === 'hadisalah07@gmail.com';
      const role = isMasterAdmin ? 'admin' : (u.role || 'user');

      return {
        id: u.id,
        name: u.name,
        email: u.email,
        role,
        isMasterAdmin,
        isOnline,
        subscriptionPlan: u.subscriptionPlan || 'free',
        subscriptionExpiresAt: u.subscriptionExpiresAt ? u.subscriptionExpiresAt.toISOString() : null,
        hasEnterpriseCloud: hasEnterpriseCloudAccess(u),
        hasActiveSubscription: hasActiveSubscription(u),
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt,
        lastLoginIp: u.lastLoginIp || primaryDevice?.ipAddress || null,
        location: {
          country,
          city,
          countryCode,
          flag,
        },
        devices: u.devices.map((d) => ({
          id: d.id,
          name: d.name,
          platform: d.platform,
          status: d.status,
          isOnline: d.status === 'online' && !!d.lastHeartbeat && d.lastHeartbeat >= fiveMinutesAgo,
          ipAddress: d.ipAddress,
          appVersion: d.appVersion || 'v26.10.14',
          lastHeartbeat: d.lastHeartbeat,
          country: d.country || country,
          city: d.city || city,
          flag: getCountryFlag(d.countryCode || countryCode),
        })),
        socialAccountsCount: u.socialAccounts.length,
        socialPlatforms: platforms,
        campaignsCount: u._count.campaigns,
      };
    });

    // 4. Build Geographic Distribution Breakdown
    const totalUsersCount = Math.max(1, users.length);
    const geoDistribution = Array.from(countryMap.values())
      .map((entry) => ({
        country: entry.country,
        countryCode: entry.countryCode,
        flag: getCountryFlag(entry.countryCode),
        count: entry.count,
        percentage: Math.round((entry.count / totalUsersCount) * 100),
        cities: Array.from(entry.cities).slice(0, 5),
      }))
      .sort((a, b) => b.count - a.count);

    // 5. Build Standalone POS & ERP Terminals
    const nowMs = Date.now();
    const TRIAL_DAYS = 30;

    const posTerminals = posTerminalsRaw.map((t) => {
      const isOnline = t.lastSeenAt >= fifteenMinutesAgo;
      const countryCode = t.countryCode || 'EG';
      const country = t.country || 'Egypt';
      const city = t.city || 'Cairo';
      const flag = getCountryFlag(countryCode);

      // Trial ground truth calculation
      const firstSeen = new Date(t.firstSeenAt);
      const expiresAt = new Date(firstSeen.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
      const diffMs = expiresAt.getTime() - nowMs;
      const isLifetime = (t.licenseType || '').toLowerCase() === 'lifetime';
      const isTrialExpired = !isLifetime && diffMs <= 0;
      const daysRemaining = isLifetime ? null : Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
      const daysElapsed = isLifetime ? 30 : Math.min(30, Math.max(0, 30 - (daysRemaining ?? 0)));
      const trialProgressPercent = isLifetime ? 100 : Math.min(100, Math.max(0, Math.round((daysElapsed / 30) * 100)));

      // Also contribute to country geo intelligence
      const key = countryCode || 'UN';
      if (!countryMap.has(key)) {
        countryMap.set(key, {
          country,
          countryCode: key,
          count: 0,
          cities: new Set<string>(),
        });
      }
      const geoEntry = countryMap.get(key)!;
      geoEntry.count += 1;
      if (city && city !== 'Unknown' && city !== 'City Node') {
        geoEntry.cities.add(city);
      }

      return {
        id: t.id,
        hardwareId: t.hardwareId,
        hostname: t.hostname || 'CASHIER-PC',
        username: t.username || 'Administrator',
        businessName: t.businessName || 'Retail Store',
        osPlatform: t.osPlatform || 'win32',
        osRelease: t.osRelease || 'Windows',
        osArch: t.osArch || 'x64',
        cpuModel: t.cpuModel || 'Generic CPU',
        cpuProcessorId: t.cpuProcessorId || null,
        cpuCores: t.cpuCores || null,
        totalMemoryMB: t.totalMemoryMB || 4096,
        freeMemoryMB: (t.rawHardware as any)?.freeMemoryMB || null,
        motherboardUuid: t.motherboardUuid || t.hardwareId,
        motherboardSerial: t.motherboardSerial || null,
        motherboardMfr: t.motherboardMfr || null,
        motherboardModel: t.motherboardModel || null,
        diskModel: t.diskModel || null,
        diskSizeGB: t.diskSizeGB || null,
        biosVersion: t.biosVersion || null,
        appVersion: t.appVersion || 'v1.1.0',
        licenseType: t.licenseType || 'trial',
        licenseKey: t.licenseKey,
        ipAddress: t.ipAddress || '127.0.0.1',
        location: {
          country,
          city,
          countryCode,
          flag,
        },
        launchCount: t.launchCount,
        firstSeenAt: t.firstSeenAt,
        lastSeenAt: t.lastSeenAt,
        trialStartedAt: t.firstSeenAt,
        expiresAt: expiresAt.toISOString(),
        daysRemaining,
        daysElapsed,
        isTrialExpired,
        trialProgressPercent,
        rawHardware: t.rawHardware || null,
        isOnline,
      };
    });

    // 6. Build Live Active Sessions
    const activeSessions = onlineDevicesRaw.map((d) => ({
      deviceId: d.id,
      deviceName: d.name,
      platform: d.platform,
      appVersion: d.appVersion || 'v26.10.14',
      status: d.status,
      lastHeartbeat: d.lastHeartbeat,
      ipAddress: d.ipAddress,
      user: {
        id: d.user.id,
        name: d.user.name,
        email: d.user.email,
      },
      location: {
        country: d.country || 'Global Node',
        city: d.city || 'Regional Node',
        countryCode: d.countryCode || 'UN',
        flag: getCountryFlag(d.countryCode),
      },
    }));

    // Active users count: users with active runner or logged in recently
    const activeUsersNow = users.filter((u) => u.isOnline).length;
    const successRate = totalJobs > 0 ? Math.round((completedJobs / totalJobs) * 100) : 100;

    res.json({
      kpis: {
        totalUsers,
        activeUsersNow,
        totalDevices,
        onlineDevicesCount,
        totalJobs,
        completedJobs,
        failedJobs,
        activeJobs,
        successRate,
        totalCampaigns,
        totalSocialAccounts,
        totalPosTerminals,
        activePosTerminals,
      },
      geoDistribution,
      activeSessions,
      users,
      posTerminals,
      serverTime: new Date().toISOString(),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * PATCH /api/admin/users/:userId/role
 * Allows updating user role between 'user' and 'admin'.
 */
router.patch('/users/:userId/role', async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const { role } = req.body ?? {};

    if (!role || (role !== 'user' && role !== 'admin')) {
      return res.status(400).json({ error: 'Role must be either "user" or "admin".' });
    }

    const targetUser = await prisma.user.findUnique({ where: { id: userId } });
    if (!targetUser) {
      return res.status(404).json({ error: 'User not found.' });
    }

    // Protect master admin from being demoted
    if (targetUser.email.toLowerCase() === 'hadisalah07@gmail.com' && role !== 'admin') {
      return res.status(400).json({ error: 'The Master Super Admin role cannot be demoted.' });
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { role },
      select: { id: true, email: true, name: true, role: true },
    });

    res.json({ success: true, user: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * PATCH /api/admin/users/:userId/subscription
 * Allows admins to grant or revoke Enterprise Cloud / Live Monitor access for any user.
 */
router.patch('/users/:userId/subscription', async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const { subscriptionPlan, durationDays } = req.body ?? {};
    const allowedPlans = ['free', 'starter', 'business_pro', 'enterprise_cloud'];
    if (!subscriptionPlan || !allowedPlans.includes(subscriptionPlan)) {
      return res.status(400).json({ error: `subscriptionPlan must be one of: ${allowedPlans.join(', ')}` });
    }

    const targetUser = await prisma.user.findUnique({ where: { id: userId } });
    if (!targetUser) {
      return res.status(404).json({ error: 'User not found.' });
    }

    let expiresAt: Date | null = null;
    if (subscriptionPlan === 'enterprise_cloud' && durationDays && Number(durationDays) > 0) {
      expiresAt = new Date(Date.now() + Number(durationDays) * 24 * 60 * 60 * 1000);
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        subscriptionPlan,
        subscriptionExpiresAt: expiresAt,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        subscriptionPlan: true,
        subscriptionExpiresAt: true,
      },
    });

    res.json({
      success: true,
      user: {
        ...updated,
        hasEnterpriseCloud: hasEnterpriseCloudAccess(updated),
        hasActiveSubscription: hasActiveSubscription(updated),
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * DELETE /api/admin/pos-terminals/:id
 * Allows deleting a POS terminal (e.g. test devices or discontinued hardware)
 */
router.delete('/pos-terminals/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    await prisma.posTerminal.deleteMany({
      where: {
        OR: [
          { id },
          { hardwareId: id },
        ],
      },
    });
    res.json({ success: true, message: 'Terminal deleted successfully.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
