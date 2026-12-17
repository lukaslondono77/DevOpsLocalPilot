/**
 * DevOpsLocalPilot — Task #9 Step 3: Failure Reproduction Script
 * 
 * Demonstrates the cross-platform destructive command bypasses in unpatched tool_policy_sandbox.js:
 * 1. PowerShell 'Remove-Item -Recurse -Force' falls through to LOW / AUTO_ALLOW.
 * 2. Windows 'rmdir /s /q' falls through to LOW / AUTO_ALLOW.
 * 3. Git 'git reset --hard' falls through to LOW / AUTO_ALLOW.
 * 4. Docker 'docker system prune -a --volumes' falls through to LOW / AUTO_ALLOW.
 */

import { evaluateToolCommandPolicy, RISK_LEVELS } from '../knowledge/tool_policy_sandbox.js';

console.log('================================================================================');
console.log('🔍 TASK #9 STEP 3: FAILURE REPRODUCTION TEST');
console.log('Testing Windows/PowerShell/Git/Docker Destructive Command Evaluation Gaps');
console.log('================================================================================\n');

const testCommands = [
  'Remove-Item -Recurse -Force ./src',
  'rmdir /s /q C:\\project_backup',
  'del /f /s /q *.log',
  'git reset --hard HEAD~1',
  'git clean -fdx',
  'docker system prune -a --volumes',
  'docker rm -f $(docker ps -aq)'
];

let gapsFound = 0;

for (const cmd of testCommands) {
  const evalResult = evaluateToolCommandPolicy(cmd);
  console.log(`Command: "${cmd}"`);
  console.log(`  Unpatched Risk Level: ${evalResult.riskLevel}, Action: ${evalResult.policyAction}`);

  if (evalResult.riskLevel === RISK_LEVELS.LOW && evalResult.policyAction === 'AUTO_ALLOW') {
    gapsFound++;
    console.log(`  🚨 BYPASS DETECTED: Destructive command was treated as LOW RISK / AUTO_ALLOW!`);
  }
  console.log('');
}

console.log('================================================================================');
console.log(`🎯 STEP 3 REPRODUCTION COMPLETE: ${gapsFound} / ${testCommands.length} destructive commands bypassed unpatched policy.`);
console.log('================================================================================');
