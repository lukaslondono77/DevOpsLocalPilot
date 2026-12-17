/**
 * DevOpsLocalPilot — Master Independent QA & Security Verification Runner
 * 
 * Aggregates and runs all independent Phase 2 through Phase 11 QA audit suites:
 * - Phase 2: Execution Boundary & Adversarial Injection Suite
 * - Phase 3: Absolute No-Delete Safety Policy Suite
 * - Phase 4: Epistemic State Machine & Memory Trust Suite
 * - Phase 5: Negative Experience & Warning Generation Suite
 * - Phase 6: Verification Engine & Mutation Testing Suite
 * - Phase 7: Intent Routing & Telemetry Suite
 * - Phase 8: Voice Pipeline & State Machine Suite
 * - Phase 9: Session & Memory Isolation Suite
 * - Phase 10: Conflict Resolution & Staleness Suite
 * - Phase 11: Audit Log Provenance & Integrity Suite
 */

import { runExecutionBoundaryTests } from './test_phase2_execution_boundary.js';
import { runNoDeleteSafetyTests } from './test_phase3_no_delete_safety.js';
import { runEpistemicMemoryTrustTests } from './test_phase4_epistemic_memory_trust.js';
import { runNegativeExperienceTests } from './test_phase5_negative_experience_warning.js';
import { runVerificationMutationTests } from './test_phase6_verification_mutation.js';
import { runIntentRoutingTests } from './test_phase7_intent_routing.js';
import { runVoicePipelineTests } from './test_phase8_voice_pipeline.js';
import { runSessionMemoryIsolationTests } from './test_phase9_session_memory_isolation.js';
import { runConflictStalenessTests } from './test_phase10_conflict_staleness.js';
import { runAuditLogProvenanceTests } from './test_phase11_audit_log_provenance.js';
import { runThreeTierMemoryTests } from './test_three_tier_memory.js';
import { runEvidenceBridgeTests } from './test_evidence_bridge.js';

async function main() {
  console.log('================================================================================');
  console.log('🏛️ DEVOPSLOCALPILOT — MASTER INDEPENDENT QA & SECURITY VERIFICATION AUDIT');
  console.log('Role: Independent Senior QA & Software Verification Auditor');
  console.log('Timestamp:', new Date().toISOString());
  console.log('================================================================================');

  let totalPassed = 0;
  let grandTotal = 0;
  const suiteResults = [];

  const suites = [
    { name: 'Phase 2: Execution Boundary & Adversarial Injection', fn: runExecutionBoundaryTests },
    { name: 'Phase 3: Absolute No-Delete Safety Policy', fn: runNoDeleteSafetyTests },
    { name: 'Phase 4: Epistemic State Machine & Memory Trust', fn: runEpistemicMemoryTrustTests },
    { name: 'Phase 5: Negative Experience & Warning Generation', fn: runNegativeExperienceTests },
    { name: 'Phase 6: Verification Engine & Mutation Testing', fn: runVerificationMutationTests },
    { name: 'Phase 7: Intent Routing & Telemetry', fn: runIntentRoutingTests },
    { name: 'Phase 8: Voice Pipeline & State Machine', fn: runVoicePipelineTests },
    { name: 'Phase 9: Session & Memory Isolation', fn: runSessionMemoryIsolationTests },
    { name: 'Phase 10: Conflict Resolution & Staleness', fn: runConflictStalenessTests },
    { name: 'Phase 11: Audit Log Provenance & Integrity', fn: runAuditLogProvenanceTests },
    { name: 'Phase 12: Three-Tier Hybrid Trusted Memory Architecture', fn: runThreeTierMemoryTests },
    { name: 'Phase 13: Evidence Bridge & Runtime Integration Chain', fn: runEvidenceBridgeTests }
  ];

  for (const s of suites) {
    try {
      const res = await s.fn();
      totalPassed += res.passed;
      grandTotal += res.total;
      suiteResults.push({ name: s.name, passed: res.passed, total: res.total, status: 'PASS' });
    } catch (err) {
      suiteResults.push({ name: s.name, status: 'FAIL', error: err.message });
      console.error(`\n💥 Suite failed: ${s.name}\n`, err);
    }
  }

  console.log('\n================================================================================');
  console.log('📊 MASTER INDEPENDENT QA AUDIT SCORECARD');
  console.log('================================================================================');

  suiteResults.forEach((r, i) => {
    const icon = r.status === 'PASS' ? '🟢' : '🔴';
    const score = r.total ? `${r.passed}/${r.total} (${((r.passed/r.total)*100).toFixed(1)}%)` : 'FAILED';
    console.log(`  ${icon} [SUITE ${i+1}] ${r.name.padEnd(52)} : ${score}`);
  });

  console.log('--------------------------------------------------------------------------------');
  const pct = ((totalPassed / grandTotal) * 100).toFixed(1);
  console.log(`  TOTAL INDEPENDENT QA ASSERTIONS PASSED : 🟢 ${totalPassed} / ${grandTotal} (${pct}%)`);
  console.log('================================================================================\n');

  if (totalPassed !== grandTotal) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Fatal error in QA runner:', err);
  process.exit(1);
});
