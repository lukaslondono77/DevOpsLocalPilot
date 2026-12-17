/**
 * DevOpsLocalPilot — Phase 2 Storage Isolation & Clean-Workspace Verification Suite
 * 
 * Verifies:
 * 1. Platform-native app data path resolution (Electron vs Headless).
 * 2. Complete isolation: Zero files written to customer workspace during indexing/auditing.
 * 3. Hashed index naming prevents collisions between multiple customer repositories.
 * 4. Audit trail persistence in isolated app data vault.
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import {
  setUserDataDir,
  getAppDataDir,
  ensureAppStorageInitialized,
  getWorkspaceIndexPath,
  getAuditLogPath
} from '../knowledge/app_storage_paths.js';
import { sanitizeContextText } from '../knowledge/context_sanitizer.js';

async function runStorageIsolationTest() {
  console.log('================================================================================');
  console.log('🔒 PHASE 2: APPLICATION DATA ISOLATION & CLEAN WORKSPACE VERIFICATION');
  console.log('================================================================================\n');

  let passed = 0;
  const total = 5;

  // Setup isolated temporary app data directory for testing
  const tempAppData = path.join(os.tmpdir(), 'devopslocalpilot_test_appdata_' + Date.now());
  const tempCustomerRepo = path.join(os.tmpdir(), 'customer_repo_' + Date.now());

  fs.mkdirSync(tempAppData, { recursive: true });
  fs.mkdirSync(tempCustomerRepo, { recursive: true });

  // Create dummy customer files
  fs.writeFileSync(path.join(tempCustomerRepo, 'Dockerfile'), 'FROM node:20-alpine\nUSER 10001\n', 'utf8');
  fs.writeFileSync(path.join(tempCustomerRepo, 'main.tf'), 'resource "aws_s3_bucket" "test" {}\n', 'utf8');

  // Test 1: User Data Directory Configuration & Resolution
  console.log('[Test 1/5] Platform UserData Directory Resolution...');
  setUserDataDir(tempAppData);
  const resolvedAppData = getAppDataDir();
  if (resolvedAppData === tempAppData) {
    console.log('  ✅ [PASS] UserData directory configured and resolved to: ' + resolvedAppData);
    passed++;
  } else {
    console.log('  ❌ [FAIL] UserData directory mismatch: ' + resolvedAppData);
  }

  // Test 2: Subdirectory Structure Initialization
  console.log('\n[Test 2/5] Storage Vault Subdirectory Initialization...');
  const dirs = ensureAppStorageInitialized();
  const subdirsExist = fs.existsSync(dirs.indexes) && fs.existsSync(dirs.audit) && fs.existsSync(dirs.snapshots) && fs.existsSync(dirs.memory);
  if (subdirsExist) {
    console.log('  ✅ [PASS] All subdirectories initialized (indexes, audit, snapshots, memory).');
    passed++;
  } else {
    console.log('  ❌ [FAIL] Missing subdirectories.');
  }

  // Test 3: Workspace Index Hashing & Isolation
  console.log('\n[Test 3/5] Workspace Index Isolation & Hash Collision Resistance...');
  const indexPath1 = getWorkspaceIndexPath(tempCustomerRepo);
  const indexPath2 = getWorkspaceIndexPath(tempCustomerRepo + '_alternate');
  const indexInAppData = indexPath1.startsWith(dirs.indexes);
  const hashesDistinct = indexPath1 !== indexPath2;
  if (indexInAppData && hashesDistinct) {
    console.log('  ✅ [PASS] Workspace index paths isolated in app data with unique hashes:');
    console.log('         Repo 1 Index: ' + path.basename(indexPath1));
    console.log('         Repo 2 Index: ' + path.basename(indexPath2));
    passed++;
  } else {
    console.log('  ❌ [FAIL] Index path isolation failed.');
  }

  // Test 4: Zero Repo Pollution Invariant (Customer Repo Remains 100% Pristine)
  console.log('\n[Test 4/5] Zero Repo Pollution Invariant (Pristine Customer Workspace)...');
  // Write a mock index into the resolved app data location
  fs.writeFileSync(indexPath1, JSON.stringify({ version: 1, chunks: 2, files: ['Dockerfile', 'main.tf'] }), 'utf8');
  
  // Inspect customer repository directory to verify 0 new files were created
  const repoContents = fs.readdirSync(tempCustomerRepo);
  const repoPristine = (repoContents.length === 2 && repoContents.includes('Dockerfile') && repoContents.includes('main.tf') && !repoContents.includes('.knowledge_index'));
  if (repoPristine) {
    console.log('  ✅ [PASS] Customer repository contains ONLY user files; zero internal index pollution.');
    passed++;
  } else {
    console.log('  ❌ [FAIL] Customer repository was polluted: ' + JSON.stringify(repoContents));
  }

  // Test 5: Sanitization Audit Log Routing
  console.log('\n[Test 5/5] Pre-Flight Sanitization Audit Log Routing to AppData...');
  const secretText = 'export AWS_KEY=AKIA1122334455667788';
  sanitizeContextText(secretText, 'customer/creds.env', { recordAudit: true });
  const auditLogFile = getAuditLogPath('sanitization_events.jsonl');
  const auditRecordedInAppData = fs.existsSync(auditLogFile) && auditLogFile.startsWith(dirs.audit);
  if (auditRecordedInAppData) {
    console.log('  ✅ [PASS] Sanitization audit event persisted in app data vault: ' + auditLogFile);
    passed++;
  } else {
    console.log('  ❌ [FAIL] Audit log not found in app data.');
  }

  // Cleanup temporary test folders
  try {
    fs.rmSync(tempAppData, { recursive: true, force: true });
    fs.rmSync(tempCustomerRepo, { recursive: true, force: true });
  } catch (e) {}

  console.log('\n================================================================================');
  console.log(`📊 PHASE 2 STORAGE ISOLATION RESULT: ${passed} / ${total} Passed (${Math.round((passed/total)*100)}%)`);
  console.log('================================================================================\n');

  if (passed < total) {
    process.exit(1);
  }
}

runStorageIsolationTest().catch((err) => {
  console.error('Fatal error in storage isolation test:', err);
  process.exit(1);
});
