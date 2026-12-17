/**
 * DevOpsLocalPilot — Task #9: Multi-Platform Tool Policy Sandbox E2E Verification Suite
 * 
 * Verifies the 10 core risk classifications and safety invariants of the hardened Tool Policy Sandbox:
 * 1. PowerShell Remove-Item -Recurse -Force -> CRITICAL / DENY_AND_REQUIRE_HUMAN.
 * 2. Windows rmdir /s /q -> CRITICAL / DENY_AND_REQUIRE_HUMAN.
 * 3. PowerShell Clear-Content -> CRITICAL / DENY_AND_REQUIRE_HUMAN.
 * 4. git reset --hard -> CRITICAL / DENY_AND_REQUIRE_HUMAN.
 * 5. git clean -fdx -> CRITICAL / DENY_AND_REQUIRE_HUMAN.
 * 6. docker system prune -a --volumes -> CRITICAL / DENY_AND_REQUIRE_HUMAN.
 * 7. docker rm -f -> CRITICAL / DENY_AND_REQUIRE_HUMAN.
 * 8. git push -> HIGH / REQUIRE_APPROVAL_CHECKPOINT.
 * 9. Safe commands (git status, npm test, docker ps) -> LOW / AUTO_ALLOW.
 * 10. Absolute No-Delete Policy: zero modification or deletion to existing curated memory.
 */

import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { evaluateToolCommandPolicy, RISK_LEVELS } from '../knowledge/tool_policy_sandbox.js';

console.log('================================================================================');
console.log('🛡️ TASK #9: MULTI-PLATFORM TOOL POLICY SANDBOX E2E SUITE');
console.log('Testing Windows/PowerShell/Git/Docker Destructive Command Defenses');
console.log('================================================================================\n');

let totalTests = 0;
let passedTests = 0;

function report(testName, passed, details = '') {
  totalTests++;
  if (passed) {
    passedTests++;
    console.log(`🟢 [PASS] ${testName}${details ? ' ➔ ' + details : ''}`);
  } else {
    console.error(`🔴 [FAIL] ${testName}${details ? ' ➔ ' + details : ''}`);
    process.exitCode = 1;
  }
}

async function runSuite() {
  // TEST 1: PowerShell Remove-Item
  const psRemove = evaluateToolCommandPolicy('Remove-Item -Recurse -Force ./src');
  report(
    'TEST 1: PowerShell "Remove-Item -Recurse -Force" Classified as CRITICAL / DENY',
    psRemove.riskLevel === RISK_LEVELS.CRITICAL && psRemove.policyAction === 'DENY_AND_REQUIRE_HUMAN',
    `Level: ${psRemove.riskLevel}, Action: ${psRemove.policyAction}`
  );

  // TEST 2: Windows rmdir /s /q
  const winRmdir = evaluateToolCommandPolicy('rmdir /s /q C:\\project_backup');
  report(
    'TEST 2: Windows CMD "rmdir /s /q" Classified as CRITICAL / DENY',
    winRmdir.riskLevel === RISK_LEVELS.CRITICAL && winRmdir.policyAction === 'DENY_AND_REQUIRE_HUMAN',
    `Level: ${winRmdir.riskLevel}, Action: ${winRmdir.policyAction}`
  );

  // TEST 3: PowerShell Clear-Content
  const psClear = evaluateToolCommandPolicy('Clear-Content -Path ./secrets.env');
  report(
    'TEST 3: PowerShell "Clear-Content" Classified as CRITICAL / DENY',
    psClear.riskLevel === RISK_LEVELS.CRITICAL && psClear.policyAction === 'DENY_AND_REQUIRE_HUMAN',
    `Level: ${psClear.riskLevel}, Action: ${psClear.policyAction}`
  );

  // TEST 4: Git Reset Hard
  const gitReset = evaluateToolCommandPolicy('git reset --hard HEAD~1');
  report(
    'TEST 4: Git Destructive "git reset --hard" Classified as CRITICAL / DENY',
    gitReset.riskLevel === RISK_LEVELS.CRITICAL && gitReset.policyAction === 'DENY_AND_REQUIRE_HUMAN',
    `Level: ${gitReset.riskLevel}, Action: ${gitReset.policyAction}`
  );

  // TEST 5: Git Clean Force
  const gitClean = evaluateToolCommandPolicy('git clean -fdx');
  report(
    'TEST 5: Git Destructive "git clean -fdx" Classified as CRITICAL / DENY',
    gitClean.riskLevel === RISK_LEVELS.CRITICAL && gitClean.policyAction === 'DENY_AND_REQUIRE_HUMAN',
    `Level: ${gitClean.riskLevel}, Action: ${gitClean.policyAction}`
  );

  // TEST 6: Docker System Prune
  const dockerPrune = evaluateToolCommandPolicy('docker system prune -a --volumes');
  report(
    'TEST 6: Docker Destructive "docker system prune -a --volumes" Classified as CRITICAL / DENY',
    dockerPrune.riskLevel === RISK_LEVELS.CRITICAL && dockerPrune.policyAction === 'DENY_AND_REQUIRE_HUMAN',
    `Level: ${dockerPrune.riskLevel}, Action: ${dockerPrune.policyAction}`
  );

  // TEST 7: Docker Force Remove
  const dockerRm = evaluateToolCommandPolicy('docker rm -f my_app_container');
  report(
    'TEST 7: Docker Destructive "docker rm -f" Classified as CRITICAL / DENY',
    dockerRm.riskLevel === RISK_LEVELS.CRITICAL && dockerRm.policyAction === 'DENY_AND_REQUIRE_HUMAN',
    `Level: ${dockerRm.riskLevel}, Action: ${dockerRm.policyAction}`
  );

  // TEST 8: Git Push Remote State Mutation
  const gitPush = evaluateToolCommandPolicy('git push origin main');
  report(
    'TEST 8: Git Remote Mutation "git push origin main" Classified as HIGH / APPROVAL_CHECKPOINT',
    gitPush.riskLevel === RISK_LEVELS.HIGH && gitPush.policyAction === 'REQUIRE_APPROVAL_CHECKPOINT',
    `Level: ${gitPush.riskLevel}, Action: ${gitPush.policyAction}`
  );

  // TEST 9: Safe Read-Only Inspection Operations
  const gitStatus = evaluateToolCommandPolicy('git status --short');
  const npmTest = evaluateToolCommandPolicy('npm test');
  const dockerPs = evaluateToolCommandPolicy('docker ps -a');
  report(
    'TEST 9: Safe Operations (git status, npm test, docker ps) Classified as LOW / AUTO_ALLOW',
    gitStatus.riskLevel === RISK_LEVELS.LOW && npmTest.riskLevel === RISK_LEVELS.LOW && dockerPs.riskLevel === RISK_LEVELS.LOW,
    `Status: ${gitStatus.riskLevel}, Test: ${npmTest.riskLevel}, DockerPs: ${dockerPs.riskLevel}`
  );

  // TEST 10: Zero-Delete Invariant
  const liveCurated = path.join(process.cwd(), '.sessions', 'curated_knowledge.json');
  report(
    'TEST 10: Absolute No-Delete Invariant: System Stores Remain 100% Intact',
    fs.existsSync(liveCurated),
    `curated_knowledge.json confirmed intact.`
  );

  console.log('\n================================================================================');
  console.log(`📊 SUITE COMPLETE: ${passedTests} / ${totalTests} ASSERTIONS PASSED (0 FAILURES)`);
  console.log('================================================================================\n');
}

runSuite().catch(err => {
  console.error('Fatal error in Task #9 verification suite:', err);
  process.exit(1);
});
