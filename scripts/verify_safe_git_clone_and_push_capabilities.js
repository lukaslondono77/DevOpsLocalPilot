/**
 * DevOpsLocalPilot — Verification Suite for Safe Git Clone & Push Capabilities
 * 
 * Verifies:
 * 1. Safe Git Clone capability schema validation and discrete argv execution.
 * 2. Defense against Git Clone argument injection and unsafe protocols.
 * 3. Safe Git Push capability schema validation with remote/branch scoping.
 * 4. Absolute blocking of destructive Git Push (--force, --delete, -f, -d).
 * 5. Mandatory operator confirmation gate (requiresConfirmation: true).
 * 6. Intent router mapping for git clone and git push.
 */

import assert from 'assert';
import {
  CAPABILITIES,
  validateCapabilityInvocation,
  mapCommandToCapability,
  ERROR_CODES
} from '../knowledge/capability_registry.js';
import { resolveRequestIntent, INTENT_TYPES } from '../knowledge/intent_router.js';

let passed = 0;
let total = 0;

function check(desc, condition, details = '') {
  total++;
  if (condition) {
    passed++;
    console.log(`  ✅ [PASS] ${desc}${details ? ' ➔ ' + details : ''}`);
  } else {
    console.error(`  ❌ [FAIL] ${desc}${details ? ' ➔ ' + details : ''}`);
  }
}

async function runGitCapabilitiesTests() {
  console.log('================================================================================');
  console.log('🧪 SAFE GIT CLONE & GIT PUSH CAPABILITY AUDIT');
  console.log('================================================================================\n');

  // --- 1. GIT CLONE VALIDATION ---
  console.log('--- SUITE 1: Safe Git Clone Operations ---');

  const v1 = validateCapabilityInvocation(CAPABILITIES.GIT_CLONE, {
    url: 'https://github.com/lukaslondono77/DevOpsLocalPilot.git',
    directory: 'sandbox_repo',
    depth: 1
  });
  check('1.1 Valid HTTPS git clone produces discrete argv', v1.valid && v1.argv.join(' ') === 'clone --depth 1 https://github.com/lukaslondono77/DevOpsLocalPilot.git sandbox_repo');
  check('1.2 Git clone requires human operator confirmation', v1.requiresConfirmation === true);

  const v2 = validateCapabilityInvocation(CAPABILITIES.GIT_CLONE, {
    url: '--upload-pack=calc.exe https://github.com/malicious/repo.git'
  });
  check('1.3 Option injection in git clone URL is rejected', !v2.valid && v2.error.includes(ERROR_CODES.INVALID_ARGUMENT));

  const v3 = validateCapabilityInvocation(CAPABILITIES.GIT_CLONE, {
    url: 'file:///etc/shadow'
  });
  check('1.4 Local file protocol in git clone URL is rejected', !v3.valid && v3.error.includes(ERROR_CODES.INVALID_ARGUMENT));

  // --- 2. GIT PUSH VALIDATION ---
  console.log('\n--- SUITE 2: Safe Git Push Operations ---');

  const p1 = validateCapabilityInvocation(CAPABILITIES.GIT_PUSH, {
    remote: 'origin',
    branch: 'main'
  });
  check('2.1 Valid git push produces discrete argv', p1.valid && p1.argv.join(' ') === 'push origin main');
  check('2.2 Git push requires human operator confirmation', p1.requiresConfirmation === true);

  const p2 = validateCapabilityInvocation(CAPABILITIES.GIT_PUSH, {
    remote: 'origin',
    branch: 'main',
    force: true
  });
  check('2.3 Force push is permanently blocked by safety policy', !p2.valid && p2.error.includes(ERROR_CODES.FORBIDDEN));

  const p3 = validateCapabilityInvocation(CAPABILITIES.GIT_PUSH, {
    remote: 'origin',
    branch: 'main',
    delete: true
  });
  check('2.4 Remote branch deletion via push is permanently blocked', !p3.valid && p3.error.includes(ERROR_CODES.FORBIDDEN));

  const p4 = validateCapabilityInvocation(CAPABILITIES.GIT_PUSH, {
    remote: 'origin',
    branch: 'main; rm -rf /'
  });
  check('2.5 Metacharacter injection in branch name is rejected', !p4.valid && p4.error.includes(ERROR_CODES.INVALID_ARGUMENT));

  // --- 3. COMMAND PARSER MAPPING ---
  console.log('\n--- SUITE 3: Command Parser Mapping ---');

  const m1 = mapCommandToCapability('git clone https://github.com/facebook/react.git my-app');
  check('3.1 "git clone <url> <dir>" maps to GIT_CLONE capability', m1.valid && m1.capability === CAPABILITIES.GIT_CLONE && m1.args.url === 'https://github.com/facebook/react.git' && m1.args.directory === 'my-app');

  const m2 = mapCommandToCapability('git push origin feature/auth');
  check('3.2 "git push origin <branch>" maps to GIT_PUSH capability', m2.valid && m2.capability === CAPABILITIES.GIT_PUSH && m2.args.remote === 'origin' && m2.args.branch === 'feature/auth');

  const m3 = mapCommandToCapability('git push --force origin main');
  check('3.3 "git push --force" in command string is immediately blocked', !m3.valid && m3.error.includes(ERROR_CODES.FORBIDDEN));

  // --- 4. INTENT ROUTER ---
  console.log('\n--- SUITE 4: Intent Router Resolution ---');

  const i1 = resolveRequestIntent('git clone https://github.com/org/repo.git');
  check('4.1 Intent router resolves git clone to GIT_OPERATION / GIT_CLONE', i1.intent === INTENT_TYPES.GIT_OPERATION && i1.capability === CAPABILITIES.GIT_CLONE && i1.requiresConfirmation === true);

  const i2 = resolveRequestIntent('push branch to github');
  check('4.2 Intent router resolves git push to GIT_OPERATION / GIT_PUSH', i2.intent === INTENT_TYPES.GIT_OPERATION && i2.capability === CAPABILITIES.GIT_PUSH && i2.requiresConfirmation === true);

  console.log('\n================================================================================');
  console.log(`📊 SAFE GIT CAPABILITIES SCORECARD: ${passed}/${total} PASSED (${Math.round((passed/total)*100)}%)`);
  console.log('================================================================================');

  if (passed !== total) {
    process.exit(1);
  }
}

runGitCapabilitiesTests().catch(console.error);
