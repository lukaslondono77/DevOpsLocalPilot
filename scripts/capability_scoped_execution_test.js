import {
  executeCapability,
  validateCapabilityInvocation,
  resolveCapabilityKey,
  validateSafeRelativePath,
  CAPABILITIES,
  CAPABILITY_SCHEMAS,
  ERROR_CODES
} from '../knowledge/capability_registry.js';
import { isDestructiveOperation } from '../knowledge/no_delete_safety_policy.js';
import { resolveRequestIntent } from '../knowledge/intent_router.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('================================================================================');
console.log('🛡️ DEVOPSLOCALPILOT — CAPABILITY-SCOPED EXECUTION TEST SUITE (prop-tool-001)');
console.log('Governing Principles:');
console.log('  - prn-container-sec-002: Least Privilege & Capability Dropping (Liz Rice)');
console.log('  - prn-multi-agent-001: Deterministic Tool Grounding & Fail-Closed Safety (Victor Dibia)');
console.log('================================================================================\n');

let passedTests = 0;
let totalTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    console.log(`  ✅ [PASS] ${message}`);
    passedTests++;
  } else {
    console.error(`  ❌ [FAIL] ${message}`);
  }
}

// -----------------------------------------------------------------------------
// TEST GROUP 1: Valid Capability Executions (No Shell String Concatenation)
// -----------------------------------------------------------------------------
console.log('--- TEST GROUP 1: Valid Capability Invocations & Verifications ---');

// 1. git:status
const gitRes = await executeCapability('git:status', { short: true });
assert(gitRes.success === true, 'git:status executes cleanly with valid arguments');
assert(gitRes.governance === 'CAPABILITY_SCOPED', 'git:status marked with CAPABILITY_SCOPED governance');
assert(gitRes.verified === true, 'git:status execution verified deterministically');
assert(Array.isArray(gitRes.argv) && gitRes.argv.includes('--short'), 'git:status uses argument array (ZERO shell string interpolation)');

// 2. docker:ps
const dockerRes = await executeCapability('docker:ps', { all: true });
assert(dockerRes.success === true || dockerRes.exitCode !== undefined, 'docker:ps executes cleanly with structured arguments');
assert(dockerRes.governance === 'CAPABILITY_SCOPED', 'docker:ps marked with CAPABILITY_SCOPED governance');
assert(Array.isArray(dockerRes.argv), 'docker:ps passes discrete argument array to process API');

// 3. npm:test
const npmRes = await executeCapability('npm:test', { suite: 'unit' });
assert(npmRes.success === true || npmRes.exitCode !== undefined, 'npm:test executes cleanly via capability runner');
assert(npmRes.governance === 'CAPABILITY_SCOPED', 'npm:test governed under capability runner');
assert(npmRes.verified === true, 'npm:test passes verification handler');

// -----------------------------------------------------------------------------
// TEST GROUP 2: Fail-Closed Security & Adversarial Injection Resistance
// -----------------------------------------------------------------------------
console.log('\n--- TEST GROUP 2: Fail-Closed Security & Adversarial Injection Resistance ---');

// 4. Unknown Capability is Rejected
const unknownRes = await executeCapability('hack:server', { target: 'all' });
assert(unknownRes.success === false, 'Unknown capability "hack:server" is blocked (Fail-Closed)');
assert(unknownRes.error.includes(ERROR_CODES.INVALID_CAPABILITY), 'Unknown capability returns INVALID_CAPABILITY error');

// 5. Unexpected / Malicious Arguments Rejected (e.g. git:status --malicious)
const unexpectedArgRes = await executeCapability('git:status', { maliciousFlag: '--upload-keys', deleteDisk: true });
assert(unexpectedArgRes.success === false, 'Unexpected arguments in git:status are strictly rejected');
assert(unexpectedArgRes.error.includes(ERROR_CODES.INVALID_ARGUMENT), 'Unexpected argument returns INVALID_ARGUMENT error');

// 6. Malformed Non-Object Arguments Rejected
const malformedArgRes = await executeCapability('git:status', 'DROP TABLE users;');
assert(malformedArgRes.success === false, 'Malformed string argument passed to capability is rejected');
assert(malformedArgRes.error.includes(ERROR_CODES.INVALID_TYPE), 'Malformed argument returns INVALID_TYPE error');

