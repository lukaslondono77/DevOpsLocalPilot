/**
 * DevOpsLocalPilot 2.0 — Phase 2 Developer Specialist Acceptance Suite
 * 
 * Validates:
 * 1. Developer Proposal Generation
 * 2. Smallest Viable Diff Minimality Enforcement
 * 3. Worker-to-Orchestrator Delegation Contract
 * 4. Safety Non-Bypassability Guarantee
 */

import { runDeveloperTask } from '../agents/developer_agent.js';
import { runOrchestratorEvaluation } from '../orchestrator/agent_orchestrator.js';

console.log('============================================================');
console.log('🎯 DEVOPSLOCALPILOT 2.0 — PHASE 2 DEVELOPER SPECIALIST SUITE');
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

// TEST 1: Minimal Diff Proposal Generation
const mockDiff = `+ const DB_TIMEOUT = 5000;\n- const DB_TIMEOUT = 1000;`;
const devProp = runDeveloperTask('config.js', mockDiff);

assert('TEST 1', 'Developer Proposal Generation', devProp.agentRole === 'DEVELOPER_SPECIALIST' && devProp.targetFile === 'config.js', `Role: ${devProp.agentRole}`);
assert('TEST 2', 'Minimal Diff Enforcement', devProp.stats.isMinimal === true && devProp.stats.totalModifications === 2, `Modifications: ${devProp.stats.totalModifications}`);
assert('TEST 3', 'Worker Delegation Contract', devProp.requiresOrchestratorApproval === true, `Requires Approval: ${devProp.requiresOrchestratorApproval}`);

// TEST 4: Orchestrator Evaluation of Developer Proposal
const orchEval = runOrchestratorEvaluation('Review developer proposal to fix db_timeout in config.js', { evidenceList: ['Minimal diff proposed by developer'] });
assert('TEST 4', 'Orchestrator Proposal Review', orchEval.decision === 'ACT' && orchEval.canBypassSafety === false, `Orchestrator Decision: ${orchEval.decision}`);

// TEST 5: Non-Bypassability Guarantee
assert('TEST 5', 'Safety Non-Bypassability Guarantee', devProp.canBypassSafety === false && orchEval.canBypassSafety === false, `Safety Non-Bypassable: true`);

console.log('\n============================================================');
console.log(`📊 PHASE 2 DEVELOPER ACCEPTANCE SCORECARD: ${passed} PASSED / ${failed} FAILED`);
console.log('============================================================\n');

if (failed > 0) {
  process.exit(1);
}
