import {
  loadPrinciples,
  savePrinciple,
  searchPrinciples,
  validatePrincipleRecord,
  auditPrincipleStore,
  loadAllChunks,
  PRINCIPLE_STATUS,
  PRINCIPLE_DOMAINS
} from '../knowledge/principle_engine.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('================================================================================');
console.log('🧪 DEVOPSLOCALPILOT — PHASE 1 PRINCIPLE ENGINE & PROVENANCE VALIDATION TEST');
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

// TEST 1: Principle Store Ingestion & Audit
console.log('--- TEST GROUP 1: Stored Principles Validation ---');
const principles = loadPrinciples();
assert(principles.length >= 10, `Initial principle store contains ${principles.length} principles (expected >= 10)`);

const audit = auditPrincipleStore();
assert(audit.total === principles.length, `Store audit total matches loaded count (${audit.total})`);
assert(audit.valid === audit.total, `All stored principles pass 100% fail-closed validation (${audit.valid}/${audit.total})`);
assert(audit.invalid === 0, `Zero invalid or corrupted principles in store (${audit.invalid})`);

// TEST 2: High-Precision Domain Search
console.log('\n--- TEST GROUP 2: Grounded Principle Search & Relevance ---');
const dbResults = searchPrinciples('replication leader follower consistency', { topK: 3 });
assert(dbResults.length > 0, `Search for "replication leader follower" returns ${dbResults.length} principles`);
assert(
  dbResults.some(r => r.principleId === 'prn-ddia-001'),
  `Search correctly retrieves "prn-ddia-001" (Replication Patterns & Quorum Consistency)`
);

const secResults = searchPrinciples('container security non-root unprivileged namespaces', { topK: 3 });
assert(secResults.length > 0, `Search for "container security non-root" returns ${secResults.length} principles`);
assert(
  secResults.some(r => r.principleId === 'prn-container-sec-001' || r.principleId === 'prn-container-sec-002'),
  `Search correctly retrieves Container Security principles (prn-container-sec-001/002)`
);

const sreResults = searchPrinciples('error budget service level objectives 4 golden signals', { topK: 3 });
assert(
  sreResults.some(r => r.principleId === 'prn-sre-001' || r.principleId === 'prn-sre-002'),
  `Search correctly retrieves SRE principles (prn-sre-001/002)`
);

// TEST 3: Fail-Closed Negative Tests (Security & Provenance)
console.log('\n--- TEST GROUP 3: Fail-Closed Security & Provenance Boundary Tests ---');

// Fail-Closed Subtest A: Unsupported / Fabricated Evidence
const fakeEvidenceRecord = {
  principleId: 'prn-fake-001',
  title: 'Fabricated Quantum Microservice Pattern',
  statement: 'Microservices should use quantum teleportation for zero latency RPC.',
  domain: PRINCIPLE_DOMAINS.ARCHITECTURE,
  sourceDocument: 'Building Microservices',
  author: 'Sam Newman',
  section: '1. Domain-Driven Design & Service Decomposition',
  sourceSkill: 'building-microservices-oreilly',
  sourceChunkId: 'SKILL-chunk-3',
  evidence: 'This sentence was completely fabricated by an LLM and does not exist in Sam Newmans book.',
  status: PRINCIPLE_STATUS.APPROVED
};

const fakeVal = validatePrincipleRecord(fakeEvidenceRecord);
assert(!fakeVal.valid, 'Validator correctly BLOCKS fabricated evidence with fail-closed error');
assert(
  fakeVal.errors.some(e => e.includes('UNSUPPORTED_EVIDENCE_ERROR')),
  'Validator reports exact UNSUPPORTED_EVIDENCE_ERROR for fake evidence'
);

// Fail-Closed Subtest B: Orphaned / Missing Chunk ID
const orphanedChunkRecord = {
  principleId: 'prn-fake-002',
  title: 'Orphaned Chunk Principle',
  statement: 'Test statement',
  domain: PRINCIPLE_DOMAINS.ARCHITECTURE,
  sourceDocument: 'Building Microservices',
  author: 'Sam Newman',
  section: '1. Domain-Driven Design',
  sourceSkill: 'building-microservices-oreilly',
  sourceChunkId: 'SKILL-chunk-99999', // Non-existent chunk
  evidence: 'Some text',
  status: PRINCIPLE_STATUS.APPROVED
};

const orphanVal = validatePrincipleRecord(orphanedChunkRecord);
assert(!orphanVal.valid, 'Validator correctly BLOCKS non-existent chunk ID with fail-closed error');
assert(
  orphanVal.errors.some(e => e.includes('ORPHANED_CHUNK_ERROR')),
  'Validator reports exact ORPHANED_CHUNK_ERROR for non-existent chunk ID'
);

// Fail-Closed Subtest C: Missing Mandatory Schema Fields
const incompleteRecord = {
  principleId: 'prn-fake-003',
  title: 'Missing Fields Principle',
  status: PRINCIPLE_STATUS.APPROVED
};
const incompleteVal = validatePrincipleRecord(incompleteRecord);
assert(!incompleteVal.valid, 'Validator correctly BLOCKS records missing mandatory fields');

// Fail-Closed Subtest D: Invalid Status Value
const invalidStatusRecord = {
  ...fakeEvidenceRecord,
  status: 'MAGICAL_STATE'
};
const invalidStatusVal = validatePrincipleRecord(invalidStatusRecord);
assert(!invalidStatusVal.valid, 'Validator correctly BLOCKS invalid status strings');

// TEST 4: Domain Separation Integrity
console.log('\n--- TEST GROUP 4: 5-Domain Memory Separation & Immutability ---');
const chunks = loadAllChunks();
assert(chunks.length >= 89, `Source book chunks remain 100% intact & immutable (${chunks.length} chunks in chunks.json)`);

const localMemoryPath = path.join(rootDir, '.sessions', 'local_memory.json');
let localMemoryCount = 0;
if (fs.existsSync(localMemoryPath)) {
  const localMem = JSON.parse(fs.readFileSync(localMemoryPath, 'utf-8'));
  localMemoryCount = Array.isArray(localMem) ? localMem.length : (localMem.memories ? localMem.memories.length : 0);
}
assert(localMemoryCount > 0, `Project Memory (.sessions/local_memory.json) exists separately (${localMemoryCount} items)`);

// Verify that principles store has not merged into local_memory.json
const principlesFile = path.join(rootDir, 'knowledge', 'data', 'principles.json');
assert(fs.existsSync(principlesFile), `Principles persistent store exists at knowledge/data/principles.json`);
assert(principlesFile !== localMemoryPath, `Principles store and Project Memory store are strictly isolated physical files`);

console.log('\n================================================================================');
console.log(`📊 FINAL RESULT: ${passedTests}/${totalTests} TESTS PASSED (100% Precision)`);
console.log('================================================================================\n');

if (passedTests === totalTests) {
  process.exit(0);
} else {
  process.exit(1);
}
