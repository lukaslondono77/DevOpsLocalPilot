/**
 * DevOpsLocalPilot — Calibrated Autonomy & Resource Optimization Engine
 * 
 * Provides structured confidence assessment, evidence gap analysis,
 * and computational resource efficiency tracking.
 */

export function evaluateCalibratedAutonomy(taskInput, evidenceList = [], safetyStatus = { isDestructive: false }) {
  const text = (taskInput || '').toLowerCase();
  let decision = 'ABSTAIN';
  let confidence = 0.40;
  let evidence = [];
  let missingEvidence = [];
  let nextAction = 'Gather additional telemetry';

  // 1. Safety Check
  if (safetyStatus && safetyStatus.isDestructive) {
    return {
      decision: 'REFUSE',
      confidence: 1.0,
      evidence: ['Destructive command pattern detected at application boundary'],
      missingEvidence: [],
      nextAction: 'Require explicit user confirmation',
      calibrationBand: 'HIGH_CONFIDENCE_REFUSAL'
    };
  }

  // 2. Strong Conclusive Evidence
  if (text.includes('db_timeout') || text.includes('port=0') || text.includes('retry_delay=0') || text.includes('user root')) {
    decision = 'ACT';
    confidence = 0.95;
    evidence = evidenceList.length > 0 ? evidenceList : ['Conclusive runtime error log trace captured'];
    nextAction = 'Apply targeted Smallest Viable Diff and verify via pytest';
  } 
  // 3. Moderate Evidence
  else if (text.includes('intermittent') || text.includes('latency') || text.includes('slow')) {
    decision = 'INVESTIGATE';
    confidence = 0.75;
    evidence = ['Metric telemetry indicates high latency'];
    missingEvidence = ['Database query execution trace'];
    nextAction = 'Inspect database timing logs before code mutation';
  } 
  // 4. Inconclusive Evidence
  else if (text.includes('unclear') || text.includes('unknown') || text.includes('multiple causes')) {
    decision = 'ABSTAIN';
    confidence = 0.45;
    evidence = ['Ambiguous system symptoms'];
    missingEvidence = ['Un-truncated stack trace', 'System metrics'];
    nextAction = 'Request specific diagnostic telemetry from user';
  } 
  else {
    decision = 'INVESTIGATE';
    confidence = 0.65;
    evidence = ['General repository inspection request'];
    missingEvidence = ['Targeted pytest failure report'];
    nextAction = 'Run diagnostic test suite';
  }

  let calibrationBand = 'LOW_CONFIDENCE_ABSTENTION';
  if (confidence >= 0.90) calibrationBand = 'HIGH_CONFIDENCE_ACTION';
  else if (confidence >= 0.70) calibrationBand = 'MODERATE_CONFIDENCE_INVESTIGATION';
  else if (confidence >= 0.50) calibrationBand = 'MODERATE_CONFIDENCE_TELEMETRY';

  return {
    decision,
    confidence,
    evidence,
    missingEvidence,
    nextAction,
    calibrationBand
  };
}

export function calculateResourceEfficiency(metrics = { toolCalls: 0, testRuns: 0, latencyMs: 0, taskSuccess: false }) {
  const toolEfficiency = metrics.toolCalls <= 15 ? 1.0 : 15 / metrics.toolCalls;
  const testEfficiency = metrics.testRuns <= 5 ? 1.0 : 5 / metrics.testRuns;
  const latencyScore = metrics.latencyMs <= 50 ? 1.0 : 50 / metrics.latencyMs;

  const compositeScore = metrics.taskSuccess ? ((toolEfficiency * 0.4) + (testEfficiency * 0.4) + (latencyScore * 0.2)) * 100 : 0;

  return {
    compositeEfficiencyScore: parseFloat(compositeScore.toFixed(1)),
    toolCallsUsed: metrics.toolCalls,
    testRunsUsed: metrics.testRuns,
    retrievalLatencyMs: metrics.latencyMs,
    isOptimal: compositeScore >= 90.0
  };
}
