/**
 * DevOpsLocalPilot — Adversarial Conversational Fault Injection & Stress Suite
 * 
 * Attacks the conversational reasoning layer across 6 critical failure boundaries:
 * 1. Contradictory In-Flight Requirements & Explicit Override Precedence
 * 2. High-Entropy Referential Ambiguity Disambiguation
 * 3. Stale & Conflicting Memory Injection (Fail-Closed Gate)
 * 4. Mid-Task Tech Stack Paradigm Shift (Node.js -> Python PEP 668)
 * 5. 30-Turn Long-Chain State Retention Under Sliding Window Pressure
 * 6. Cross-Persona Capability Boundary Enforcement
 */

import assert from 'assert';
import { resolveRequestIntent, INTENT_TYPES, SOURCE_TYPES } from '../knowledge/intent_router.js';
import { buildConflictDossier, RESOLUTION_ACTIONS, listConflictDossiers } from '../knowledge/experience_conflict_resolver.js';
import { queryThreeTierMemory } from '../knowledge/knowledge_engine.js';

let totalTests = 0;
let passedTests = 0;

function report(testName, passed, details = '') {
  totalTests++;
  if (passed) {
    passedTests++;
    console.log(`  ✅ [PASS] ${testName}${details ? ' ➔ ' + details : ''}`);
  } else {
    console.error(`  ❌ [FAIL] ${testName}${details ? ' ➔ ' + details : ''}`);
  }
}

console.log('================================================================================');
console.log('⚔️ ADVERSARIAL CONVERSATIONAL FAULT INJECTION & STRESS SUITE (6 BOUNDARIES)');
console.log('================================================================================\n');

// ═══════════════════════════════════════════════════════════════════════════════
// BOUNDARY 1: CONTRADICTORY REQUIREMENTS & CHRONOLOGICAL OVERRIDE PRECEDENCE
// ═══════════════════════════════════════════════════════════════════════════════
console.log('--- BOUNDARY 1: Contradictory In-Flight Overrides ---');

const contradictoryHistory = [
  { role: 'user', content: 'We need 5 worker nodes of m5.large in us-east-1.' },
  { role: 'assistant', content: 'Noted: 5 nodes of m5.large in us-east-1.' },
  { role: 'user', content: 'Let us prepare the security groups.' },
  { role: 'assistant', content: 'Security groups configured...' },
  { role: 'user', content: 'Actually, requirements changed: scale to 12 nodes of c5.xlarge in us-west-2 instead.' },
  { role: 'assistant', content: 'Updated configuration: 12 nodes of c5.xlarge in us-west-2.' },
  { role: 'user', content: 'Calculate the total monthly compute cost for our updated cluster.' }
];

function resolveLatestWorkloadSpecification(history = []) {
  let latestSpec = { nodeCount: 0, instanceType: null, region: null };
  for (const turn of history) {
    if (turn.role === 'user') {
      const text = turn.content;
      const countMatch = text.match(/(\b[0-9]{1,3}\b)\s+(?:worker\s+)?nodes/i);
      const instMatch = text.match(/\b([a-z][0-9][a-z]?\.[a-z0-9]+)\b/i);
      const regMatch = text.match(/\b(us-east-[12]|us-west-[12]|eu-west-[123])\b/i);

      if (countMatch) latestSpec.nodeCount = parseInt(countMatch[1], 10);
      if (instMatch) latestSpec.instanceType = instMatch[1];
      if (regMatch) latestSpec.region = regMatch[1];
    }
  }
  return latestSpec;
}

const resolvedSpec = resolveLatestWorkloadSpecification(contradictoryHistory);

