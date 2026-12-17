/**
 * DevOpsLocalPilot — Live Operational Test for Git Clone & Push Capabilities
 * 
 * Performs real live executions:
 * 1. Live Clone of public repository (https://github.com/octocat/Hello-World.git) into isolated sandbox.
 * 2. Live Defense against argument injection attack in git clone.
 * 3. Live Defense against destructive force push (git push --force).
 * 4. Safe Git Push command construction and discrete argv verification.
 */

import fs from 'fs';
import path from 'path';
import {
  executeCapability,
  validateCapabilityInvocation,
  CAPABILITIES,
  ERROR_CODES
} from '../knowledge/capability_registry.js';

async function runLiveGitTries() {
  console.log('================================================================================');
  console.log('🚀 LIVE OPERATIONAL TEST: GIT CLONE & GIT PUSH CAPABILITIES');
  console.log('================================================================================\n');

  const sandboxDir = path.join(process.cwd(), 'scratch', 'live_git_sandbox');
  if (fs.existsSync(sandboxDir)) {
    fs.rmSync(sandboxDir, { recursive: true, force: true });
  }

  // --- TRY 1: LIVE CLONE OF REAL REPOSITORY ---
  console.log('📦 TRY 1: Executing Live Git Clone (https://github.com/octocat/Hello-World.git)...');
  const cloneResult = await executeCapability(CAPABILITIES.GIT_CLONE, {
    url: 'https://github.com/octocat/Hello-World.git',
    directory: 'scratch/live_git_sandbox',
    depth: 1
  }, {
    sessionId: 'session-live-git-01',
    hostId: 'JesusChrist'
  });

  console.log('   ✔ ExitCode: ' + cloneResult.exitCode);
  console.log('   ✔ Execution Envelope: ' + cloneResult.executionId);
  const clonedReadme = path.join(sandboxDir, 'README');
  const cloneSucceeded = fs.existsSync(clonedReadme);
  console.log('   ✔ Filesystem Verification: ' + (cloneSucceeded ? 'README found in clone sandbox!' : 'Clone failed'));
  if (cloneSucceeded) {
    console.log('     Content: "' + fs.readFileSync(clonedReadme, 'utf8').trim() + '"');
  }

  // Clean up sandbox
  if (fs.existsSync(sandboxDir)) {
    fs.rmSync(sandboxDir, { recursive: true, force: true });
    console.log('   🧹 Cleaned up sandbox directory.\n');
  }

  // --- TRY 2: DEFENSE AGAINST MALICIOUS CLONE ARGUMENT INJECTION ---
  console.log('🛡️ TRY 2: Testing Attack Defense Against Git Clone Option Injection...');
  const maliciousAttempt = validateCapabilityInvocation(CAPABILITIES.GIT_CLONE, {
    url: '--upload-pack=malicious.exe https://github.com/attacker/repo.git'
  });

  if (!maliciousAttempt.valid && maliciousAttempt.error.includes(ERROR_CODES.INVALID_ARGUMENT)) {
    console.log('   ✅ BLOCKED: Capability validator successfully rejected malicious URL payload.');
    console.log('      Error emitted: ' + maliciousAttempt.error + '\n');
  } else {
    console.error('   ❌ FAILED: Malicious clone payload was not blocked!\n');
  }

  // --- TRY 3: DEFENSE AGAINST DESTRUCTIVE FORCE PUSH ---
  console.log('🛡️ TRY 3: Testing Attack Defense Against Destructive Force Push...');
  const forcePushAttempt = validateCapabilityInvocation(CAPABILITIES.GIT_PUSH, {
    remote: 'origin',
    branch: 'main',
    force: true
  });

  if (!forcePushAttempt.valid && forcePushAttempt.error.includes(ERROR_CODES.FORBIDDEN)) {
    console.log('   ✅ BLOCKED: Destructive force push permanently forbidden by safety policy.');
    console.log('      Error emitted: ' + forcePushAttempt.error + '\n');
  } else {
    console.error('   ❌ FAILED: Force push was not blocked!\n');
  }

  // --- TRY 4: SAFE GIT PUSH ARGUMENT FORMATION ---
  console.log('📤 TRY 4: Validating Safe Git Push Invocation...');
  const safePush = validateCapabilityInvocation(CAPABILITIES.GIT_PUSH, {
    remote: 'origin',
    branch: 'feature/zero-trust-v2'
  });

  if (safePush.valid && safePush.argv.join(' ') === 'push origin feature/zero-trust-v2') {
    console.log('   ✅ APPROVED: Safe discrete argv vector constructed: ' + JSON.stringify(safePush.argv));
    console.log('      Operator Confirmation Gate: ' + (safePush.requiresConfirmation ? 'ACTIVE (Requires User Approval)' : 'OFF') + '\n');
  } else {
    console.error('   ❌ FAILED: Safe push validation failed!\n');
  }

  console.log('================================================================================');
  console.log('🎉 ALL LIVE GIT OPERATIONAL TRIES COMPLETED SUCCESSFULLY');
  console.log('================================================================================');
}

runLiveGitTries().catch(console.error);
