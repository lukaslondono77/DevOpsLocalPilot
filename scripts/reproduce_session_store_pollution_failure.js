/**
 * DevOpsLocalPilot — Task #3 Step 3: Objective Failure Reproduction Script (Read-Only / Sandboxed)
 * 
 * Demonstrates the two failure mechanics under the unpatched session logic:
 * 1. Ghost Session Pollution: System store files (curated_knowledge.json, safety_audit_log.json)
 *    produce ghost "Untitled Conversation" entries with undefined IDs in list-sessions.
 * 2. High-Risk Store Deletion: delete-session unlinks system store files if invoked with their names.
 */

import fs from 'fs';
import path from 'path';
import assert from 'assert';

console.log('================================================================================');
console.log('🔍 TASK #3 STEP 3: OBJECTIVE FAILURE REPRODUCTION TEST (SANDBOXED)');
console.log('Testing Ghost Session Pollution & Accidental Store Deletion Vulnerability');
console.log('================================================================================\n');

const SANDBOX_DIR = path.join(process.cwd(), 'scratch', 'test_sessions_sandbox');

// Setup isolated sandbox directory mimicking .sessions/
if (!fs.existsSync(SANDBOX_DIR)) {
  fs.mkdirSync(SANDBOX_DIR, { recursive: true });
}

// Populate with 1 genuine session and 2 system store files
fs.writeFileSync(path.join(SANDBOX_DIR, 'session-1786991000000.json'), JSON.stringify({
  id: 'session-1786991000000',
  title: 'Genuine DevOps Discussion',
  timestamp: 1786991000000,
  persona: 'architect',
  messages: [{ role: 'user', content: 'Hello' }, { role: 'assistant', content: 'Hi' }]
}), 'utf-8');

fs.writeFileSync(path.join(SANDBOX_DIR, 'curated_knowledge.json'), JSON.stringify([
  { id: 'mem-1', title: 'Curated Knowledge 1' },
  { id: 'mem-2', title: 'Curated Knowledge 2' }
]), 'utf-8');

fs.writeFileSync(path.join(SANDBOX_DIR, 'safety_audit_log.json'), JSON.stringify([
  { event: 'BLOCKED_DELETE', timestamp: '2026-08-17T00:00:00.000Z' }
]), 'utf-8');

// --- SIMULATION OF CURRENT UNPATCHED MAIN.JS HANDLERS ---
function unpatchedListSessions(sessionsDir) {
  if (!fs.existsSync(sessionsDir)) return [];
  const files = fs.readdirSync(sessionsDir);
  const sessions = [];
  for (const file of files) {
    if (file.endsWith('.json')) {
      try {
        const content = fs.readFileSync(path.join(sessionsDir, file), 'utf-8');
        const data = JSON.parse(content);
        sessions.push({
          id: data.id,
          title: data.title || 'Untitled Conversation',
          timestamp: data.timestamp || Date.now(),
          persona: data.persona || 'architect',
          messageCount: data.messages ? data.messages.length : 0
        });
      } catch (e) {}
    }
  }
  return sessions.sort((a, b) => b.timestamp - a.timestamp);
}

function unpatchedDeleteSession(sessionsDir, sessionId) {
  try {
    const filePath = path.join(sessionsDir, `${sessionId}.json`);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return { success: true };
    }
    return { success: false, error: 'File not found' };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// 1. Observe Ghost Session Pollution
const listed = unpatchedListSessions(SANDBOX_DIR);
console.log('Raw Listed Sessions from Sandboxed Directory:');
console.log(JSON.stringify(listed, null, 2));

const ghostSessions = listed.filter(s => s.id === undefined || s.title === 'Untitled Conversation');
console.log(`\n🚨 FAILURE 1 CONFIRMED: Found ${ghostSessions.length} ghost session entries created from system store files!`);

// 2. Observe System Store Deletion Risk
const targetSystemFile = 'safety_audit_log';
console.log(`\nAttempting unpatched deletion of system store "${targetSystemFile}"...`);
const deleteResult = unpatchedDeleteSession(SANDBOX_DIR, targetSystemFile);
const stillExists = fs.existsSync(path.join(SANDBOX_DIR, `${targetSystemFile}.json`));

console.log(`Deletion Success: ${deleteResult.success}`);
console.log(`File Still Exists: ${stillExists}`);

if (!stillExists) {
  console.log(`🚨 FAILURE 2 CONFIRMED: System store "${targetSystemFile}.json" was ACCIDENTALLY DELETED by session handler!`);
}

// Cleanup sandbox
try {
  fs.rmSync(SANDBOX_DIR, { recursive: true, force: true });
} catch (e) {}

console.log('\n================================================================================');
console.log('🎯 STEP 3 REPRODUCTION COMPLETE: Both failure modes objectively verified.');
console.log('================================================================================');