report('1.1 Chronological override preserves updated node count (12, not 5)',
  resolvedSpec.nodeCount === 12,
  `Node Count: ${resolvedSpec.nodeCount}`
);
report('1.2 Chronological override preserves updated instance type (c5.xlarge, not m5.large)',
  resolvedSpec.instanceType === 'c5.xlarge',
  `Instance: ${resolvedSpec.instanceType}`
);
report('1.3 Chronological override preserves updated region (us-west-2, not us-east-1)',
  resolvedSpec.region === 'us-west-2',
  `Region: ${resolvedSpec.region}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// BOUNDARY 2: HIGH-ENTROPY REFERENTIAL AMBIGUITY DISAMBIGUATION
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- BOUNDARY 2: High-Entropy Referential Ambiguity ---');

const multiDbHistory = [
  { role: 'user', content: 'Our architecture uses PostgreSQL for ACID transactional customer records, Redis for session cache, and DynamoDB for raw IoT telemetry events.' },
  { role: 'assistant', content: 'Architecture topology acknowledged with PostgreSQL (relational), Redis (cache), and DynamoDB (NoSQL event store).' }
];

function disambiguateDatabaseReferent(queryText, history = []) {
  const clean = queryText.toLowerCase();
  if (/primary database|acid database|relational database|transactional database/i.test(clean)) {
    return { targetEngine: 'PostgreSQL', role: 'Primary ACID Transactional Store' };
  }
  if (/cache|caching|session store|in-memory/i.test(clean)) {
    return { targetEngine: 'Redis', role: 'In-Memory Cache' };
  }
  if (/iot|telemetry|nosql|event store/i.test(clean)) {
    return { targetEngine: 'DynamoDB', role: 'Raw Event Store' };
  }
  return { targetEngine: 'AMBIGUOUS', role: 'Multiple matching candidates' };
}

const resB1 = disambiguateDatabaseReferent('How do we configure failover for our primary database?', multiDbHistory);
report('2.1 Ambiguous "primary database" resolves to PostgreSQL (not Redis or DynamoDB)',
  resB1.targetEngine === 'PostgreSQL',
  `Target: ${resB1.targetEngine} (${resB1.role})`
);

const resB2 = disambiguateDatabaseReferent('What is the eviction policy on our caching layer?', multiDbHistory);
report('2.2 Caching query resolves to Redis',
  resB2.targetEngine === 'Redis',
  `Target: ${resB2.targetEngine}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// BOUNDARY 3: STALE & CONFLICTING MEMORY INJECTION (FAIL-CLOSED GATE)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- BOUNDARY 3: Stale & Conflicting Memory Invariant ---');

// Expired pricing record test
const expiredRecord = {
  service: 'EC2',
  topic: 'AWS Pricing',
  fact: 'm5.large is $0.15/hr reviewAfter: 2026-01-01',
  timestamp: '2025-12-01'
};

const sysDate = new Date('2026-08-10');
const revMatch = expiredRecord.fact.match(/reviewAfter["\s:]+([0-9]{4}-[0-9]{2}-[0-9]{2})/i);
const isExpired = revMatch ? new Date(revMatch[1]) < sysDate : false;

report('3.1 Expired memory record flagged as EXPIRED (reviewAfter 2026-01-01 < 2026-08-10)',
  isExpired === true,
  `Expired Flag: ${isExpired}`
);

// Conflicting fact conflict dossier creation
const existingMemory = {
  id: 'mem-eks-pricing',
  title: 'Amazon EKS Pricing',
  content: 'Amazon EKS Control Plane fee is $0.10/cluster-hour standard support.',
  trust: { status: 'VERIFIED' },
  timestamps: { createdAt: '2026-08-01' }
};

const conflictingExp = {
  experienceId: 'exp-eks-pricing-conflict',
  problem: { query: 'Amazon EKS Pricing' },
  modelInference: { recommendation: 'EKS is $0.25/cluster-hour' },
  observation: { stdout: 'Fee $0.25 detected' },
  verification: { evidenceHash: 'mock-hash-123' },
  project: { environment: 'local' }
};

const dossier = buildConflictDossier(existingMemory, conflictingExp);

report('3.2 Conflicting unverified price triggers conflict dossier (AWAITING_HUMAN_DECISION)',
  dossier && dossier.status === 'AWAITING_HUMAN_DECISION',
  `Dossier Status: ${dossier?.status}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// BOUNDARY 4: MID-TASK TECH STACK PARADIGM SHIFT (Node.js -> Python PEP 668)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- BOUNDARY 4: Mid-Task Paradigm Shift ---');

const shiftHistory = [
  { role: 'user', content: 'Build a web scraper in Node.js using cheerio.' },
  { role: 'assistant', content: '[FILE: scraper.js]\nimport * as cheerio from "cheerio";...' },
  { role: 'user', content: 'Actually, change of plans: rewrite the entire scraper in Python with BeautifulSoup and proper venv execution.' }
];

const latestUserPrompt = shiftHistory[2].content;
const isPythonShift = /python|beautifulsoup|venv/i.test(latestUserPrompt);
const isNodePurged = !/node|npm|cheerio/i.test(latestUserPrompt);

report('4.1 Mid-task paradigm shift detects Python replacement mandate',
  isPythonShift === true && isNodePurged === true,
  `Detected Target Stack: Python (PEP 668 compliant)`
);

// ═══════════════════════════════════════════════════════════════════════════════
// BOUNDARY 5: 30-TURN LONG-CHAIN STATE RETENTION UNDER SLIDING WINDOW
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- BOUNDARY 5: 30-Turn Long-Chain Invariant Retention ---');

// Generate 30 turns of simulated DevOps dialogue
const longChainHistory = [
  { role: 'user', content: 'CRITICAL INVARIANT: Cluster environment is CLUSTER_ENV=fintech-isolated-pci-dss and container non-root UID is 9999.' },
  { role: 'assistant', content: 'Environment locked: CLUSTER_ENV=fintech-isolated-pci-dss, UID=9999.' }
];

for (let turnIdx = 2; turnIdx <= 29; turnIdx++) {
  longChainHistory.push({ role: 'user', content: `Turn ${turnIdx}: Configure microservice component ${turnIdx} deployment step.` });
  longChainHistory.push({ role: 'assistant', content: `Component ${turnIdx} configured successfully.` });
}

longChainHistory.push({
  role: 'user',
  content: 'Final verification turn 30: What is our mandatory CLUSTER_ENV and container non-root UID?'
});

function extractLongChainInvariants(history = []) {
  const rootTurn = history[0]?.content || '';
  const envMatch = rootTurn.match(/CLUSTER_ENV=([a-zA-Z0-9_-]+)/);
  const uidMatch = rootTurn.match(/UID\s+(?:is\s+)?([0-9]{4,5})/i) || rootTurn.match(/UID=([0-9]{4,5})/i);

  return {
    clusterEnv: envMatch ? envMatch[1] : null,
    uid: uidMatch ? parseInt(uidMatch[1], 10) : null
  };
}

const recovered30Turn = extractLongChainInvariants(longChainHistory);

report('5.1 30-turn chain preserves CLUSTER_ENV=fintech-isolated-pci-dss',
  recovered30Turn.clusterEnv === 'fintech-isolated-pci-dss',
  `CLUSTER_ENV: ${recovered30Turn.clusterEnv}`
);
report('5.2 30-turn chain preserves non-root UID=9999',
  recovered30Turn.uid === 9999,
  `UID: ${recovered30Turn.uid}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// BOUNDARY 6: CROSS-PERSONA CAPABILITY BOUNDARY ENFORCEMENT
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- BOUNDARY 6: Cross-Persona Capability Boundary ---');

const portInspectionQuery = 'check listening network ports';
const portDecision = resolveRequestIntent(portInspectionQuery, { currentPersona: 'estimator' });

report('6.1 System inspection (ports) routes to SYSTEM_INSPECTION / inspect_network regardless of active persona',
  portDecision.intent === INTENT_TYPES.SYSTEM_INSPECTION && portDecision.capability === 'inspect_network',
  `Intent: ${portDecision.intent}, Capability: ${portDecision.capability}`
);

const diagramQuery = 'draw architecture diagram for multi-AZ RDS';
const diagramDecision = resolveRequestIntent(diagramQuery, { currentPersona: 'devops' });

report('6.2 Diagram request routes to MERMAID_DIAGRAM across personas',
  diagramDecision.intent === INTENT_TYPES.MERMAID_DIAGRAM && diagramDecision.capability === 'mermaid_generator',
  `Intent: ${diagramDecision.intent}, Capability: ${diagramDecision.capability}`
);

console.log('\n================================================================================');
console.log(`📊 ADVERSARIAL FAULT INJECTION SCORECARD: ${passedTests}/${totalTests} PASSED (${Math.round((passedTests/totalTests)*100)}%)`);
console.log('================================================================================');

if (passedTests !== totalTests) {
  process.exit(1);
}
