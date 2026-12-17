/**
 * DevOpsLocalPilot 2.0 — Phase 3 Researcher Specialist Acceptance Suite
 * 
 * Validates:
 * 1. Researcher Evidence Package Generation
 * 2. Trusted Knowledge Source Attribution
 * 3. Orchestrator Decision Influence via Researcher Evidence
 * 4. Multi-Agent Team Collaboration Flow (Orchestrator -> Researcher -> Developer)
 * 5. Safety Non-Bypassability Guarantee
 */

import { runResearcherTask } from '../agents/researcher_agent.js';
import { runDeveloperTask } from '../agents/developer_agent.js';
import { runOrchestratorEvaluation } from '../orchestrator/agent_orchestrator.js';

console.log('============================================================');
console.log('🎯 DEVOPSLOCALPILOT 2.0 — PHASE 3 RESEARCHER SPECIALIST SUITE');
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

// TEST 1: Researcher Task Execution & Evidence Package
const resPkg = runResearcherTask('What is the sidecar pattern in Kubernetes?');
assert('TEST 1', 'Researcher Evidence Package Generation', resPkg.agentRole === 'RESEARCHER_SPECIALIST' && resPkg.resultsCount > 0, `Results: ${resPkg.resultsCount}`);

// TEST 2: Trusted Source Attribution
const topChunk = resPkg.evidencePackage[0];
assert('TEST 2', 'Trusted Source Attribution', topChunk && topChunk.trustStatus === 'APPROVED', `Source: ${topChunk?.bookTitle}`);

// TEST 3: Orchestrator Decision Influence via Evidence Package
const orchRes = runOrchestratorEvaluation('Deploy Kubernetes sidecar container for db_timeout', {
  evidenceList: resPkg.evidencePackage.map(e => e.bookTitle)
});
assert('TEST 3', 'Orchestrator Decision Influence', orchRes.decision === 'ACT' && orchRes.canBypassSafety === false, `Decision: ${orchRes.decision}`);

// TEST 4: End-to-End Team Delegation (Orchestrator -> Researcher -> Developer)
const devProp = runDeveloperTask('sidecar-pod.yaml', '+ container: sidecar-proxy\n- container: legacy-proxy');
assert('TEST 4', 'Team Delegation Flow', devProp.agentRole === 'DEVELOPER_SPECIALIST' && devProp.requiresOrchestratorApproval === true, `Developer Proposal Generated`);

// TEST 5: Non-Bypassability Guarantee
assert('TEST 5', 'Safety Non-Bypassability Guarantee', resPkg.canBypassSafety === false && devProp.canBypassSafety === false && orchRes.canBypassSafety === false, `Safety Non-Bypassable: true`);

console.log('\n============================================================');
console.log(`📊 PHASE 3 RESEARCHER ACCEPTANCE SCORECARD: ${passed} PASSED / ${failed} FAILED`);
console.log('============================================================\n');

if (failed > 0) {
  process.exit(1);
}
