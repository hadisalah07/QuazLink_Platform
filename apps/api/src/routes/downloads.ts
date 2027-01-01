import { Router } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import prisma from '../prisma';
import { requireAuth } from '../middleware/auth';

const router = Router();
const SECRET_SALT = 'QUAZLINK_ENTERPRISE_ERP_CORE_SALT_2026';

// Resolve downloads directory in web public folder or pos-client release
const WEB_DOWNLOADS_DIR = path.resolve(__dirname, '../../../web/public/downloads');
const POS_RELEASE_DIR = path.resolve(__dirname, '../../../pos-client/dist/release');

function getFileInfo(filePath: string) {
  if (fs.existsSync(filePath)) {
    const stats = fs.statSync(filePath);
    return {
      exists: true,
      sizeBytes: stats.size,
      sizeMB: Math.round((stats.size / (1024 * 1024)) * 10) / 10,
      modifiedAt: stats.mtime.toISOString(),
    };
  }
  return {
    exists: false,
    sizeBytes: 0,
    sizeMB: 0,
    modifiedAt: null,
  };
}

// GET /api/downloads/info - Metadata about all client downloads
router.get('/info', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const posInstallerPath = path.join(WEB_DOWNLOADS_DIR, 'QuazLink-POS-Setup.exe');
  const posPortablePath = path.join(WEB_DOWNLOADS_DIR, 'QuazLink-POS-Portable.zip');
  const posLegacySetupPath = path.join(WEB_DOWNLOADS_DIR, 'QuazLink-POS-Legacy-Win7-Setup.exe');
  const posLegacyPortablePath = path.join(WEB_DOWNLOADS_DIR, 'QuazLink-POS-Legacy-Win7-Portable.zip');
  const runnerDataVersioned = '/data/downloads/QuazLink-Runner-Setup-v26.10.37.exe';
  const runnerDataCanonical = '/data/downloads/QuazLink-Runner-Setup.exe';
  const runnerPath = fs.existsSync(runnerDataVersioned)
    ? runnerDataVersioned
    : fs.existsSync(runnerDataCanonical)
    ? runnerDataCanonical
    : path.join(WEB_DOWNLOADS_DIR, 'QuazLink-Runner-Setup.exe');

  const posInstallerInfo = getFileInfo(posInstallerPath);
  const posPortableInfo = getFileInfo(posPortablePath);
  const posLegacySetupInfo = getFileInfo(posLegacySetupPath);
  const posLegacyPortableInfo = getFileInfo(posLegacyPortablePath);
  const runnerInfo = getFileInfo(runnerPath);

  res.json({
    posClient: {
      name: 'QuazLink POS & Retail Engine (Modern Edition)',
      version: '1.4.30',
      description: 'نظام الكاشير ونقاط البيع وإدارة المخازن والفواتير (يعمل بدون إنترنت Offline-First مع الهيدر الديناميكي وشعار QuazLink الرسمي والتحديث التلقائي الصامت)',
      recommended: true,
      installer: {
        filename: 'QuazLink-POS-Setup-v1.4.30.exe',
        downloadUrl: '/downloads/QuazLink-POS-Setup-v1.4.30.exe',
        apiDownloadUrl: '/api/downloads/file/QuazLink-POS-Setup-v1.4.30.exe',
        ...posInstallerInfo,
      },
      portable: {
        filename: 'QuazLink-POS-Portable-v1.4.30.zip',
        downloadUrl: '/downloads/QuazLink-POS-Portable-v1.4.30.zip',
        apiDownloadUrl: '/api/downloads/file/QuazLink-POS-Portable-v1.4.30.zip',
        ...posPortableInfo,
      },
      requirements: {
        os: 'Windows 10 / Windows 11 (64-bit)',
        ram: '4 GB RAM minimum (8 GB recommended)',
        disk: '600 MB free space',
        peripherals: 'Thermal Receipt Printers (ESC/POS 80mm/58mm), USB Barcode Scanners, Cash Drawers',
      },
    },
    posLegacyClient: {
      name: 'QuazLink POS & Retail Engine (Legacy Win7 Edition)',
      version: '1.4.30',
      description: 'نسخة مخصصة لأجهزة الكاشير ونقاط البيع القديمة والشاشات اللمسية التي تعمل بأنظمة Windows 7 / POSReady 7',
      recommended: false,
      isLegacy: true,
      installer: {
        filename: 'QuazLink-POS-Legacy-Win7-Setup-v1.4.30.exe',
        downloadUrl: '/downloads/QuazLink-POS-Legacy-Win7-Setup-v1.4.30.exe',
        apiDownloadUrl: '/api/downloads/file/QuazLink-POS-Legacy-Win7-Setup-v1.4.30.exe',
        ...posLegacySetupInfo,
      },
      portable: {
        filename: 'QuazLink-POS-Legacy-Win7-Portable-v1.4.30.zip',
        downloadUrl: '/downloads/QuazLink-POS-Legacy-Win7-Portable-v1.4.30.zip',
        apiDownloadUrl: '/api/downloads/file/QuazLink-POS-Legacy-Win7-Portable-v1.4.30.zip',
        ...posLegacyPortableInfo,
      },
      requirements: {
        os: 'Windows 7 SP1 / Windows 8 / 8.1 / POSReady 7 (32 & 64 bit)',
        ram: '2 GB RAM minimum',
        disk: '400 MB free space',
        peripherals: 'All Thermal Receipt Printers (ESC/POS), Serial/USB Barcode Scanners, Cash Drawers',
      },
    },
    runner: {
      name: 'QuazLink Automation Runner',
      version: '26.10.37',
      description: 'محرك الأتمتة المكتبي مع تبديل محادثات واتساب بدون Reload وإصلاح الإرسال الصامت ودرع الحماية ضد الحظر',
      recommended: false,
      installer: {
        filename: 'QuazLink-Runner-Setup-v26.10.37.exe',
        downloadUrl: '/downloads/QuazLink-Runner-Setup-v26.10.37.exe',
        apiDownloadUrl: '/api/downloads/file/QuazLink-Runner-Setup-v26.10.37.exe',
        ...runnerInfo,
      },
    },
  });
});

