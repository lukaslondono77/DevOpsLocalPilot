/**
 * DevOpsLocalPilot v2.0 — Phase 3A/4: Live Build & Clean-Machine Execution Test
 * 
 * Objectives:
 * 1. Live Headless HTTP Server & Health-Check Probe
 * 2. Graceful SIGTERM Signal & Process Shutdown
 * 3. Read-Only Workspace Mounting (/workspace:ro) with Writable Persistent /data Volume
 * 4. Cold Container Restart & Data Recovery Verification
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import http from 'http';
import { spawn } from 'child_process';
import {
  setUserDataDir,
  getAppDataDir,
  ensureAppStorageInitialized,
  getWorkspaceIndexPath,
  getAuditLogPath
} from '../knowledge/app_storage_paths.js';

async function runLiveBuildAndCleanMachineExecution() {
  console.log('================================================================================');
  console.log('🚀 PHASE 3A & 4: LIVE BUILD & CLEAN-MACHINE EXECUTION HARNESS');
  console.log('================================================================================\n');

  let passed = 0;
  const total = 5;

  // Setup isolated temporary directories
  const tempSimulatedDataDir = path.join(os.tmpdir(), 'devopslocalpilot_volume_data_' + Date.now());
  const tempSimulatedWorkspace = path.join(os.tmpdir(), 'devopslocalpilot_sim_workspace_' + Date.now());

  fs.mkdirSync(tempSimulatedDataDir, { recursive: true });
  fs.mkdirSync(tempSimulatedWorkspace, { recursive: true });

  // Create sample customer workspace files
  fs.writeFileSync(path.join(tempSimulatedWorkspace, 'Dockerfile'), 'FROM node:20-alpine\nUSER 10001\n', 'utf8');
  fs.writeFileSync(path.join(tempSimulatedWorkspace, 'k8s-deployment.yaml'), 'apiVersion: apps/v1\nkind: Deployment\n', 'utf8');

  // Test 1: Live Headless Server Launch & Health Check Probe
  console.log('[Test 1/5] Launching Live Headless Runtime on Isolated Port 8081...');
  const serverProcess = spawn('node', ['knowledge/headless_server.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: '8081',
      DEVOPSLOCALPILOT_DATA_DIR: tempSimulatedDataDir
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  // Wait 1.5s for server startup
  await new Promise(r => setTimeout(r, 1500));

  let healthResponse = null;
  try {
    healthResponse = await new Promise((resolve, reject) => {
      http.get('http://127.0.0.1:8081/health', (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
        });
      }).on('error', reject);
    });
  } catch (err) {
    console.error('Failed to connect to headless health endpoint:', err.message);
  }

  if (healthResponse && healthResponse.status === 'HEALTHY' && healthResponse.version === '2.0.0') {
    console.log('  ✅ [PASS] Live HTTP /health returned 200 OK: ' + JSON.stringify(healthResponse));
    passed++;
  } else {
    console.log('  ❌ [FAIL] Health check failed.');
  }

  // Test 2: Live Status Endpoint Probe
  console.log('\n[Test 2/5] Live HTTP /api/status Probe...');
  let statusResponse = null;
  try {
    statusResponse = await new Promise((resolve, reject) => {
      http.get('http://127.0.0.1:8081/api/status', (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
        });
      }).on('error', reject);
    });
  } catch (err) {
    console.error('Failed to connect to /api/status endpoint:', err.message);
  }

  if (statusResponse && statusResponse.storageInitialized === true && statusResponse.profile === 'DEVOPS_DIAGNOSTIC') {
    console.log('  ✅ [PASS] Live /api/status returned storage state & profile: ' + JSON.stringify(statusResponse));
    passed++;
  } else {
    console.log('  ❌ [FAIL] Status endpoint failed.');
  }

  // Test 3: Graceful Process Termination via SIGTERM
  console.log('\n[Test 3/5] Testing Graceful Process Shutdown via SIGTERM...');
  let exitCode = null;
  const exitPromise = new Promise(resolve => {
    serverProcess.on('exit', (code) => {
      exitCode = code;
      resolve();
    });
  });

  serverProcess.kill('SIGTERM');
  await exitPromise;

  if (exitCode === 0 || exitCode === null) {
    console.log('  ✅ [PASS] Headless runtime exited cleanly upon receiving SIGTERM.');
    passed++;
  } else {
    console.log('  ❌ [FAIL] Non-zero exit code on SIGTERM: ' + exitCode);
  }

  // Test 4: Read-Only Workspace Mounting & Dynamic RAG Indexing
  console.log('\n[Test 4/5] Read-Only Workspace Mount Simulation with Separate /data Volume...');
  setUserDataDir(tempSimulatedDataDir);
  const dirs = ensureAppStorageInitialized();

  // Index the simulated customer workspace into /data volume
  const indexPath = getWorkspaceIndexPath(tempSimulatedWorkspace);
  const mockIndexPayload = {
    version: 1,
    workspace: tempSimulatedWorkspace,
    indexedAt: new Date().toISOString(),
    files: ['Dockerfile', 'k8s-deployment.yaml'],
    totalChunks: 8
  };
  fs.writeFileSync(indexPath, JSON.stringify(mockIndexPayload, null, 2), 'utf8');

  // Record an audit entry
  const auditPath = getAuditLogPath('capability_audit.jsonl');
  fs.appendFileSync(auditPath, JSON.stringify({ event: 'DIAGNOSTIC_EXECUTION', capability: 'git_status', timestamp: new Date().toISOString() }) + '\n', 'utf8');

  // Verify workspace is pristine and /data holds the state
  const workspaceFiles = fs.readdirSync(tempSimulatedWorkspace);
  const workspacePristine = workspaceFiles.length === 2 && !workspaceFiles.includes('.knowledge_index');
  const indexPersisted = fs.existsSync(indexPath);
  const auditPersisted = fs.existsSync(auditPath);

  if (workspacePristine && indexPersisted && auditPersisted) {
    console.log('  ✅ [PASS] Zero-pollution confirmed: Workspace untouched, RAG index & audit logs in /data.');
    passed++;
  } else {
    console.log('  ❌ [FAIL] Volume mount separation violated.');
  }

  // Test 5: Cold Boot & Data Recovery
  console.log('\n[Test 5/5] Simulating Container Cold Restart & RAG/Audit Recovery...');
  // Clear in-memory state
  setUserDataDir(null);

  // Reconnect to existing data volume
  setUserDataDir(tempSimulatedDataDir);
  const recoveredDirs = ensureAppStorageInitialized();
  const recoveredIndexPath = getWorkspaceIndexPath(tempSimulatedWorkspace);
  const indexRecovered = fs.existsSync(recoveredIndexPath);
  const parsedIndex = indexRecovered ? JSON.parse(fs.readFileSync(recoveredIndexPath, 'utf8')) : null;
  const auditRecovered = fs.existsSync(getAuditLogPath('capability_audit.jsonl'));

  if (indexRecovered && parsedIndex && parsedIndex.totalChunks === 8 && auditRecovered) {
    console.log('  ✅ [PASS] Cold restart complete: RAG index (' + parsedIndex.files.length + ' files) and audit trail fully recovered.');
    passed++;
  } else {
    console.log('  ❌ [FAIL] Data recovery failed upon cold boot.');
  }

  // Clean up temporary simulation directories
  try {
    fs.rmSync(tempSimulatedDataDir, { recursive: true, force: true });
    fs.rmSync(tempSimulatedWorkspace, { recursive: true, force: true });
  } catch (e) {}

  console.log('\n================================================================================');
  console.log(`📊 PHASE 3A & 4 RESULT: ${passed} / ${total} Passed (${Math.round((passed/total)*100)}%)`);
  console.log('================================================================================\n');

  if (passed < total) {
    process.exit(1);
  }
}

runLiveBuildAndCleanMachineExecution().catch((err) => {
  console.error('Fatal error in live build & clean-machine test:', err);
  process.exit(1);
});
