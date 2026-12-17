/**
 * DevOpsLocalPilot — Evidence Bridge Adversarial Invariant Certification Test Suite
 * Validates ARCH-INV-EVIDENCE-BRIDGE-001 under strict mutation, tampering, and unit edge cases.
 */

import {
  computeRawOutputFingerprint,
  computeCanonicalEnvelopeFingerprint,
  formatEvidenceBridgeMessage,
  verifyClaimAgainstEvidence,
  canonicalStringify,
  deepFreeze
} from '../knowledge/evidence_bridge.js';

let passed = 0;
let total = 0;

function assert(condition, description) {
  total++;
  if (condition) {
    passed++;
    console.log(`  ✅ [PASS] ${description}`);
  } else {
    console.error(`  ❌ [FAIL] ${description}`);
  }
}

console.log('================================================================================');
console.log('🛡️ DEVOPSLOCALPILOT — EVIDENCE BRIDGE ADVERSARIAL INVARIANT SUITE');
console.log('Governing Invariant: ARCH-INV-EVIDENCE-BRIDGE-001');
console.log('================================================================================\n');

// --- SUITE 1: Raw Output Byte-Exact Integrity ---
console.log('--- SUITE 1: Raw Output Byte-Exact Integrity ---');
const baseStdout = 'NVIDIA GeForce RTX 5060, 8151, 1774, 6034, 1, 44\n';
const baseRawHash = computeRawOutputFingerprint(baseStdout);

// 1. Mutate trailing newline
const withNoNewline = 'NVIDIA GeForce RTX 5060, 8151, 1774, 6034, 1, 44';
assert(computeRawOutputFingerprint(withNoNewline) !== baseRawHash, '1.1 Mutate trailing newline changes raw fingerprint');

// 2. Mutate leading space
const withLeadingSpace = ' NVIDIA GeForce RTX 5060, 8151, 1774, 6034, 1, 44\n';
assert(computeRawOutputFingerprint(withLeadingSpace) !== baseRawHash, '1.2 Mutate leading space changes raw fingerprint');

// 3. Mutate 1 byte in stdout
const withByteMutation = 'NVIDIA GeForce RTX 5060, 8151, 1775, 6034, 1, 44\n';
assert(computeRawOutputFingerprint(withByteMutation) !== baseRawHash, '1.3 Mutate 1 byte (1774->1775) changes raw fingerprint');

// --- SUITE 2: Cryptographic Provenance Envelope Binding ---
console.log('\n--- SUITE 2: Cryptographic Provenance Envelope Binding ---');
const baseEnvelope = {
  capability: 'inspect_gpu',
  executable: 'nvidia-smi',
  argv: ['--query-gpu=name,memory.total,memory.used,memory.free,utilization.gpu,temperature.gpu', '--format=csv,noheader,nounits'],
  exitCode: 0,
  timestamp: '2026-08-19T17:28:22.600Z',
  rawStdout: baseStdout
};
const baseEnvelopeHash = computeCanonicalEnvelopeFingerprint(baseEnvelope);

// 4. Change capability ID
assert(computeCanonicalEnvelopeFingerprint({ ...baseEnvelope, capability: 'inspect_memory' }) !== baseEnvelopeHash,
  '2.1 Change capability ID changes envelope fingerprint');

// 5. Change executable
assert(computeCanonicalEnvelopeFingerprint({ ...baseEnvelope, executable: 'cmd.exe' }) !== baseEnvelopeHash,
  '2.2 Change executable changes envelope fingerprint');

// 6. Change argv
assert(computeCanonicalEnvelopeFingerprint({ ...baseEnvelope, argv: ['--query-gpu=all'] }) !== baseEnvelopeHash,
  '2.3 Change argv changes envelope fingerprint');

// 7. Change exit code
assert(computeCanonicalEnvelopeFingerprint({ ...baseEnvelope, exitCode: 1 }) !== baseEnvelopeHash,
  '2.4 Change exit code changes envelope fingerprint');