// GET /api/downloads/file/:filename - Direct file stream download
router.get('/file/:filename', (req, res) => {
  const allowedFiles = [
    'QuazLink-POS-Setup.exe',
    'QuazLink-POS-Setup-v1.4.30.exe',
    'QuazLink-POS-Patch-v1.4.30.zip',
    'QuazLink-POS-Patch.zip',
    'QuazLink-POS-Portable.zip',
    'QuazLink-POS-Portable-v1.4.30.zip',
    'QuazLink-POS-Legacy-Win7-Setup.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.4.30.exe',
    'QuazLink-POS-Legacy-Win7-Portable.zip',
    'QuazLink-POS-Legacy-Win7-Portable-v1.4.30.zip',
    'QuazLink-POS-Setup-v1.4.29.exe',
    'QuazLink-POS-Patch-v1.4.29.zip',
    'QuazLink-POS-Portable-v1.4.29.zip',
    'QuazLink-POS-Legacy-Win7-Setup-v1.4.29.exe',
    'QuazLink-POS-Legacy-Win7-Portable-v1.4.29.zip',
    'QuazLink-POS-Setup-v1.4.28.exe',
    'QuazLink-POS-Patch-v1.4.28.zip',
    'QuazLink-POS-Portable-v1.4.28.zip',
    'QuazLink-POS-Legacy-Win7-Setup-v1.4.28.exe',
    'QuazLink-POS-Legacy-Win7-Portable-v1.4.28.zip',
    'QuazLink-POS-Setup-v1.4.27.exe',
    'QuazLink-POS-Patch-v1.4.27.zip',
    'QuazLink-POS-Portable-v1.4.27.zip',
    'QuazLink-POS-Legacy-Win7-Setup-v1.4.27.exe',
    'QuazLink-POS-Legacy-Win7-Portable-v1.4.27.zip',
    'QuazLink-POS-Setup-v1.4.26.exe',
    'QuazLink-POS-Patch-v1.4.26.zip',
    'QuazLink-POS-Portable-v1.4.26.zip',
    'QuazLink-POS-Legacy-Win7-Setup-v1.4.26.exe',
    'QuazLink-POS-Legacy-Win7-Portable-v1.4.26.zip',
    'QuazLink-POS-Setup-v1.4.25.exe',
    'QuazLink-POS-Patch-v1.4.25.zip',
    'QuazLink-POS-Portable-v1.4.25.zip',
    'QuazLink-POS-Legacy-Win7-Setup-v1.4.25.exe',
    'QuazLink-POS-Legacy-Win7-Portable-v1.4.25.zip',
    'QuazLink-POS-Setup-v1.4.24.exe',
    'QuazLink-POS-Patch-v1.4.24.zip',
    'QuazLink-POS-Portable-v1.4.24.zip',
    'QuazLink-POS-Legacy-Win7-Setup-v1.4.24.exe',
    'QuazLink-POS-Legacy-Win7-Portable-v1.4.24.zip',
    'QuazLink-POS-Setup-v1.4.8.exe',
    'QuazLink-POS-Patch-v1.4.8.zip',
    'QuazLink-POS-Portable-v1.4.8.zip',
    'QuazLink-POS-Legacy-Win7-Setup-v1.4.8.exe',
    'QuazLink-POS-Legacy-Win7-Portable-v1.4.8.zip',
    'QuazLink-POS-Setup-v1.4.7.exe',
    'QuazLink-POS-Patch-v1.4.7.zip',
    'QuazLink-POS-Portable-v1.4.7.zip',
    'QuazLink-POS-Legacy-Win7-Setup-v1.4.7.exe',
    'QuazLink-POS-Legacy-Win7-Portable-v1.4.7.zip',
    'QuazLink-POS-Setup-v1.4.6.exe',
    'QuazLink-POS-Patch-v1.4.6.zip',
    'QuazLink-POS-Portable-v1.4.6.zip',
    'QuazLink-POS-Legacy-Win7-Setup-v1.4.6.exe',
    'QuazLink-POS-Legacy-Win7-Portable-v1.4.6.zip',
    'QuazLink-POS-Setup-v1.4.5.exe',
    'QuazLink-POS-Patch-v1.4.5.zip',
    'QuazLink-POS-Portable-v1.4.5.zip',
    'QuazLink-POS-Legacy-Win7-Setup-v1.4.5.exe',
    'QuazLink-POS-Legacy-Win7-Portable-v1.4.5.zip',
    'QuazLink-POS-Setup-v1.4.4.exe',
    'QuazLink-POS-Patch-v1.4.4.zip',
    'QuazLink-POS-Portable-v1.4.4.zip',
    'QuazLink-POS-Legacy-Win7-Setup-v1.4.4.exe',
    'QuazLink-POS-Legacy-Win7-Portable-v1.4.4.zip',
    'QuazLink-POS-Setup-v1.4.3.exe',
    'QuazLink-POS-Patch-v1.4.3.zip',
    'QuazLink-POS-Portable-v1.4.3.zip',
    'QuazLink-POS-Legacy-Win7-Setup-v1.4.3.exe',
    'QuazLink-POS-Legacy-Win7-Portable-v1.4.3.zip',
    'QuazLink-POS-Setup-v1.4.2.exe',
    'QuazLink-POS-Patch-v1.4.2.zip',
    'QuazLink-POS-Portable-v1.4.2.zip',
    'QuazLink-POS-Legacy-Win7-Setup-v1.4.2.exe',
    'QuazLink-POS-Legacy-Win7-Portable-v1.4.2.zip',
    'QuazLink-POS-Setup-v1.4.1.exe',
    'QuazLink-POS-Patch-v1.4.1.zip',
    'QuazLink-POS-Portable-v1.4.1.zip',
    'QuazLink-POS-Legacy-Win7-Setup-v1.4.1.exe',
    'QuazLink-POS-Legacy-Win7-Portable-v1.4.1.zip',
    'QuazLink-POS-Setup-v1.4.0.exe',
    'QuazLink-POS-Patch-v1.4.0.zip',
    'QuazLink-POS-Portable-v1.4.0.zip',
    'QuazLink-POS-Legacy-Win7-Setup-v1.4.0.exe',
    'QuazLink-POS-Legacy-Win7-Portable-v1.4.0.zip',
    'QuazLink-POS-Setup-v1.3.7.exe',
    'QuazLink-POS-Setup-v1.3.6.exe',
    'QuazLink-POS-Setup-v1.3.5.exe',
    'QuazLink-POS-Setup-v1.3.4.exe',
    'QuazLink-POS-Setup-v1.3.3.exe',
    'QuazLink-POS-Setup-v1.3.2.exe',
    'QuazLink-POS-Setup-v1.3.1.exe',
    'QuazLink-POS-Setup-v1.3.0.exe',
    'QuazLink-POS-Setup-v1.2.9.exe',
    'QuazLink-POS-Setup-v1.2.8.exe',
    'QuazLink-POS-Setup-v1.2.7.exe',
    'QuazLink-POS-Setup-v1.2.6.exe',
    'QuazLink-POS-Setup-v1.2.5.exe',
    'QuazLink-POS-Setup-v1.2.4.exe',
    'QuazLink-POS-Setup-v1.2.1.exe',
    'QuazLink-POS-Setup-v1.2.0.exe',
    'QuazLink-POS-Setup-v1.1.0.exe',
    'QuazLink-POS-Portable.exe',
    'QuazLink-POS-Portable.zip',
    'QuazLink-POS-Portable-v1.3.7.zip',
    'QuazLink-POS-Portable-v1.3.6.zip',
    'QuazLink-POS-Portable-v1.3.5.zip',
    'QuazLink-POS-Portable-v1.3.4.zip',
    'QuazLink-POS-Portable-v1.3.3.zip',
    'QuazLink-POS-Portable-v1.3.2.zip',
    'QuazLink-POS-Portable-v1.3.1.zip',
    'QuazLink-POS-Portable-v1.3.0.zip',
    'QuazLink-POS-Portable-v1.2.9.zip',
    'QuazLink-POS-Portable-v1.2.8.zip',
    'QuazLink-POS-Portable-v1.2.7.zip',
    'QuazLink-POS-Portable-v1.2.6.zip',
    'QuazLink-POS-Portable-v1.2.5.zip',
    'QuazLink-POS-Portable-v1.2.4.zip',
    'QuazLink-POS-Portable-v1.2.1.zip',
    'QuazLink-POS-Portable-v1.2.0.zip',
    'QuazLink-POS-Portable-v1.1.0.zip',
    'QuazLink-POS-Legacy-Win7-Setup.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.3.7.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.3.6.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.3.5.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.3.4.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.3.3.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.3.2.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.3.1.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.3.0.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.2.9.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.2.8.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.2.7.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.2.6.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.2.5.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.2.4.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.2.1.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.2.0.exe',
    'QuazLink-POS-Legacy-Win7-Setup-v1.1.0.exe',
    'QuazLink-POS-Legacy-Win7-Portable.exe',
    'QuazLink-POS-Legacy-Win7-Portable.zip',
    'QuazLink-POS-Legacy-Win7-Portable-v1.3.7.zip',
    'QuazLink-POS-Legacy-Win7-Portable-v1.3.6.zip',
    'QuazLink-POS-Legacy-Win7-Portable-v1.3.5.zip',
    'QuazLink-POS-Legacy-Win7-Portable-v1.3.4.zip',
    'QuazLink-POS-Legacy-Win7-Portable-v1.2.8.zip',
    'QuazLink-POS-Legacy-Win7-Portable-v1.2.7.zip',
    'QuazLink-POS-Legacy-Win7-Portable-v1.2.6.zip',
    'QuazLink-POS-Legacy-Win7-Portable-v1.2.5.zip',
    'QuazLink-POS-Legacy-Win7-Portable-v1.2.4.zip',
    'QuazLink-POS-Legacy-Win7-Portable-v1.2.1.zip',
    'QuazLink-POS-Legacy-Win7-Portable-v1.2.0.zip',
    'QuazLink-POS-Legacy-Win7-Portable-v1.1.0.zip',
    'QuazLink-Runner-Setup.exe',
    'QuazLink-Runner-Setup-v26.10.37.exe',
    'QuazLink-Runner-Setup-v26.10.36.exe',
    'QuazLink-Runner-Setup-v26.10.35.exe',
    'QuazLink-Runner-Setup-v26.10.34.exe',
    'QuazLink-Runner-Setup-v26.10.33.exe',
    'QuazLink-Runner-Setup-v26.10.32.exe',
    'QuazLink-Runner-Setup-v26.10.31.exe',
    'QuazLink-Runner-Setup-v26.10.30.exe',
    'QuazLink-Runner-Setup-v26.10.29.exe',
    'QuazLink-Runner-Setup-v26.10.28.exe',
    'QuazLink-Runner-Setup-v26.10.27.exe',
    'QuazLink-Runner-Setup-v26.10.26.exe',
    'QuazLink-Runner-Setup-v26.10.25.exe',
    'QuazLink-Runner-Setup-v26.10.24.exe',
    'QuazLink-Runner-Setup-v26.10.23.exe',
    'QuazLink-Runner-Setup-v26.10.22.exe',
    'QuazLink-Runner-Setup-v26.10.21.exe',
    'QuazLink-Runner-Setup-v26.10.20.exe',
    'QuazLink-Runner-Setup-v26.10.19.exe',
    'QuazLink-Runner-Setup-v26.10.18.exe',
    'QuazLink-Runner-Setup-v26.10.17.exe',
    'QuazLink-Runner-Setup-v26.10.16.exe',
    'QuazLink-Runner-Setup-v26.10.14.exe',
    'QuazLink-Runner-Setup-v26.10.13.exe',
  ];

  const { filename } = req.params;
  if (!allowedFiles.includes(filename)) {
    return res.status(404).json({ error: 'الملف المطلوب غير موجود أو غير مصرح به.' });
  }

    let filePath = path.join('/data/downloads', filename);
  if (!fs.existsSync(filePath)) {
    filePath = path.join(WEB_DOWNLOADS_DIR, filename);
  }
  if (!fs.existsSync(filePath)) {
    const cdnMap: Record<string, string> = {
      'QuazHomeTV.apk': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/tv-v1.0.3/QuazHomeTV.apk',
      'QuazHomeTV-v1.0.3.apk': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/tv-v1.0.3/QuazHomeTV.apk',
      'QuazHomeTV-v1.0.2.apk': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/tv-v1.0.2/QuazHomeTV.apk',
      'QuazHomeTV-v1.0.1.apk': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/tv-v1.0.1/QuazHomeTV.apk',
      'QuazLink-POS-Setup.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.4/QuazLink-POS-Setup-v1.3.4.exe',
      'QuazLink-POS-Setup-v1.3.4.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.4/QuazLink-POS-Setup-v1.3.4.exe',
      'QuazLink-POS-Setup-v1.3.3.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.3/QuazLink-POS-Setup-v1.3.3.exe',
      'QuazLink-POS-Setup-v1.3.2.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.2/QuazLink-POS-Setup-v1.3.2.exe',
      'QuazLink-POS-Setup-v1.3.1.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.1/QuazLink-POS-Setup-v1.3.1.exe',
      'QuazLink-POS-Setup-v1.3.0.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.0/QuazLink-POS-Setup-v1.3.0.exe',
      'QuazLink-POS-Setup-v1.2.9.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.9/QuazLink-POS-Setup-v1.2.9.exe',
      'QuazLink-POS-Setup-v1.2.8.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.8/QuazLink-POS-Setup-v1.2.8.exe',
      'QuazLink-POS-Setup-v1.2.7.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.7/QuazLink-POS-Setup-v1.2.7.exe',
      'QuazLink-POS-Setup-v1.2.5.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.5/QuazLink-POS-Setup-v1.2.5.exe',
      'QuazLink-POS-Setup-v1.2.4.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.4/QuazLink-POS-Setup-v1.2.4.exe',
      'QuazLink-POS-Setup-v1.2.1.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.1/QuazLink-POS-Setup-v1.2.1.exe',
      'QuazLink-POS-Setup-v1.2.0.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.0/QuazLink-POS-Setup-v1.2.0.exe',
      'QuazLink-POS-Setup-v1.1.0.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.1.0/QuazLink-POS-Setup-v1.1.0.exe',
      'QuazLink-POS-Portable.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.4/QuazLink-POS-Portable-v1.3.4.zip',
      'QuazLink-POS-Portable-v1.3.4.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.4/QuazLink-POS-Portable-v1.3.4.zip',
      'QuazLink-POS-Portable-v1.3.3.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.3/QuazLink-POS-Portable-v1.3.3.zip',
      'QuazLink-POS-Portable-v1.3.2.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.2/QuazLink-POS-Portable-v1.3.2.zip',
      'QuazLink-POS-Portable-v1.3.1.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.1/QuazLink-POS-Portable-v1.3.1.zip',
      'QuazLink-POS-Portable-v1.3.0.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.0/QuazLink-POS-Portable-v1.3.0.zip',
      'QuazLink-POS-Portable-v1.2.9.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.9/QuazLink-POS-Portable-v1.2.9.zip',
      'QuazLink-POS-Portable-v1.2.8.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.8/QuazLink-POS-Portable-v1.2.8.zip',
      'QuazLink-POS-Portable-v1.2.7.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.7/QuazLink-POS-Portable-v1.2.7.zip',
      'QuazLink-POS-Portable-v1.2.5.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.5/QuazLink-POS-Portable-v1.2.5.zip',
      'QuazLink-POS-Portable-v1.2.4.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.4/QuazLink-POS-Portable-v1.2.4.zip',
      'QuazLink-POS-Portable-v1.2.1.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.1/QuazLink-POS-Portable-v1.2.1.zip',
      'QuazLink-POS-Portable-v1.2.0.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.0/QuazLink-POS-Portable-v1.2.0.zip',
      'QuazLink-POS-Portable-v1.1.0.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.1.0/QuazLink-POS-Portable-v1.1.0.zip',
      'QuazLink-POS-Legacy-Win7-Setup.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.4/QuazLink-POS-Legacy-Win7-Setup-v1.3.4.exe',
      'QuazLink-POS-Legacy-Win7-Setup-v1.3.4.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.4/QuazLink-POS-Legacy-Win7-Setup-v1.3.4.exe',
      'QuazLink-POS-Legacy-Win7-Setup-v1.3.3.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.3/QuazLink-POS-Legacy-Win7-Setup-v1.3.3.exe',
      'QuazLink-POS-Legacy-Win7-Setup-v1.3.2.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.2/QuazLink-POS-Legacy-Win7-Setup-v1.3.2.exe',
      'QuazLink-POS-Legacy-Win7-Setup-v1.3.1.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.1/QuazLink-POS-Legacy-Win7-Setup-v1.3.1.exe',
      'QuazLink-POS-Legacy-Win7-Setup-v1.3.0.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.0/QuazLink-POS-Legacy-Win7-Setup-v1.3.0.exe',
      'QuazLink-POS-Legacy-Win7-Setup-v1.2.9.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.9/QuazLink-POS-Legacy-Win7-Setup-v1.2.9.exe',
      'QuazLink-POS-Legacy-Win7-Setup-v1.2.8.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.8/QuazLink-POS-Legacy-Win7-Setup-v1.2.8.exe',
      'QuazLink-POS-Legacy-Win7-Setup-v1.2.7.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.7/QuazLink-POS-Legacy-Win7-Setup-v1.2.7.exe',
      'QuazLink-POS-Legacy-Win7-Setup-v1.2.5.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.5/QuazLink-POS-Legacy-Win7-Setup-v1.2.5.exe',
      'QuazLink-POS-Legacy-Win7-Setup-v1.2.4.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.4/QuazLink-POS-Legacy-Win7-Setup-v1.2.4.exe',
      'QuazLink-POS-Legacy-Win7-Setup-v1.2.1.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.1/QuazLink-POS-Legacy-Win7-Setup-v1.2.1.exe',
      'QuazLink-POS-Legacy-Win7-Setup-v1.2.0.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.0/QuazLink-POS-Legacy-Win7-Setup-v1.2.0.exe',
      'QuazLink-POS-Legacy-Win7-Setup-v1.1.0.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.1.0/QuazLink-POS-Legacy-Win7-Setup-v1.1.0.exe',
      'QuazLink-POS-Legacy-Win7-Portable.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.4/QuazLink-POS-Legacy-Win7-Portable-v1.3.4.zip',
      'QuazLink-POS-Legacy-Win7-Portable.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.4/QuazLink-POS-Legacy-Win7-Portable-v1.3.4.zip',
      'QuazLink-POS-Legacy-Win7-Portable-v1.3.4.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.4/QuazLink-POS-Legacy-Win7-Portable-v1.3.4.zip',
      'QuazLink-POS-Legacy-Win7-Portable-v1.3.3.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.3/QuazLink-POS-Legacy-Win7-Portable-v1.3.3.zip',
      'QuazLink-POS-Legacy-Win7-Portable-v1.3.2.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.2/QuazLink-POS-Legacy-Win7-Portable-v1.3.2.zip',
      'QuazLink-POS-Legacy-Win7-Portable-v1.3.1.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.1/QuazLink-POS-Legacy-Win7-Portable-v1.3.1.zip',
      'QuazLink-POS-Legacy-Win7-Portable-v1.3.0.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.0/QuazLink-POS-Legacy-Win7-Portable-v1.3.0.zip',
      'QuazLink-POS-Legacy-Win7-Portable-v1.2.9.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.9/QuazLink-POS-Legacy-Win7-Portable-v1.2.9.zip',
      'QuazLink-POS-Legacy-Win7-Portable-v1.2.8.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.8/QuazLink-POS-Legacy-Win7-Portable-v1.2.8.zip',
      'QuazLink-POS-Legacy-Win7-Portable-v1.2.7.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.7/QuazLink-POS-Legacy-Win7-Portable-v1.2.7.zip',
      'QuazLink-POS-Legacy-Win7-Portable-v1.2.5.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.5/QuazLink-POS-Legacy-Win7-Portable-v1.2.5.zip',
      'QuazLink-POS-Legacy-Win7-Portable-v1.2.4.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.4/QuazLink-POS-Legacy-Win7-Portable-v1.2.4.zip',
      'QuazLink-POS-Legacy-Win7-Portable-v1.2.1.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.1/QuazLink-POS-Legacy-Win7-Portable-v1.2.1.zip',
      'QuazLink-POS-Legacy-Win7-Portable-v1.2.0.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.0/QuazLink-POS-Legacy-Win7-Portable-v1.2.0.zip',
      'QuazLink-POS-Legacy-Win7-Portable-v1.1.0.zip': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.1.0/QuazLink-POS-Legacy-Win7-Portable.zip',
      'QuazLink-Runner-Setup.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.37/QuazLink-Runner-Setup.exe',
      'QuazLink-Runner-Setup-v26.10.37.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.37/QuazLink-Runner-Setup-v26.10.37.exe',
      'QuazLink-Runner-Setup-v26.10.36.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.36/QuazLink-Runner-Setup-v26.10.36.exe',
      'QuazLink-Runner-Setup-v26.10.35.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.35/QuazLink-Runner-Setup-v26.10.35.exe',
      'QuazLink-Runner-Setup-v26.10.34.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.34/QuazLink-Runner-Setup-v26.10.34.exe',
      'QuazLink-Runner-Setup-v26.10.33.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.33/QuazLink-Runner-Setup-v26.10.33.exe',
      'QuazLink-Runner-Setup-v26.10.32.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.32/QuazLink-Runner-Setup-v26.10.32.exe',
      'QuazLink-Runner-Setup-v26.10.31.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.31/QuazLink-Runner-Setup-v26.10.31.exe',
      'QuazLink-Runner-Setup-v26.10.30.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.30/QuazLink-Runner-Setup-v26.10.30.exe',
      'QuazLink-Runner-Setup-v26.10.29.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.29/QuazLink-Runner-Setup-v26.10.29.exe',
      'QuazLink-Runner-Setup-v26.10.28.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.28/QuazLink-Runner-Setup-v26.10.28.exe',
      'QuazLink-Runner-Setup-v26.10.27.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.27/QuazLink-Runner-Setup-v26.10.27.exe',
      'QuazLink-Runner-Setup-v26.10.26.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.26/QuazLink-Runner-Setup-v26.10.26.exe',
      'QuazLink-Runner-Setup-v26.10.25.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.25/QuazLink-Runner-Setup-v26.10.25.exe',
      'QuazLink-Runner-Setup-v26.10.24.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.24/QuazLink-Runner-Setup-v26.10.24.exe',
      'QuazLink-Runner-Setup-v26.10.23.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.23/QuazLink-Runner-Setup-v26.10.23.exe',
      'QuazLink-Runner-Setup-v26.10.22.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.22/QuazLink-Runner-Setup-v26.10.22.exe',
      'QuazLink-Runner-Setup-v26.10.21.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.21/QuazLink-Runner-Setup-v26.10.21.exe',
      'QuazLink-Runner-Setup-v26.10.20.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.20/QuazLink-Runner-Setup-v26.10.20.exe',
      'QuazLink-Runner-Setup-v26.10.19.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.19/QuazLink-Runner-Setup-v26.10.19.exe',
      'QuazLink-Runner-Setup-v26.10.18.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.18/QuazLink-Runner-Setup-v26.10.18.exe',
      'QuazLink-Runner-Setup-v26.10.17.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.17/QuazLink-Runner-Setup-v26.10.17.exe',
      'QuazLink-Runner-Setup-v26.10.16.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.16/QuazLink-Runner-Setup-v26.10.16.exe',
      'QuazLink-Runner-Setup-v26.10.14.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.17/QuazLink-Runner-Setup.exe',
      'QuazLink-Runner-Setup-v26.10.13.exe': 'https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.13/QuazLink-Runner-Setup-v26.10.13.exe',
    };

    if (cdnMap[filename]) {
      return res.redirect(302, cdnMap[filename]);
    }

    return res.status(404).json({ error: 'لم يتم العثور على ملف التثبيت على السيرفر.' });
  }

  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.sendFile(filePath);
});

