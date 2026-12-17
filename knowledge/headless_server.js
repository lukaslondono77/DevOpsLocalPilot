/**
 * DevOpsLocalPilot — Production Headless & Web Service Entrypoint
 * 
 * Provides HTTP API & Health Probes for Docker / Self-Hosted Deployments.
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import { getAppDataDir, ensureAppStorageInitialized } from './app_storage_paths.js';
import { evaluateCapabilityPermission, CAPABILITY_PROFILES } from './capability_profiles.js';

const PORT = parseInt(process.env.PORT || '8080', 10);
const storageDirs = ensureAppStorageInitialized();

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  // Health check endpoint
  if (url.pathname === '/health' || url.pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'HEALTHY',
      version: '2.0.0',
      appDataDir: getAppDataDir(),
      uptime: process.uptime(),
      timestamp: new Date().toISOString()
    }));
    return;
  }

  // Status & Storage info
  if (url.pathname === '/api/status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      version: '2.0.0',
      profile: process.env.CAPABILITY_PROFILE || CAPABILITY_PROFILES.DEVOPS_DIAGNOSTIC,
      storageInitialized: true,
      storagePaths: storageDirs
    }));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not Found' }));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[DevOpsLocalPilot v2.0] Headless runtime listening on port ${PORT}`);
  console.log(`[DevOpsLocalPilot v2.0] AppData Directory: ${getAppDataDir()}`);
});

// Graceful shutdown handling
process.on('SIGTERM', () => {
  console.log('[DevOpsLocalPilot v2.0] SIGTERM received. Shutting down gracefully...');
  server.close(() => {
    process.exit(0);
  });
});
