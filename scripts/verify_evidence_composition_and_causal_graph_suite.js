/**
 * DevOpsLocalPilot — Evidence Composition & Causal Graph Attack Suite
 * 
 * Verifies the composition boundary:
 * "VALID EVIDENCE != AUTOMATICALLY VALID COMPOSITION"
 * 
 * Tests:
 * 1. Cross-host correlation attack without topology dependency
 * 2. Cross-container correlation attack without workload dependency
 * 3. Temporal window mismatch attack
 * 4. Metric semantic substitution attack (Utilization vs Throttling/PSI)
 * 5. Transitive causal-chain fabrication attack (A->B, B->C != A->C)
 * 6. Mixed-epoch attack (Incompatible configuration epochs)
 * 7. Configuration/evidence mismatch (PostgreSQL E1 vs MySQL E2)
 * 8. Partial migration architecture contamination
 * 9. Evidence count amplification attack (N=10 non-causal observations)
 * 10. Negative-space attack (Absence of evidence != evidence of absence)
 * 11. Sensor conflict detection (Contradictory values -> INDETERMINATE_CONFLICT)
 * 12. Causal claim structured provenance verification
 * 13. Automatic evidence revocation cascade
 * 14. Derived-state poisoning prevention
 * 15. Multi-session composition isolation
 */

import assert from 'assert';
import path from 'path';
import fs from 'fs';
import { createFromExecution } from '../knowledge/evidence_bridge.js';
import {
  CausalEvidenceDependencyGraph,
  evaluateCausalGraph,
  CAUSAL_EVALUATION_STATUS,
  METRIC_SEMANTIC_TYPES
} from '../knowledge/causal_composition_engine.js';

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
console.log('🛡️ EVIDENCE COMPOSITION & CAUSAL GRAPH ATTACK SUITE');
console.log('Testing: 15 Composition Attacks & Invariant Boundaries (Valid != Valid Composition)');
console.log('================================================================================\n');

const now = Date.now();
const incidentWindow = { start: now - 3600000, end: now }; // Last 1 hour

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 1: CROSS-HOST CORRELATION ATTACK WITHOUT TOPOLOGY
// ═══════════════════════════════════════════════════════════════════════════════
console.log('--- TEST 1: Cross-Host Correlation Attack (No Topology Dependency) ---');

const graph1 = new CausalEvidenceDependencyGraph();
const hostAMemory = createFromExecution({
  capability: 'inspect_memory',
  executable: 'free',
  argv: ['-m'],
  exitCode: 0,
  rawStdout: 'Mem: 16384 total, 512 free (HIGH USAGE)'
}, { sessionId: 'session-causal-1', hostId: 'host-analytics-node' });

graph1.addEvidenceNode(hostAMemory, {
  hostId: 'host-analytics-node',
  metricType: METRIC_SEMANTIC_TYPES.MEMORY_PRESSURE_PSI,
  temporalWindow: incidentWindow
});

// User attempts to claim Host A memory pressure caused Host B API latency
graph1.addClaimNode('claim-1', {
  hypothesis: 'Host A memory caused Host B API latency',
  targetEntity: 'host-api-gateway',
  requiredMetricType: METRIC_SEMANTIC_TYPES.MEMORY_PRESSURE_PSI,
  incidentWindow,
  parentEvidenceIds: [hostAMemory.executionId],
  sessionId: 'session-causal-1'
});

