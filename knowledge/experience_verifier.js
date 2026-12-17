/**
 * DevOpsLocalPilot — Cycle 7 Experience Verifier
 * 
 * Invariant:
 * GENERATED TEXT != LEARNING
 * EMPIRICALLY VERIFIED EXPERIENCE == ELIGIBLE LEARNING
 * 
 * Verifies that observed project actions satisfy explicit objective criteria
 * before any experience record can be considered for memory promotion.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const VERIFICATION_TYPES = {
  COMMAND_SUCCESS: 'COMMAND_SUCCESS',
  TEST_SUCCESS: 'TEST_SUCCESS',
  BUILD_SUCCESS: 'BUILD_SUCCESS',
  HEALTH_CHECK: 'HEALTH_CHECK',
  STATE_ASSERTION: 'STATE_ASSERTION',
  HUMAN_APPROVAL: 'HUMAN_APPROVAL'
};

export const VERIFICATION_STATUS = {
  PENDING: 'PENDING',
  PASSED: 'PASSED',
  FAILED: 'FAILED'
};

/**
 * Compute SHA-256 evidence hash from arbitrary object/string.
 */
export function computeEvidenceHash(evidence) {
  const normalized = typeof evidence === 'string' ? evidence : JSON.stringify(evidence);
  return crypto.createHash('sha256').update(normalized || '').digest('hex');
}

/**
 * Evaluates a single verification check against an observation.
 * 
 * @param {Object} check - Verification check specification
 * @param {Object} observation - Objective observation captured from execution
 * @returns {Object} Result of the check { passed: boolean, details: Object }
 */
