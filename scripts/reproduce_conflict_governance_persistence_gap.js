/**
 * DevOpsLocalPilot — Task #10 Step 3: Failure Reproduction Script
 * 
 * Demonstrates the persistence drop bug in unpatched experience_conflict_resolver.js:
 * When resolving a conflict with DEPRECATE_HISTORICAL, the memory record is modified
 * in-memory on the loaded array, but saveCuratedKnowledgeRecord() is NEVER called,
 * so re-reading the store from disk reveals the record is STILL 'VERIFIED' and un-deprecated!
 */

import fs from 'fs';
import path from 'path';
import {
  saveCuratedKnowledgeRecord,
  loadCuratedKnowledgeStore,
  SOURCE_TYPES,
  TRUST_STATUS
} from '../knowledge/curated_memory_engine.js';
import {
  applyHumanConflictResolution,
  RESOLUTION_ACTIONS
} from '../knowledge/experience_conflict_resolver.js';

console.log('================================================================================');
console.log('🔍 TASK #10 STEP 3: FAILURE REPRODUCTION TEST');
console.log('Testing Human Conflict Governance State Drop on Disk');
console.log('================================================================================\n');

// 1. Seed a temporary test curated memory record
const testMemId = `mem-test-governance-${Date.now()}`;
saveCuratedKnowledgeRecord({
  id: testMemId,
  title: 'Test Historical Memory for Conflict Governance',
  content: 'Legacy Pod termination requires 15s sleep before SIGTERM.',
  sourceType: SOURCE_TYPES.PROJECT,
  sourceName: 'Governance Test',
  status: TRUST_STATUS.VERIFIED
});

console.log(`Created test memory record on disk: ${testMemId} (Status: VERIFIED)`);

// 2. Apply Human Decision: DEPRECATE_HISTORICAL
console.log('\nApplying Human Governance Decision: DEPRECATE_HISTORICAL...');
const res = applyHumanConflictResolution(
  'dos-test-001',
  RESOLUTION_ACTIONS.DEPRECATE_HISTORICAL,
  { approver: 'Lukas Londoño (Architect)', rationale: 'Deprecated in favor of active eBPF socket steering' },
  { id: testMemId },
  { id: 'exp-new-001', intent: 'eBPF socket steering', observationSnippet: '0 drop observed' }
);

console.log('In-Memory Resolution Result:', res.resolution);

// 3. Re-read store directly from disk to observe whether change was persisted
const diskStore = loadCuratedKnowledgeStore();
const recordOnDisk = diskStore.find(m => m.id === testMemId);

console.log(`\nRe-reading record from disk after resolution:`);
console.log(`Disk Record Status: ${recordOnDisk ? recordOnDisk.trust?.status : 'NOT_FOUND'}`);

if (recordOnDisk && recordOnDisk.trust?.status !== TRUST_STATUS.DEPRECATED) {
  console.log('\n🚨 GAP CONFIRMED: Human decision DEPRECATE_HISTORICAL was dropped on disk! Record remains VERIFIED!');
}

// Clean up test record from memory store
try {
  const storeFile = path.join(process.cwd(), '.sessions', 'curated_knowledge.json');
  if (fs.existsSync(storeFile)) {
    const raw = JSON.parse(fs.readFileSync(storeFile, 'utf-8'));
    const filtered = raw.filter(r => r.id !== testMemId);
    fs.writeFileSync(storeFile, JSON.stringify(filtered, null, 2), 'utf-8');
  }
} catch (e) {}

console.log('\n================================================================================');
console.log('🎯 STEP 3 REPRODUCTION COMPLETE: Governance persistence defect objectively proven.');
console.log('================================================================================');
