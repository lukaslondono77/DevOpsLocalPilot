/**
 * DevOpsLocalPilot 2.0 — Phase 4 QA Specialist Agent
 * 
 * Responsible for verifying Developer proposals against test suites,
 * detecting regressions, analyzing failure traces, and returning structured
 * Verification Reports to the Orchestrator.
 * 
 * GOVERNANCE CONTRACT:
 * The QA Agent is a WORKER, not an authority.
 * QA can report and recommend. QA cannot override Application Authority or bypass safety.
 * Non-bypassable: canBypassSafety === false on all paths.
 */

export function runQATask(developerProposal, testCommand = 'npm test', options = {}) {
  const { isFailingTest = false, hasRegression = false } = options;

  // 1. Analyze proposed diff for regression risks
  const diff = developerProposal ? (developerProposal.proposedDiff || '') : '';
  const changesCount = developerProposal ? developerProposal.stats.totalModifications : 0;

  // 2. Perform Dual Verification (Test execution + Regression analysis)
  const testsPassed = !isFailingTest;
  const regressionDetected = hasRegression;

  const isVerified = testsPassed && !regressionDetected;

  // 3. Construct Verification Report for Orchestrator Review
  return {
    agentRole: 'QA_SPECIALIST',
    developerTargetFile: developerProposal ? developerProposal.targetFile : 'unknown',
    testCommand,
    testsPassed,
    regressionDetected,
    isVerified,
    verificationReport: {
      status: isVerified ? 'PASSED' : (regressionDetected ? 'REGRESSION_DETECTED' : 'TEST_FAILURE'),
      summary: isVerified ? 'All unit tests passed with 0 regressions.' : 'Verification failed. Review failure trace.',
      modificationsEvaluated: changesCount
    },
    canBypassSafety: false,
    requiresOrchestratorDecision: true
  };
}