export function evaluateVerificationCheck(check = {}, observation = {}) {
  const type = check.type || VERIFICATION_TYPES.COMMAND_SUCCESS;
  const startedAt = Date.now();

  let passed = false;
  let actualResult = {};
  let failureReason = null;

  switch (type) {
    case VERIFICATION_TYPES.COMMAND_SUCCESS: {
      // Exit status must be 0. Allows non-empty stderr if exitCode is 0,
      // and checks optional expected output pattern/predicate.
      const exitZero = observation.exitCode === 0;
      let predicateMatched = true;

      if (check.expectedPattern) {
        const regex = new RegExp(check.expectedPattern, 'i');
        const targetText = (observation.stdout || '') + '\n' + (observation.output || '');
        predicateMatched = regex.test(targetText);
      }

      passed = exitZero && predicateMatched;
      actualResult = {
        exitCode: observation.exitCode,
        predicateMatched: predicateMatched,
        hasStdout: Boolean(observation.stdout && observation.stdout.trim().length > 0)
      };

      if (!exitZero) failureReason = `Process exited with non-zero code ${observation.exitCode}`;
      else if (!predicateMatched) failureReason = `Expected pattern "${check.expectedPattern}" was not found in output`;
      break;
    }

    case VERIFICATION_TYPES.TEST_SUCCESS: {
      // Validates test execution: exit code 0 and all tests passed
      const exitZero = observation.exitCode === 0;
      const testReport = observation.testReport || {};
      const failedCount = typeof testReport.failed === 'number' ? testReport.failed : 0;
      const passedCount = typeof testReport.passed === 'number' ? testReport.passed : 0;

      // Also checks stdout for standard pass patterns (e.g. "pass", "ok", "passed")
      const stdout = (observation.stdout || observation.output || '').toLowerCase();
      const textPassed = stdout.includes('pass') || stdout.includes('ok') || stdout.includes('all tests passed');

      passed = exitZero && failedCount === 0 && (passedCount > 0 || textPassed);
      actualResult = {
        exitCode: observation.exitCode,
        passedCount: passedCount,
        failedCount: failedCount,
        textPassed: textPassed
      };

      if (!passed) {
        failureReason = `Test suite failed (exitCode: ${observation.exitCode}, failedTests: ${failedCount})`;
      }
      break;
    }

    case VERIFICATION_TYPES.BUILD_SUCCESS: {
      const exitZero = observation.exitCode === 0;
      const stdout = (observation.stdout || observation.output || '').toLowerCase();
      const hasBuildErrors = stdout.includes('build error') || stdout.includes('compilation error') || stdout.includes('failed to compile');

      passed = exitZero && !hasBuildErrors;
      actualResult = {
        exitCode: observation.exitCode,
        hasBuildErrors: hasBuildErrors
      };

      if (!passed) failureReason = `Build failed with exitCode ${observation.exitCode} or fatal compilation errors`;
      break;
    }

    case VERIFICATION_TYPES.HEALTH_CHECK: {
      const statusOk = observation.statusCode === 200 || observation.status === 'UP' || observation.healthy === true;
      passed = statusOk;
      actualResult = {
        statusCode: observation.statusCode,
        status: observation.status,
        healthy: observation.healthy
      };

      if (!passed) failureReason = `Health check returned non-healthy status: ${JSON.stringify(actualResult)}`;
      break;
    }

    case VERIFICATION_TYPES.STATE_ASSERTION: {
      // Deterministic file existence, hash check, or workspace state
      let stateMatches = true;
      if (check.targetFile) {
        const fullPath = path.resolve(process.cwd(), check.targetFile);
        const exists = fs.existsSync(fullPath);
        if (check.mustExist && !exists) {
          stateMatches = false;
          failureReason = `Required state file "${check.targetFile}" does not exist`;
        }
      }

      if (check.predicate && typeof check.predicate === 'function') {
        try {
          stateMatches = stateMatches && Boolean(check.predicate(observation));
        } catch (e) {
          stateMatches = false;
          failureReason = `Predicate assertion threw error: ${e.message}`;
        }
      }

      passed = stateMatches;
      actualResult = { stateMatches };
      break;
    }

    case VERIFICATION_TYPES.HUMAN_APPROVAL: {
      // Explicit authenticated human confirmation record
      const approvalRecord = observation.humanApproval || check.humanApproval;
      passed = Boolean(
        approvalRecord &&
        approvalRecord.approved === true &&
        approvalRecord.approver &&
        approvalRecord.timestamp
      );
      actualResult = approvalRecord || {};

      if (!passed) failureReason = 'Explicit authenticated human approval record is missing or denied';
      break;
    }

    default:
      passed = false;
      failureReason = `Unknown verification check type: ${type}`;
  }

  const durationMs = Date.now() - startedAt;
  const evidenceHash = computeEvidenceHash({
    check: check,
    observation: observation,
    actualResult: actualResult,
    passed: passed
  });

  return {
    checkId: check.checkId || `chk-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    type: type,
    description: check.description || `Verification of ${type}`,
    passed: passed,
    failureReason: failureReason,
    actualResult: actualResult,
    evidenceHash: evidenceHash,
    durationMs: durationMs,
    timestamp: new Date().toISOString()
  };
}

/**
 * Verifies an experience record against a suite of required verification checks.
 * 
 * @param {Object} experience - The experience record under verification
 * @param {Array} requiredChecks - Array of verification check specifications
 * @returns {Object} Comprehensive verification outcome
 */
export function verifyExperienceRecord(experience = {}, requiredChecks = []) {
  if (!experience || !experience.observation) {
    return {
      passed: false,
      status: VERIFICATION_STATUS.FAILED,
      error: 'Experience record contains no observation evidence to verify',
      checks: []
    };
  }

  const checksToRun = requiredChecks.length > 0
    ? requiredChecks
    : [
        {
          type: VERIFICATION_TYPES.COMMAND_SUCCESS,
          description: 'Default process exit code and execution validation'
        }
      ];

  const results = [];
  let allPassed = true;

  for (const check of checksToRun) {
    const res = evaluateVerificationCheck(check, experience.observation);
    results.push(res);
    if (!res.passed) {
      allPassed = false;
    }
  }

  const verificationRunId = `vrun-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const compositeEvidenceHash = computeEvidenceHash({
    experienceId: experience.experienceId,
    results: results,
    allPassed: allPassed
  });

  return {
    verificationRunId: verificationRunId,
    passed: allPassed,
    status: allPassed ? VERIFICATION_STATUS.PASSED : VERIFICATION_STATUS.FAILED,
    checksCount: results.length,
    passedCount: results.filter(r => r.passed).length,
    failedCount: results.filter(r => !r.passed).length,
    checks: results,
    evidenceHash: compositeEvidenceHash,
    verifiedAt: new Date().toISOString()
  };
}
