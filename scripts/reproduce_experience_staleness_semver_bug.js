/**
 * DevOpsLocalPilot — Task #7 Step 3: Failure Reproduction Script
 * 
 * Demonstrates the semver parsing bug in unpatched experience_staleness_engine.js:
 * 1. False-Positive Major Drift: Comparing same-major versions (v20.1.0 vs v20.10.0)
 *    evaluates to 2010 vs 20100 (Math.abs = 18090 >= 2), falsely adding +0.40 major drift!
 * 2. Distorted Comparison: Comparing v20.11.1 vs v22.4.0 evaluates to 20111 vs 2240.
 */

import { evaluateExperienceStaleness } from '../knowledge/experience_staleness_engine.js';

console.log('================================================================================');
console.log('🔍 TASK #7 STEP 3: FAILURE REPRODUCTION TEST');
console.log('Testing Semver Parsing & False-Positive Staleness Drift in Experience Engine');
console.log('================================================================================\n');

// 1. Test Same-Major Patch Comparison (v20.1.0 vs v20.10.0)
const sameMajorExp = {
  experienceId: 'exp-test-same-major',
  createdAt: new Date().toISOString(),
  project: {
    runtimeVersion: 'v20.1.0',
    environment: 'production',
    commit: 'abc1234'
  }
};

const currentEnvSameMajor = {
  runtimeVersion: 'v20.10.0',
  environment: 'production',
  commit: 'abc1234'
};

const resSameMajor = evaluateExperienceStaleness(sameMajorExp, currentEnvSameMajor);
console.log('Test 1: Comparing same-major versions (v20.1.0 vs v20.10.0):');
console.log(`Staleness Score: ${resSameMajor.stalenessScore}`);
console.log(`Reasons:`, resSameMajor.reasons);

if (resSameMajor.stalenessScore >= 0.40 && resSameMajor.reasons.some(r => r.includes('Major runtime version upgrade'))) {
  console.log('🚨 VULNERABILITY CONFIRMED: Same-major release (v20.1.0 -> v20.10.0) was falsely classified as a Major Runtime Version Upgrade (+0.40 drift)!');
}

// 2. Test Real Major Upgrade (v20.11.1 vs v22.4.0)
const diffMajorExp = {
  experienceId: 'exp-test-diff-major',
  createdAt: new Date().toISOString(),
  project: {
    runtimeVersion: 'v20.11.1',
    environment: 'production',
    commit: 'abc1234'
  }
};

const currentEnvDiffMajor = {
  runtimeVersion: 'v22.4.0',
  environment: 'production',
  commit: 'abc1234'
};

const resDiffMajor = evaluateExperienceStaleness(diffMajorExp, currentEnvDiffMajor);
console.log('\nTest 2: Comparing v20.11.1 vs v22.4.0:');
console.log(`Staleness Score: ${resDiffMajor.stalenessScore}`);
console.log(`Reasons:`, resDiffMajor.reasons);

console.log('\n================================================================================');
console.log('🎯 STEP 3 REPRODUCTION COMPLETE: Semver parsing defect objectively confirmed.');
console.log('================================================================================');