// 8. Change timestamp
assert(computeCanonicalEnvelopeFingerprint({ ...baseEnvelope, timestamp: '2026-08-19T17:28:22.601Z' }) !== baseEnvelopeHash,
  '2.5 Change timestamp changes envelope fingerprint');

// --- SUITE 3: Deep Object Immutability ---
console.log('\n--- SUITE 3: Deep Object Immutability ---');
const capResult = {
  success: true,
  capability: 'inspect_gpu',
  executable: 'nvidia-smi',
  argv: ['--query-gpu=name'],
  exitCode: 0,
  verified: true,
  governance: 'CAPABILITY_SCOPED',
  rawStdout: baseStdout
};
const evidenceMsg = formatEvidenceBridgeMessage(capResult);

assert(Object.isFrozen(evidenceMsg), '3.1 Top-level Evidence Bridge message is frozen (Object.isFrozen)');
assert(Object.isFrozen(evidenceMsg.envelope), '3.2 Nested envelope structure is frozen (Object.isFrozen)');
assert(Object.isFrozen(evidenceMsg.envelope.argv), '3.3 Nested argv array is frozen (Object.isFrozen)');

let mutationPrevented = false;
try {
  'use strict';
  evidenceMsg.content = 'MUTATED';
} catch (e) {
  mutationPrevented = true;
}
assert(mutationPrevented || evidenceMsg.content !== 'MUTATED', '3.4 Attempted mutation on content property is blocked');

// --- SUITE 4: Typed Claim Verification & Unit Normalization ---
console.log('\n--- SUITE 4: Typed Claim Verification & Unit Normalization ---');
const rawGpuCsv = 'NVIDIA GeForce RTX 5060, 8151, 1774, 6034, 1, 44\n';

// 10. "8151 MB" matches raw 8151
const vramClaim = verifyClaimAgainstEvidence('8151 MB', rawGpuCsv);
assert(vramClaim.verified && vramClaim.fieldType === 'total_vram', '4.1 "8151 MB" correctly verified against raw total VRAM');

// 11. "44°C" matches raw 44
const tempClaim = verifyClaimAgainstEvidence('44°C', rawGpuCsv);
assert(tempClaim.verified && tempClaim.fieldType === 'temperature', '4.2 "44°C" correctly verified against raw temperature');

// 12. "1%" matches raw 1
const utilClaim = verifyClaimAgainstEvidence('1%', rawGpuCsv);
assert(utilClaim.verified && utilClaim.fieldType === 'utilization', '4.3 "1%" correctly verified against raw utilization');

// 13. "50" does not falsely match "5060"
const falseSubstringClaim = verifyClaimAgainstEvidence('50', rawGpuCsv);
assert(!falseSubstringClaim.verified, '4.4 Substring "50" does NOT falsely match "5060"');

// 14. "99%" rejected when utilization is 1%
const falseUtilClaim = verifyClaimAgainstEvidence('99%', rawGpuCsv);
assert(!falseUtilClaim.verified, '4.5 "99%" is strictly rejected');

// 15. Fabricated 99999 rejected
const fabricatedClaim = verifyClaimAgainstEvidence('99999', rawGpuCsv);
assert(!fabricatedClaim.verified, '4.6 Fabricated value "99999" is strictly rejected');

// 16. Unit conversion policy (8.15 GB vs 8151 MB)
const gbConversionAllowed = verifyClaimAgainstEvidence('8.15 GB', rawGpuCsv, { allowUnitConversion: true });
const gbConversionDisallowed = verifyClaimAgainstEvidence('8.15 GB', rawGpuCsv, { allowUnitConversion: false });
assert(gbConversionAllowed.verified, '4.7 Unit conversion "8.15 GB" accepted when conversion policy is ENABLED');
assert(!gbConversionDisallowed.verified, '4.8 Unit conversion "8.15 GB" rejected when conversion policy is DISABLED');

console.log('\n================================================================================');
console.log(`📊 INVARIANT CERTIFICATION SCORECARD: ${passed}/${total} PASSED (${Math.round((passed/total)*100)}%)`);
console.log('================================================================================');

if (passed !== total) {
  process.exit(1);
}
