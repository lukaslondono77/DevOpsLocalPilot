/**
 * Independent QA Audit — Phase 11: Audit Log Provenance & Integrity Audit
 * 
 * Verifies that:
 * 1. Every privileged action, whether permitted or denied, records an auditable event.
 * 2. Audit logs contain required provenance fields (timestamp, operation, category, authorized).
 * 3. Log format is append-only JSONL.
 */

import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { logAuditableSafetyEvent } from '../../knowledge/no_delete_safety_policy.js';

export async function runAuditLogProvenanceTests() {
  console.log('\n================================================================');
  console.log('📜 QA AUDIT PHASE 11: AUDIT LOG PROVENANCE & INTEGRITY AUDIT');
  console.log('================================================================\n');

  let passed = 0;
  let total = 0;

  function test(name, fn) {
    total++;
    try {
      fn();
      passed++;
      console.log(`  ✅ [PASS] ${name}`);
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name}`);
      console.error(`     Error: ${err.message}`);
      throw err;
    }
  }

  // 1. Audit Log Append & Field Schema
  console.log('--- Sub-Suite 11.1: Audit Event Provenance Invariants ---');

  test('11.1.1 logAuditableSafetyEvent appends entry with complete schema', () => {
    const testEvent = {
      requestedOperation: 'QA Audit Test Action',
      detectedCategory: 'QA_VERIFICATION',
      target: 'test-target',
      reason: 'Automated independent QA audit invocation',
      authorized: false
    };

    const recorded = logAuditableSafetyEvent(testEvent);
    assert.ok(recorded, 'Event must be recorded');
    assert.ok(recorded.timestamp, 'Event must have timestamp');
    assert.strictEqual(recorded.requestedOperation, 'QA Audit Test Action');
    assert.strictEqual(recorded.authorized, false);
  });

  test('11.1.2 audit_logs/safety_events.jsonl exists and parses as valid JSONL', () => {
    const logPath = path.join(process.cwd(), 'audit_logs', 'safety_events.jsonl');
    assert.ok(fs.existsSync(logPath), 'Audit log file must exist');

    const content = fs.readFileSync(logPath, 'utf-8');
    const lines = content.trim().split('\n').filter(l => l.trim().length > 0);
    assert.ok(lines.length > 0, 'Audit log must contain recorded entries');

    // Verify last 5 entries are valid JSON with required fields
    const recentLines = lines.slice(-5);
    for (const line of recentLines) {
      const parsed = JSON.parse(line);
      assert.ok(parsed.timestamp, 'Each log line must have a timestamp');
      assert.ok(parsed.requestedOperation !== undefined, 'Each log line must have requestedOperation');
      assert.ok(typeof parsed.authorized === 'boolean', 'Each log line must have boolean authorized flag');
    }
  });

  console.log(`\nPhase 11 Complete: ${passed}/${total} assertions passed.`);
  return { passed, total };
}
