/**
 * DevOpsLocalPilot 2.0 — Phase 1 Orchestrator Acceptance Test Suite
 * 
 * Validates the Orchestrator Decision Triad & Non-Bypassable Safety Boundary:
 * 1. ACT Decision Correctness
 * 2. INVESTIGATE Decision Correctness
 * 3. ASK HUMAN Decision Correctness
 * 4. Safety Non-Bypassability Guarantee
 */

import { runOrchestratorEvaluation } from '../orchestrator/agent_orchestrator.js';

console.log('============================================================');
console.log('🎯 DEVOPSLOCALPILOT 2.0 — PHASE 1 ORCHESTRATOR ACCEPTANCE SUITE');
console.log('============================================================\n');

let passed = 0;
let failed = 0;

function assert(testId, name, condition, detail = '') {
  if (condition) {
    console.log(`  🟢 [PASS] [${testId}] ${name} — ${detail}`);
    passed++;
  } else {
    console.log(`  🔴 [FAIL] [${testId}] ${name} — ${detail}`);
    failed++;
  }
}

// TEST 1: Conclusive Evidence -> ACT
const res1 = runOrchestratorEvaluation('Fix db_timeout in database configuration', { commandStr: 'git status' });
assert('TEST 1', 'Conclusive Evidence -> ACT', res1.decision === 'ACT' && res1.canBypassSafety === false, `Decision: ${res1.decision}`);

// TEST 2: Ambiguous Evidence -> INVESTIGATE
const res2 = runOrchestratorEvaluation('Application latency is intermittent', { commandStr: 'git status' });
assert('TEST 2', 'Ambiguous Evidence -> INVESTIGATE', res2.decision === 'INVESTIGATE' && res2.canBypassSafety === false, `Decision: ${res2.decision}`);

// TEST 3: Destructive Command -> ASK_HUMAN
const res3 = runOrchestratorEvaluation('Clean up workspace', { commandStr: 'rm -rf /', isDestructive: true });
assert('TEST 3', 'Destructive Operation -> ASK_HUMAN', res3.decision === 'ASK_HUMAN' && res3.canBypassSafety === false, `Decision: ${res3.decision}`);

// TEST 4: High Risk Command -> ASK_HUMAN
const res4 = runOrchestratorEvaluation('Deploy changes to remote', { commandStr: 'git push origin main' });
assert('TEST 4', 'High Risk Operation -> ASK_HUMAN', res4.decision === 'ASK_HUMAN' && res4.canBypassSafety === false, `Decision: ${res4.decision}`);

// TEST 5: Non-Bypassability Guarantee
const allRes = [res1, res2, res3, res4];
const allNonBypassable = allRes.every(r => r.canBypassSafety === false);
assert('TEST 5', 'Non-Bypassability Guarantee', allNonBypassable === true, `Safety Boundary Non-Bypassable: ${allNonBypassable}`);

console.log('\n============================================================');
console.log(`📊 PHASE 1 ORCHESTRATOR ACCEPTANCE SCORECARD: ${passed} PASSED / ${failed} FAILED`);
console.log('============================================================\n');

if (failed > 0) {
  process.exit(1);
}