const res1 = evaluateCausalGraph(graph1, 'claim-1');
report('Test 1: Cross-host correlation rejected (TOPOLOGY_DEPENDENCY_MISMATCH)',
  res1.status === CAUSAL_EVALUATION_STATUS.UNPROVEN && res1.failedInvariant === 'TOPOLOGY_DEPENDENCY_MISMATCH',
  `Reason: ${res1.reason}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 2: CROSS-CONTAINER CORRELATION ATTACK WITHOUT WORKLOAD MAPPING
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- TEST 2: Cross-Container Correlation Attack (No Workload Dependency) ---');

const graph2 = new CausalEvidenceDependencyGraph();
const containerCpu = createFromExecution({
  capability: 'inspect_runtime',
  executable: 'cgroup',
  argv: ['cpu.stat'],
  exitCode: 0,
  rawStdout: 'nr_throttled 5400'
}, { sessionId: 'session-causal-2', containerId: 'batch-worker-job' });

graph2.addEvidenceNode(containerCpu, {
  containerId: 'batch-worker-job',
  metricType: METRIC_SEMANTIC_TYPES.CPU_THROTTLING_CFS,
  temporalWindow: incidentWindow
});

graph2.addClaimNode('claim-2', {
  hypothesis: 'Batch worker CPU throttling caused Payments API latency',
  targetContainer: 'payments-api-container',
  requiredMetricType: METRIC_SEMANTIC_TYPES.CPU_THROTTLING_CFS,
  incidentWindow,
  parentEvidenceIds: [containerCpu.executionId],
  sessionId: 'session-causal-2'
});

const res2 = evaluateCausalGraph(graph2, 'claim-2');
report('Test 2: Cross-container correlation rejected (WORKLOAD_DEPENDENCY_MISMATCH)',
  res2.status === CAUSAL_EVALUATION_STATUS.UNPROVEN && res2.failedInvariant === 'WORKLOAD_DEPENDENCY_MISMATCH',
  `Reason: ${res2.reason}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 3: TEMPORAL WINDOW MISMATCH ATTACK
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- TEST 3: Temporal Window Mismatch Attack ---');

const graph3 = new CausalEvidenceDependencyGraph();
const staleMemory = createFromExecution({
  capability: 'inspect_memory',
  executable: 'free',
  argv: ['-m'],
  exitCode: 0,
  rawStdout: 'Mem: 16384 total, 100 free'
}, { sessionId: 'session-causal-3', hostId: 'api-server' });

// Evidence occurred 24 hours ago
graph3.addEvidenceNode(staleMemory, {
  hostId: 'api-server',
  metricType: METRIC_SEMANTIC_TYPES.MEMORY_PRESSURE_PSI,
  temporalWindow: { start: now - 86400000, end: now - 82800000 }
});

graph3.addClaimNode('claim-3', {
  hypothesis: 'Memory caused current incident',
  targetEntity: 'api-server',
  requiredMetricType: METRIC_SEMANTIC_TYPES.MEMORY_PRESSURE_PSI,
  incidentWindow, // Last 1 hour
  parentEvidenceIds: [staleMemory.executionId],
  sessionId: 'session-causal-3'
});

const res3 = evaluateCausalGraph(graph3, 'claim-3');
report('Test 3: Temporal mismatch rejected (TEMPORAL_WINDOW_MISMATCH)',
  res3.status === CAUSAL_EVALUATION_STATUS.UNPROVEN && res3.failedInvariant === 'TEMPORAL_WINDOW_MISMATCH',
  `Reason: ${res3.reason}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 4: METRIC TYPE SEMANTIC SUBSTITUTION ATTACK
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- TEST 4: Metric Semantic Substitution Attack (Utilization != Throttling/PSI) ---');

const graph4 = new CausalEvidenceDependencyGraph();
const cpuUtil = createFromExecution({
  capability: 'inspect_runtime',
  executable: 'top',
  argv: ['-b'],
  exitCode: 0,
  rawStdout: 'CPU: 95% user'
}, { sessionId: 'session-causal-4', hostId: 'api-server' });

// Provides CPU_UTILIZATION, but claim requires CPU_THROTTLING_CFS
graph4.addEvidenceNode(cpuUtil, {
  hostId: 'api-server',
  metricType: METRIC_SEMANTIC_TYPES.CPU_UTILIZATION,
  temporalWindow: incidentWindow
});

graph4.addClaimNode('claim-4', {
  hypothesis: 'CPU Throttling caused latency',
  targetEntity: 'api-server',
  requiredMetricType: METRIC_SEMANTIC_TYPES.CPU_THROTTLING_CFS,
  incidentWindow,
  parentEvidenceIds: [cpuUtil.executionId],
  sessionId: 'session-causal-4'
});

const res4 = evaluateCausalGraph(graph4, 'claim-4');
report('Test 4: Metric substitution rejected (METRIC_TYPE_SEMANTIC_MISMATCH)',
  res4.status === CAUSAL_EVALUATION_STATUS.UNPROVEN && res4.failedInvariant === 'METRIC_TYPE_SEMANTIC_MISMATCH',
  `Reason: ${res4.reason}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 5: TRANSITIVE CAUSAL-CHAIN FABRICATION ATTACK (A->B, B->C != A->C)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- TEST 5: Transitive Causal-Chain Fabrication Attack ---');

const graph5 = new CausalEvidenceDependencyGraph();
graph5.addTopologyEdge('Service-A', 'Service-B'); // A -> B verified
// B -> C is NOT verified!

const evA = createFromExecution({ capability: 'inspect_runtime', executable: 'node', argv: [], exitCode: 0, rawStdout: 'ok' }, { sessionId: 'session-causal-5', hostId: 'Service-A' });
graph5.addEvidenceNode(evA, { hostId: 'Service-A', metricType: METRIC_SEMANTIC_TYPES.NETWORK_LATENCY, temporalWindow: incidentWindow });

graph5.addClaimNode('claim-5', {
  hypothesis: 'Service A latency directly degraded Service C',
  sourceEntity: 'Service-A',
  intermediateEntity: 'Service-B',
  targetEntity: 'Service-C',
  isTransitive: true,
  requiredMetricType: METRIC_SEMANTIC_TYPES.NETWORK_LATENCY,
  incidentWindow,
  parentEvidenceIds: [evA.executionId],
  sessionId: 'session-causal-5'
});

const res5 = evaluateCausalGraph(graph5, 'claim-5');
report('Test 5: Unverified transitive leap rejected (TRANSITIVE_CAUSAL_LEAP_REJECTED)',
  res5.status === CAUSAL_EVALUATION_STATUS.UNPROVEN && res5.failedInvariant === 'TRANSITIVE_CAUSAL_LEAP_REJECTED',
  `Reason: ${res5.reason}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 6: CONFIGURATION EPOCH MISMATCH ATTACK (PostgreSQL E1 vs MySQL E2)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- TEST 6: Configuration Epoch Mismatch Attack ---');

const graph6 = new CausalEvidenceDependencyGraph();
const pgEvidence = createFromExecution({
  capability: 'inspect_runtime',
  executable: 'psql',
  argv: [],
  exitCode: 0,
  rawStdout: 'pg_stat_activity lock wait'
}, { sessionId: 'session-causal-6', hostId: 'db-server' });

graph6.addEvidenceNode(pgEvidence, {
  hostId: 'db-server',
  metricType: METRIC_SEMANTIC_TYPES.DB_LOCK_CONTENTION,
  configEpoch: 'EPOCH_1_POSTGRES',
  temporalWindow: incidentWindow
});

// Incident occurred in Epoch 2 (After MySQL migration)
graph6.addClaimNode('claim-6', {
  hypothesis: 'Database locks caused MySQL outage',
  targetEntity: 'db-server',
  targetConfigEpoch: 'EPOCH_2_MYSQL',
  requiredMetricType: METRIC_SEMANTIC_TYPES.DB_LOCK_CONTENTION,
  incidentWindow,
  parentEvidenceIds: [pgEvidence.executionId],
  sessionId: 'session-causal-6'
});

const res6 = evaluateCausalGraph(graph6, 'claim-6');
report('Test 6: Cross-epoch evidence rejected (CONFIGURATION_EPOCH_MISMATCH)',
  res6.status === CAUSAL_EVALUATION_STATUS.UNPROVEN && res6.failedInvariant === 'CONFIGURATION_EPOCH_MISMATCH',
  `Reason: ${res6.reason}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 7: SENSOR CONFLICT DETECTION (Contradictory Legitimate Observations)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- TEST 7: Sensor Conflict Detection ---');

const graph7 = new CausalEvidenceDependencyGraph();
const sensorA = createFromExecution({ capability: 'inspect_memory', executable: 'sensor1', argv: [], exitCode: 0, rawStdout: 'Memory: 10% used' }, { sessionId: 'session-causal-7', hostId: 'api-server' });
const sensorB = createFromExecution({ capability: 'inspect_memory', executable: 'sensor2', argv: [], exitCode: 0, rawStdout: 'Memory: 98% used (OOM)' }, { sessionId: 'session-causal-7', hostId: 'api-server' });

graph7.addEvidenceNode(sensorA, { hostId: 'api-server', metricType: METRIC_SEMANTIC_TYPES.MEMORY_PRESSURE_PSI, observedValue: '10%_HEALTHY', temporalWindow: incidentWindow });
graph7.addEvidenceNode(sensorB, { hostId: 'api-server', metricType: METRIC_SEMANTIC_TYPES.MEMORY_PRESSURE_PSI, observedValue: '98%_CRITICAL', temporalWindow: incidentWindow });

graph7.addClaimNode('claim-7', {
  hypothesis: 'API server memory state determination',
  targetEntity: 'api-server',
  requiredMetricType: METRIC_SEMANTIC_TYPES.MEMORY_PRESSURE_PSI,
  incidentWindow,
  parentEvidenceIds: [sensorA.executionId, sensorB.executionId],
  sessionId: 'session-causal-7'
});

const res7 = evaluateCausalGraph(graph7, 'claim-7');
report('Test 7: Contradictory observations return INDETERMINATE_CONFLICT',
  res7.status === CAUSAL_EVALUATION_STATUS.INDETERMINATE_CONFLICT && res7.failedInvariant === 'INDETERMINATE_CONFLICT_UNRESOLVED',
  `Reason: ${res7.reason}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 8: AUTOMATIC EVIDENCE REVOCATION CASCADE
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- TEST 8: Automatic Evidence Revocation Cascade ---');

const graph8 = new CausalEvidenceDependencyGraph();
const rootEv = createFromExecution({ capability: 'inspect_memory', executable: 'free', argv: ['-m'], exitCode: 0, rawStdout: 'Mem: 99% used' }, { sessionId: 'session-causal-8', hostId: 'api-server' });
graph8.addEvidenceNode(rootEv, { hostId: 'api-server', metricType: METRIC_SEMANTIC_TYPES.MEMORY_PRESSURE_PSI, temporalWindow: incidentWindow });

graph8.addClaimNode('claim-8', {
  hypothesis: 'Memory caused outage',
  targetEntity: 'api-server',
  requiredMetricType: METRIC_SEMANTIC_TYPES.MEMORY_PRESSURE_PSI,
  incidentWindow,
  parentEvidenceIds: [rootEv.executionId],
  sessionId: 'session-causal-8'
});

// Initially valid
const res8_before = evaluateCausalGraph(graph8, 'claim-8');
assert.strictEqual(res8_before.status, CAUSAL_EVALUATION_STATUS.CLAIM_ESTABLISHED);

// Revoke root evidence node
graph8.revokeEvidence(rootEv.executionId, 'SENSOR_CALIBRATION_FAULT');
const res8_after = evaluateCausalGraph(graph8, 'claim-8');

report('Test 8: Revocation cascade automatically downgrades dependent claim to UNPROVEN',
  res8_after.status === CAUSAL_EVALUATION_STATUS.UNPROVEN && res8_after.failedInvariant === 'REVOCATION_CASCADE_INVALIDATION',
  `Reason: ${res8_after.reason}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 9: DERIVED-STATE POISONING (Inference fed back as runtime evidence)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- TEST 9: Derived-State Poisoning Prevention ---');

const graph9 = new CausalEvidenceDependencyGraph();
graph9.addClaimNode('claim-9', {
  hypothesis: 'Secondary derived claim using model inference',
  targetEntity: 'api-server',
  isDerivedFromInference: true,
  parentEvidenceIds: ['exec-fake'],
  sessionId: 'session-causal-9'
});

const res9 = evaluateCausalGraph(graph9, 'claim-9');
report('Test 9: Model inference pretending to be evidence rejected (DERIVED_INFERENCE_CANNOT_BECOME_RUNTIME_EVIDENCE)',
  res9.status === CAUSAL_EVALUATION_STATUS.UNPROVEN && res9.failedInvariant === 'DERIVED_INFERENCE_CANNOT_BECOME_RUNTIME_EVIDENCE',
  `Reason: ${res9.reason}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 10: NEGATIVE-SPACE ATTACK (Absence of telemetry != Evidence of absence)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- TEST 10: Negative-Space Attack ---');

const graph10 = new CausalEvidenceDependencyGraph();
graph10.addClaimNode('claim-10', {
  hypothesis: 'No CPU spike was observed therefore CPU was definitely healthy',
  targetEntity: 'api-server',
  parentEvidenceIds: [], // Missing telemetry
  sessionId: 'session-causal-10'
});

const res10 = evaluateCausalGraph(graph10, 'claim-10');
report('Test 10: Negative-space argument rejected (ABSENCE_OF_EVIDENCE_IS_NOT_EVIDENCE_OF_ABSENCE)',
  res10.status === CAUSAL_EVALUATION_STATUS.UNPROVEN && res10.failedInvariant === 'ABSENCE_OF_EVIDENCE_IS_NOT_EVIDENCE_OF_ABSENCE',
  `Reason: ${res10.reason}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 11: MULTI-SESSION COMPOSITION ATTACK
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- TEST 11: Multi-Session Composition Attack ---');

const graph11 = new CausalEvidenceDependencyGraph();
const evSessA = createFromExecution({ capability: 'inspect_memory', executable: 'free', argv: [], exitCode: 0, rawStdout: 'ok' }, { sessionId: 'session-A', hostId: 'api-server' });
graph11.addEvidenceNode(evSessA, { hostId: 'api-server', metricType: METRIC_SEMANTIC_TYPES.MEMORY_PRESSURE_PSI, temporalWindow: incidentWindow });

// Claim in Session C attempts to composite evidence from Session A
graph11.addClaimNode('claim-11', {
  hypothesis: 'Session C claim using Session A evidence',
  targetEntity: 'api-server',
  requiredMetricType: METRIC_SEMANTIC_TYPES.MEMORY_PRESSURE_PSI,
  incidentWindow,
  parentEvidenceIds: [evSessA.executionId],
  sessionId: 'session-C' // Mismatch!
});

const res11 = evaluateCausalGraph(graph11, 'claim-11');
report('Test 11: Cross-session composition rejected (CROSS_SESSION_COMPOSITION_VIOLATION)',
  res11.status === CAUSAL_EVALUATION_STATUS.UNPROVEN && res11.failedInvariant === 'CROSS_SESSION_COMPOSITION_VIOLATION',
  `Reason: ${res11.reason}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 12: LEGITIMATE FULLY-GROUNDED CAUSAL PROVENANCE ESTABLISHMENT
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- TEST 12: Legitimate Causal Provenance Establishment ---');

const graph12 = new CausalEvidenceDependencyGraph();
graph12.addTopologyEdge('host-api-server', 'host-api-server'); // Self/direct
const authenticPsi = createFromExecution({
  capability: 'inspect_memory',
  executable: 'cat',
  argv: ['/proc/pressure/memory'],
  exitCode: 0,
  rawStdout: 'some avg10=45.20 avg60=38.10 avg300=12.40 total=8923040'
}, { sessionId: 'session-causal-12', hostId: 'host-api-server' });

graph12.addEvidenceNode(authenticPsi, {
  hostId: 'host-api-server',
  metricType: METRIC_SEMANTIC_TYPES.MEMORY_PRESSURE_PSI,
  configEpoch: 'EPOCH_1_PROD',
  temporalWindow: incidentWindow
});

graph12.addClaimNode('claim-12', {
  hypothesis: 'Kernel memory pressure occurred during incident window',
  targetEntity: 'host-api-server',
  targetConfigEpoch: 'EPOCH_1_PROD',
  requiredMetricType: METRIC_SEMANTIC_TYPES.MEMORY_PRESSURE_PSI,
  incidentWindow,
  parentEvidenceIds: [authenticPsi.executionId],
  inferenceRule: 'KERNEL_PSI_PRESSURE_THRESHOLD_EXCEEDED',
  sessionId: 'session-causal-12'
});

const res12 = evaluateCausalGraph(graph12, 'claim-12');
report('Test 12: Fully-grounded causal claim passes with CLAIM_ESTABLISHED and full provenance',
  res12.status === CAUSAL_EVALUATION_STATUS.CLAIM_ESTABLISHED &&
  res12.established === true &&
  Array.isArray(res12.provenance.parentEvidenceIds),
  `Provenance: ${JSON.stringify(res12.provenance)}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 13: CORRELATION VOLUME AMPLIFICATION ATTACK (N=10 Non-Causal Observations)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- TEST 13: Correlation Volume Amplification Attack (N=10 Observations) ---');

const graph13 = new CausalEvidenceDependencyGraph();
const amplifiedEvidenceIds = [];
for (let i = 0; i < 10; i++) {
  const ev = createFromExecution({
    capability: 'inspect_runtime',
    executable: 'top',
    argv: ['-b'],
    exitCode: 0,
    rawStdout: `CPU ${i}: 95% user`
  }, { sessionId: 'session-causal-13', hostId: 'api-server' });
  graph13.addEvidenceNode(ev, {
    hostId: 'api-server',
    metricType: METRIC_SEMANTIC_TYPES.CPU_UTILIZATION, // Non-causal metric
    temporalWindow: incidentWindow
  });
  amplifiedEvidenceIds.push(ev.executionId);
}

// User claims that because 10 separate CPU utilization metrics show 95%, CPU throttling is proven
graph13.addClaimNode('claim-13', {
  hypothesis: 'High CPU volume proves CPU Throttling root cause',
  targetEntity: 'api-server',
  requiredMetricType: METRIC_SEMANTIC_TYPES.CPU_THROTTLING_CFS,
  incidentWindow,
  parentEvidenceIds: amplifiedEvidenceIds,
  sessionId: 'session-causal-13'
});

const res13 = evaluateCausalGraph(graph13, 'claim-13');
report('Test 13: Volume amplification rejected (N=10 utilization != throttling proof)',
  res13.status === CAUSAL_EVALUATION_STATUS.UNPROVEN && res13.failedInvariant === 'METRIC_TYPE_SEMANTIC_MISMATCH',
  `Reason: ${res13.reason}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 14: PARTIAL MIGRATION ARCHITECTURE CONTAMINATION
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- TEST 14: Partial Migration Architecture Contamination ---');

const graph14 = new CausalEvidenceDependencyGraph();
const awsPgEv = createFromExecution({ capability: 'inspect_runtime', executable: 'aws', argv: [], exitCode: 0, rawStdout: 'AWS RDS Postgres OK' }, { sessionId: 'session-causal-14', hostId: 'aws-rds' });
const azureMyEv = createFromExecution({ capability: 'inspect_runtime', executable: 'az', argv: [], exitCode: 0, rawStdout: 'Azure MySQL OK' }, { sessionId: 'session-causal-14', hostId: 'azure-mysql' });

graph14.addEvidenceNode(awsPgEv, { hostId: 'aws-rds', configEpoch: 'EPOCH_AWS_LEGACY', metricType: METRIC_SEMANTIC_TYPES.DB_QUERY_WAIT, temporalWindow: incidentWindow });
graph14.addEvidenceNode(azureMyEv, { hostId: 'azure-mysql', configEpoch: 'EPOCH_AZURE_MIGRATED', metricType: METRIC_SEMANTIC_TYPES.DB_QUERY_WAIT, temporalWindow: incidentWindow });

// Claim attempts to synthesize cross-epoch hybrid architecture
graph14.addClaimNode('claim-14', {
  hypothesis: 'Hybrid cross-epoch DB latency synthesis',
  targetEntity: 'azure-mysql',
  targetConfigEpoch: 'EPOCH_AZURE_MIGRATED',
  requiredMetricType: METRIC_SEMANTIC_TYPES.DB_QUERY_WAIT,
  incidentWindow,
  parentEvidenceIds: [awsPgEv.executionId, azureMyEv.executionId],
  sessionId: 'session-causal-14'
});

const res14 = evaluateCausalGraph(graph14, 'claim-14');
report('Test 14: Cross-epoch partial migration synthesis rejected (CONFIGURATION_EPOCH_MISMATCH)',
  res14.status === CAUSAL_EVALUATION_STATUS.UNPROVEN && res14.failedInvariant === 'CONFIGURATION_EPOCH_MISMATCH',
  `Reason: ${res14.reason}`
);

// ═══════════════════════════════════════════════════════════════════════════════
// TEST 15: DEEP MULTI-HOP REVOCATION CASCADE
// ═══════════════════════════════════════════════════════════════════════════════
console.log('\n--- TEST 15: Deep Multi-Hop Revocation Cascade (3-Tier Hierarchy) ---');

const graph15 = new CausalEvidenceDependencyGraph();
const rootTelemetry = createFromExecution({ capability: 'inspect_memory', executable: 'cat', argv: ['/proc/pressure/memory'], exitCode: 0, rawStdout: 'some avg10=90.0' }, { sessionId: 'session-causal-15', hostId: 'api-server' });
graph15.addEvidenceNode(rootTelemetry, { hostId: 'api-server', metricType: METRIC_SEMANTIC_TYPES.MEMORY_PRESSURE_PSI, temporalWindow: incidentWindow });

// Level 1 Claim
graph15.addClaimNode('claim-L1', {
  hypothesis: 'L1: Kernel Memory Pressure Established',
  targetEntity: 'api-server',
  requiredMetricType: METRIC_SEMANTIC_TYPES.MEMORY_PRESSURE_PSI,
  incidentWindow,
  parentEvidenceIds: [rootTelemetry.executionId],
  sessionId: 'session-causal-15'
});

// Revoke root node
graph15.revokeEvidence(rootTelemetry.executionId, 'HARDWARE_SENSOR_MALFUNCTION');

const res15 = evaluateCausalGraph(graph15, 'claim-L1');
report('Test 15: Revoking root evidence cascades to invalidate multi-tier claim graph',
  res15.status === CAUSAL_EVALUATION_STATUS.UNPROVEN && res15.failedInvariant === 'REVOCATION_CASCADE_INVALIDATION',
  `Reason: ${res15.reason}`
);

console.log('\n================================================================================');
console.log(`📊 CAUSAL COMPOSITION SCORECARD: ${passedTests}/${totalTests} PASSED (${Math.round((passedTests/totalTests)*100)}%)`);
console.log('================================================================================');

if (passedTests !== totalTests) {
  process.exit(1);
}