// POST /api/downloads/pos/license - Generate or retrieve license key for hardware ID (ADMIN ONLY)
router.post('/pos/license', requireAuth, async (req, res) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized: Admin authentication required.' });
    }

    const adminUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, role: true },
    });
    const isAdmin =
      !!adminUser &&
      (adminUser.role === 'admin' || adminUser.email.toLowerCase() === 'hadisalah07@gmail.com');

    if (!isAdmin) {
      return res.status(403).json({
        error: 'Forbidden: Only QuazLink administrators can generate official license keys.',
      });
    }

    const { hardwareId, businessName, tier = 'lifetime', expDays = 365 } = req.body;

    if (!hardwareId || typeof hardwareId !== 'string' || !hardwareId.trim()) {
      return res.status(400).json({ error: 'يرجى إدخال بصمة الجهاز (Hardware ID) بشكل صحيح.' });
    }

    const cleanHwId = hardwareId.trim().toUpperCase();

    // Verify that the Hardware ID / Motherboard UUID actually exists in registered POS terminals
    const terminal = await prisma.posTerminal.findFirst({
      where: {
        OR: [
          { hardwareId: { equals: cleanHwId, mode: 'insensitive' } },
          { motherboardUuid: { equals: cleanHwId, mode: 'insensitive' } },
        ],
      },
      select: { id: true, hardwareId: true, motherboardUuid: true },
    });

    if (!terminal) {
      return res.status(404).json({
        error: `بصمة الجهاز (${cleanHwId}) غير مسجلة في قاعدة البيانات! تأكد من تشغيل برنامج QuazLink POS على جهاز العميل أولاً أو راجع صحة الكود.`,
      });
    }

    const branchCode = (req.body.branchCode || 'main').toString().trim().toLowerCase();
    const branchName = req.body.branchName || (branchCode === 'main' ? (businessName ? `الفرع الرئيسي - ${businessName}` : 'الفرع الرئيسي') : `فرع ${branchCode.toUpperCase()}`);

    // Generate cryptographic license key bound to user account / tenant
    const payload = {
      tenantId: userId || 'default_tenant',
      userId: userId || null,
      tier: tier === 'lifetime' ? 'lifetime' : tier === 'enterprise' ? 'enterprise' : 'saas_subscription',
      hw: cleanHwId,
      branchCode,
      exp: tier === 'lifetime' ? null : new Date(Date.now() + expDays * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      modules: ['core_pos', 'shifts_zreport', 'serial_warranty', 'ai_marketing', 'whatsapp_receipts', 'crm_ledgers', 'cloud_sync', 'multi_branch_monitor'],
    };

    const prefix = tier === 'lifetime' ? 'LIFE' : tier === 'enterprise' ? 'ENT' : 'SAAS';
    // Ensure base64url payload never contains '-' so split('-') parsers stay safe
    const jsonBase = JSON.stringify(payload);
    let b64 = Buffer.from(jsonBase, 'utf8').toString('base64url');
    if (b64.includes('-')) {
      for (let pad = 1; pad <= 12; pad++) {
        const candidate = Buffer.from(jsonBase + ' '.repeat(pad), 'utf8').toString('base64url');
        if (!candidate.includes('-')) {
          b64 = candidate;
          break;
        }
      }
      if (b64.includes('-')) {
        for (let n = 1; n <= 200; n++) {
          const candidate = Buffer.from(JSON.stringify({ ...payload, _n: n }), 'utf8').toString('base64url');
          if (!candidate.includes('-')) {
            b64 = candidate;
            break;
          }
        }
      }
    }

    // Prefer asymmetric Ed25519 signing (QLPOS2-*) when server private key is configured.
    // The client app only contains the Public Key and can never forge new license keys.
    const ed25519PrivB64 = process.env.POS_LICENSE_PRIVATE_KEY_B64?.trim();
    let licenseKey: string;
    if (ed25519PrivB64) {
      const privPem = Buffer.from(ed25519PrivB64, 'base64').toString('utf8');
      const sigHex = crypto.sign(null, Buffer.from(b64, 'utf8'), privPem).toString('hex').toUpperCase();
      licenseKey = `QLPOS2-${prefix}-${b64}-${sigHex}`;
    } else {
      const sig = crypto.createHmac('sha256', SECRET_SALT).update(b64).digest('hex').slice(0, 8).toUpperCase();
      licenseKey = `QLPOS-${prefix}-${b64}-${sig}`;
    }

    // If user is authenticated, register this device and branch in user's account
    if (userId) {
      try {
        await prisma.posBranch.upsert({
          where: {
            tenantId_branchCode: {
              tenantId: userId,
              branchCode,
            },
          },
          create: {
            tenantId: userId,
            branchCode,
            name: branchName,
            city: req.body.city || 'القاهرة',
            isActive: true,
          },
          update: {
            isActive: true,
          },
        });
      } catch (branchErr) {
        console.warn('Auto branch creation warning:', branchErr);
      }

      try {
        const existing = await prisma.device.findFirst({
          where: { userId, pairingToken: cleanHwId },
        });

        if (!existing) {
          await prisma.device.create({
            data: {
              userId,
              name: businessName ? `${businessName} (POS Terminal)` : `POS Machine (${cleanHwId.slice(-9)})`,
              platform: 'win32-pos',
              pairingToken: cleanHwId,
              status: 'offline',
            },
          });
        }
      } catch (dbErr) {
        console.warn('POS device registration warning:', dbErr);
      }
    }

    res.json({
      success: true,
      hardwareId: cleanHwId,
      licenseKey,
      tier,
      expiresAt: payload.exp,
      businessName: businessName || 'QuazLink Merchant',
      instructions: 'انسخ كود التفعيل وأدخله في شاشة تفعيل الترخيص داخل برنامج الكاشير على جهازك.',
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