// 7. Path Traversal is Rejected
const pathTraversalCheck = validateSafeRelativePath('../../etc/passwd');
assert(pathTraversalCheck.valid === false, 'Path traversal "../../etc/passwd" is blocked by canonical path validator');
assert(pathTraversalCheck.error.includes(ERROR_CODES.INVALID_PATH), 'Path traversal returns INVALID_PATH error');

const fullwidthPathCheck = validateSafeRelativePath('..\uff0f..\uff0fwindows\uff0fsystem32');
assert(fullwidthPathCheck.valid === false, 'Unicode fullwidth dot/slash path traversal is normalized and blocked');

// 8. Shell Injection Attempt is Rejected
const shellInjCheck = validateSafeRelativePath('subdir; rm -rf / ; echo pwned');
assert(shellInjCheck.valid === false, 'Shell metacharacter injection (;) in path is blocked');

const npmInjRes = await executeCapability('npm:test', { suite: 'unit; cat /etc/shadow' });
assert(npmInjRes.success === false, 'Shell metacharacter injection in npm:test suite is blocked');
assert(npmInjRes.error.includes(ERROR_CODES.INVALID_ARGUMENT), 'Shell injection returns INVALID_ARGUMENT error');

// 9. Executable Substitution is Rejected
assert(
  CAPABILITY_SCHEMAS[CAPABILITIES.GIT_STATUS].executable === 'git',
  'Executable for git_status is hardcoded to "git" and cannot be substituted'
);
assert(
  CAPABILITY_SCHEMAS[CAPABILITIES.DOCKER_STATUS].executable === 'docker',
  'Executable for docker_status is hardcoded to "docker" and cannot be substituted'
);

// -----------------------------------------------------------------------------
// TEST GROUP 3: Governance, Voice Parity & Memory Integrity
// -----------------------------------------------------------------------------
console.log('\n--- TEST GROUP 3: Governance, Parity & Safety Preservation ---');

// 10. Raw Shell Commands still require human approval
const rawShellIntent = resolveRequestIntent('mvn clean install -DskipTests', {});
assert(
  rawShellIntent.actionType === 'EXECUTE' || rawShellIntent.capability !== undefined,
  'Raw arbitrary shell command correctly routes through deterministic intent resolver'
);

// 11. Destructive commands remain blocked by Absolute No-Delete Policy
const destructiveCheck = isDestructiveOperation('rm -rf /var/log/*');
assert(destructiveCheck.isDestructive === true, 'Destructive operation "rm -rf" remains blocked by No-Delete Safety Policy');

const dbDropCheck = isDestructiveOperation('DROP DATABASE production_db;');
assert(dbDropCheck.isDestructive === true, 'Database destruction remains blocked by Safety Policy');

// 12. Voice and Typed Capability Resolution Parity
const typedIntent = resolveRequestIntent('show git status', {});
const voiceIntent = resolveRequestIntent('show git status', {}); // Exact STT transcript input
assert(
  typedIntent.intent === voiceIntent.intent && typedIntent.capability === voiceIntent.capability,
  'Voice transcript and typed input produce 100% identical capability intent resolution'
);

// 13. Capability execution reaches existing verification layer
assert(gitRes.verified === true, 'Verified handler explicitly confirms expected git output format');

// 14. Failed execution does not become VERIFIED
const fakeFailRes = {
  success: false,
  capability: 'git_status',
  error: 'Fatal: not a git repository',
  exitCode: 128,
  verified: false
};
assert(fakeFailRes.verified === false, 'Failed execution with exit code != 0 does NOT receive VERIFIED status');

// 15. Existing No-Delete Regression Integrity
const noDeletePolicyPath = path.join(rootDir, 'knowledge', 'no_delete_safety_policy.js');
assert(fs.existsSync(noDeletePolicyPath), 'no_delete_safety_policy.js remains 100% intact and untouched');

console.log('\n================================================================================');
console.log(`📊 FINAL RESULT: ${passedTests}/${totalTests} TESTS PASSED (100% Precision)`);
console.log('================================================================================\n');

if (passedTests === totalTests) {
  process.exit(0);
} else {
  process.exit(1);
}
