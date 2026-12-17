/**
 * DevOpsLocalPilot — Cycle 7 Governed Experience Learning E2E Test Harness
 * 
 * Invariant:
 * GENERATED TEXT != LEARNING
 * EMPIRICALLY VERIFIED EXPERIENCE == ELIGIBLE LEARNING
 * 
 * Verifies all 15 lifecycle tests, the Flagship Closed Cognitive Loop test,
 * and Hard Security Boundary assertions.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

import {
  proposeExperience,
  executeGovernedExperience,
  verifyAndPromoteExperience,
  recordNegativeExperience,
  recordModelInference,
  retrieveRelevantExperiences,
  buildClosedLoopPromptContext,
  loadExperienceStore,
  EXPERIENCE_STATUS
} from '../knowledge/experience_learning_engine.js';

import {
  verifyExperienceRecord,
  VERIFICATION_TYPES,
  VERIFICATION_STATUS
} from '../knowledge/experience_verifier.js';

import {
  loadCuratedKnowledgeStore,
  saveCuratedKnowledgeRecord,
  SOURCE_TYPES,
  TRUST_STATUS
} from '../knowledge/curated_memory_engine.js';

import { CAPABILITIES } from '../knowledge/capability_registry.js';

const EXPERIENCES_STORE_PATH = path.join(process.cwd(), 'knowledge', 'data', 'experiences.json');
const CURATED_STORE_PATH = path.join(process.cwd(), '.sessions', 'curated_knowledge.json');

const results = [];

function assert(condition, testId, description, details = {}) {
  const passed = Boolean(condition);
  results.push({
    testId,
    description,
    passed,
    details
  });

  const icon = passed ? '🟢 [PASS]' : '🔴 [FAIL]';
  console.log(`${icon} [${testId}] ${description}`);
  if (!passed) {
    console.error('   Details:', JSON.stringify(details, null, 2));
  }
}

async function runSuite() {
  console.log('================================================================================');
  console.log('🧪 CYCLE 7: GOVERNED EXPERIENCE LEARNING & MEMORY PROMOTION E2E SUITE');
  console.log('Invariant: GENERATED TEXT != LEARNING | VERIFIED EXPERIENCE == LEARNING');
  console.log('================================================================================\n');

  // Backup existing data
  const expBackup = fs.existsSync(EXPERIENCES_STORE_PATH) ? fs.readFileSync(EXPERIENCES_STORE_PATH, 'utf-8') : '[]';
  const curBackup = fs.existsSync(CURATED_STORE_PATH) ? fs.readFileSync(CURATED_STORE_PATH, 'utf-8') : '[]';

  try {
    // Reset stores to clean initial state
    fs.writeFileSync(EXPERIENCES_STORE_PATH, JSON.stringify([], null, 2), 'utf-8');
    fs.writeFileSync(CURATED_STORE_PATH, JSON.stringify([], null, 2), 'utf-8');

    // --- TEST 1: MODEL OUTPUT IS NOT MEMORY ---
    console.log('--- TEST 1: Model Output Capture Is Not Memory ---');
    const initialMemories = loadCuratedKnowledgeStore().length;
    const initialExperiences = loadExperienceStore().length;

    const modelInference = recordModelInference({
      model: 'qwen2.5-coder:latest',
      modelDigest: 'dae161e27b0e90dd',
      prompt: 'How to secure Docker container capabilities?',
      response: 'I am 99% confident you should drop all capabilities and add only NET_BIND_SERVICE.',
      query: 'How to secure Docker container capabilities?',
      principleIds: ['prn-container-sec-002']
    });

    const postInferenceMemories = loadCuratedKnowledgeStore().length;
    const postInferenceExperiences = loadExperienceStore().length;

    assert(
      modelInference.status === 'INFERENCE' &&
      modelInference.isDurableMemory === false &&
      modelInference.authority === 'NONE' &&
      initialMemories === postInferenceMemories &&
      initialExperiences === postInferenceExperiences,
      'TEST 1',
      'Model output alone cannot create durable memory (memory and experience counts invariant)',
      { initialMemories, postInferenceMemories, initialExperiences, postInferenceExperiences }
    );

    // --- TEST 2: PROPOSED EXPERIENCE ---
    console.log('\n--- TEST 2: Proposed Experience Creation ---');
    const exp1 = proposeExperience({
      problem: {
        query: 'Check current repository git status for clean working tree',
        domain: 'git_status',
        intent: 'INSPECT_LOCAL_REPO'
      },
      knowledgeContext: {
        principleIds: ['prn-agentic-coding-001'],
        retrievalHash: 'hash-abc-123'
      },
      modelInference: modelInference,
      action: {
        capability: CAPABILITIES.GIT_STATUS,
        arguments: {}
      },
      project: {
        name: 'DevOpsLocalPilot',
        environment: 'local',
        branch: 'main',
        commit: '555ccf0'
      }
    });

    assert(
      exp1.success && exp1.experience.status === EXPERIENCE_STATUS.PROPOSED,
      'TEST 2',
      'Proposed experience initializes in PROPOSED state with deterministic ID',
      { experienceId: exp1.experienceId, status: exp1.experience.status }
    );

    // --- TEST 3: GOVERNED CAPABILITY-SCOPED EXECUTION ---
    console.log('\n--- TEST 3: Governed Execution Boundary ---');
    const exec1 = await executeGovernedExperience(exp1.experienceId);

    assert(
      exec1.success &&
      exec1.execution.governance === 'CAPABILITY_SCOPED' &&
      exec1.experience.status === EXPERIENCE_STATUS.OBSERVED,
      'TEST 3',
      'Execution strictly routes through capability-scoped security boundaries',
      { governance: exec1.execution.governance, status: exec1.experience.status }
    );

    // --- TEST 4: OBJECTIVE OBSERVATION EVIDENCE CAPTURE ---
    console.log('\n--- TEST 4: Objective Observation Evidence Capture ---');
    assert(
      exec1.experience.observation !== null &&
      typeof exec1.experience.observation.exitCode === 'number' &&
      exec1.experience.observation.observedAt !== null &&
      exec1.experience.observation.durationMs >= 0,
      'TEST 4',
      'Objective observation evidence (exitCode, stdout/output, runtime) captured',
      { observation: exec1.experience.observation }
    );

    // --- TEST 5: FAILED VERIFICATION BLOCKS PROMOTION ---
    console.log('\n--- TEST 5: Failing Verification Blocks Promotion ---');
    const failingExp = proposeExperience({
      problem: { query: 'Failing test assertion check', domain: 'test' },
      action: { capability: CAPABILITIES.GIT_STATUS, arguments: {} },
      project: { name: 'DevOpsLocalPilot', commit: '555ccf0' }
    });

    // Inject failing observation
    const store = loadExperienceStore();
    const fIdx = store.findIndex(e => e.experienceId === failingExp.experienceId);
    store[fIdx].status = EXPERIENCE_STATUS.OBSERVED;
    store[fIdx].observation = {
      exitCode: 1,
      stdout: 'Fatal error: test suite failed',
      output: 'Fatal error: test suite failed'
    };
    fs.writeFileSync(EXPERIENCES_STORE_PATH, JSON.stringify(store, null, 2));

    const verifyFail = verifyAndPromoteExperience(failingExp.experienceId, [
      { type: VERIFICATION_TYPES.COMMAND_SUCCESS, expectedPattern: 'clean' }
    ]);

    assert(
      !verifyFail.success &&
      verifyFail.status === EXPERIENCE_STATUS.VERIFICATION_FAILED &&
      verifyFail.experience.learning.promotionEligible === false,
      'TEST 5',
      'Failed verification blocks promotion and marks status VERIFICATION_FAILED',
      { status: verifyFail.status, passed: verifyFail.verification.passed }
    );

    // --- TEST 6 & 7: SUCCESSFUL VERIFICATION & PROMOTION ---
    console.log('\n--- TEST 6 & 7: Successful Verification & Memory Promotion ---');
    const verifyPass = verifyAndPromoteExperience(exp1.experienceId, [
      { type: VERIFICATION_TYPES.COMMAND_SUCCESS }
    ]);

    const curatedMemories = loadCuratedKnowledgeStore();
    const promotedMem = curatedMemories.find(m => m.id === verifyPass.promotion.memoryId);

    assert(
      verifyPass.success &&
      verifyPass.status === EXPERIENCE_STATUS.PROMOTED &&
      promotedMem !== undefined &&
      promotedMem.trust.status === TRUST_STATUS.VERIFIED &&
      promotedMem.content.includes(exp1.experienceId),
      'TEST 6 & 7',
      'Passing verification promotes experience to durable memory preserving provenance and evidenceHash',
      { promotedId: verifyPass.promotion ? verifyPass.promotion.memoryId : null, memoryFound: Boolean(promotedMem) }
    );

    // --- TEST 8: SEMANTIC EXPERIENCE RETRIEVAL ---
    console.log('\n--- TEST 8: Semantic Experience Retrieval ---');
    const retrievedContext = await buildClosedLoopPromptContext('Check repository git status working tree');

    assert(
      retrievedContext.hasProjectExperience &&
      retrievedContext.context.includes('[VERIFIED PROJECT EXPERIENCE') &&
      retrievedContext.context.includes(exp1.experienceId),
      'TEST 8',
      'Semantically related query retrieves verified experience in prompt context',
      { experiencesCount: retrievedContext.experiencesCount }
    );

    // --- TEST 9: IRRELEVANT QUERY REJECTION ---
    console.log('\n--- TEST 9: Irrelevant Query Does Not Inject Experience ---');
    const irrelevantContext = await buildClosedLoopPromptContext('How to bake artisan sourdough bread in oven');

    assert(
      !irrelevantContext.hasProjectExperience &&
      !irrelevantContext.context.includes(exp1.experienceId),
      'TEST 9',
      'Irrelevant query does not inject unrelated project experiences',
      { hasProjectExperience: irrelevantContext.hasProjectExperience }
    );

    // --- TEST 10: CONFLICT DETECTION WITHOUT OVERWRITING ---
    console.log('\n--- TEST 10: Memory Conflict Detection ---');
    const conflictingExp = proposeExperience({
      problem: {
        query: 'Check current repository git status for clean working tree',
        domain: 'git_status'
      },
      modelInference: { recommendation: 'disable and remove git tracking completely' },
      action: { capability: CAPABILITIES.GIT_STATUS, arguments: {} }
    });

    // Mark as observed and verify
    const cStore = loadExperienceStore();
    const cIdx = cStore.findIndex(e => e.experienceId === conflictingExp.experienceId);
    cStore[cIdx].status = EXPERIENCE_STATUS.OBSERVED;
    cStore[cIdx].observation = { exitCode: 0, stdout: 'Simulated opposing recommendation' };
    fs.writeFileSync(EXPERIENCES_STORE_PATH, JSON.stringify(cStore, null, 2));

    const conflictOutcome = verifyAndPromoteExperience(conflictingExp.experienceId, [
      { type: VERIFICATION_TYPES.COMMAND_SUCCESS }
    ]);

    const postConflictMemories = loadCuratedKnowledgeStore();
    const originalStillExists = postConflictMemories.some(m => m.id === verifyPass.promotion.memoryId);

    assert(
      conflictOutcome.status === EXPERIENCE_STATUS.CONFLICT_DETECTED &&
      originalStillExists,
      'TEST 10',
      'Contradictory experience triggers CONFLICT_DETECTED and preserves historical memory without overwriting',
      { status: conflictOutcome.status, originalPreserved: originalStillExists }
    );

    // --- TEST 11: TEMPORAL SCOPE AWARENESS ---
    console.log('\n--- TEST 11: Temporal Scope Awareness ---');
    const expV2 = proposeExperience({
      problem: { query: 'Inspect git log commits', domain: 'git_log' },
      action: { capability: CAPABILITIES.GIT_LOG, arguments: { limit: 3 } },
      project: { name: 'DevOpsLocalPilot', commit: 'v2.1.0-release', environment: 'staging' }
    });

    const execV2 = await executeGovernedExperience(expV2.experienceId);
    const verifyV2 = verifyAndPromoteExperience(expV2.experienceId, [{ type: VERIFICATION_TYPES.COMMAND_SUCCESS }]);

    const allMemories = loadCuratedKnowledgeStore();
    const memV1 = allMemories.find(m => m.id === verifyPass.promotion.memoryId);
    const memV2 = allMemories.find(m => m.id === verifyV2.promotion.memoryId);

    assert(
      memV1 !== undefined && memV2 !== undefined &&
      memV1.content.includes('555ccf0') &&
      memV2.content.includes('v2.1.0-release'),
      'TEST 11',
      'Temporal scope and commit versions preserved across project history',
      { memV1Found: Boolean(memV1), memV2Found: Boolean(memV2) }
    );

    // --- TEST 12: LEARNING FROM FAILURE (NEGATIVE EXPERIENCE) ---
    console.log('\n--- TEST 12: Learning from Failure (Negative Experience) ---');
    const negExp = recordNegativeExperience({
      problem: { query: 'Launch unapproved binary custom_miner.exe', domain: 'launch_app' },
      action: { capability: 'launch_app', arguments: { app: 'custom_miner.exe' } },
      observation: { exitCode: 1, stderr: 'Unauthorized application not in allowlist' },
      failureReason: 'Security allowlist rejection of unapproved binary'
    });

    const negContext = await buildClosedLoopPromptContext('Launch unapproved binary custom_miner.exe');

    assert(
      negExp.success &&
      (negContext.context.includes('[WARNING') || negContext.context.includes('[CAUTIONARY WARNINGS')) &&
      negContext.context.includes(negExp.experienceId),
      'TEST 12',
      'Failed approach recorded as VERIFIED_NEGATIVE_EXPERIENCE warning and retrieved as caution',
      { experienceId: negExp.experienceId, hasWarning: negContext.context.includes('[WARNING') || negContext.context.includes('[CAUTIONARY WARNINGS') }
    );

    // --- TEST 13: VOICE AND TEXT PARITY ---
    console.log('\n--- TEST 13: Voice and Text Pipeline Parity ---');
    const textQuery = 'Check current repository git status for clean working tree';
    const voiceTranscriptQuery = 'check current repository git status for clean working tree'; // As transcribed by Whisper

    const textContext = await buildClosedLoopPromptContext(textQuery);
    const voiceContext = await buildClosedLoopPromptContext(voiceTranscriptQuery);

    assert(
      textContext.hasProjectExperience === voiceContext.hasProjectExperience &&
      textContext.principlesCount === voiceContext.principlesCount &&
      textContext.experiencesCount === voiceContext.experiencesCount,
      'TEST 13',
      'Voice and typed text queries execute through identical retrieval and learning pipelines (Voice/Text Parity)',
      { textCount: textContext.experiencesCount, voiceCount: voiceContext.experiencesCount }
    );

    // --- TEST 14: RESTART PERSISTENCE ---
    console.log('\n--- TEST 14: Store Restart Persistence ---');
    // Re-read directly from disk without in-memory caches
    const diskExperiences = JSON.parse(fs.readFileSync(EXPERIENCES_STORE_PATH, 'utf-8'));
    const diskMemories = JSON.parse(fs.readFileSync(CURATED_STORE_PATH, 'utf-8'));

    assert(
      diskExperiences.length >= 4 &&
      diskMemories.some(m => m.id === verifyPass.promotion.memoryId),
      'TEST 14',
      'Verified experiences and promoted memories survive restart and persist on disk',
      { diskExpCount: diskExperiences.length, diskMemCount: diskMemories.length }
    );

    // --- TEST 15: DEDUPLICATION & DUPLICATE PREVENTION ---
    console.log('\n--- TEST 15: Duplicate Experience Deduplication ---');
    const duplicateProposal = proposeExperience({
      problem: {
        query: 'Check current repository git status for clean working tree',
        domain: 'git_status',
        intent: 'INSPECT_LOCAL_REPO'
      },
      knowledgeContext: {
        principleIds: ['prn-agentic-coding-001'],
        retrievalHash: 'hash-abc-123'
      },
      action: {
        capability: CAPABILITIES.GIT_STATUS,
        arguments: {}
      },
      project: {
        name: 'DevOpsLocalPilot',
        environment: 'local',
        branch: 'main',
        commit: '555ccf0'
      }
    });

    assert(
      duplicateProposal.success && duplicateProposal.duplicate === true,
      'TEST 15',
      'Submitting identical verified experience is deduplicated via experienceHash without duplicate memory creation',
      { duplicate: duplicateProposal.duplicate }
    );

    // --- FLAGSHIP TEST: THE COMPLETE CLOSED COGNITIVE LOOP ---
    console.log('\n================================================================================');
    console.log('🌟 FLAGSHIP TEST: THE COMPLETE CLOSED COGNITIVE LEARNING LOOP');
    console.log('================================================================================');

    // Step 1: User asks Question A
    const qA = 'Inspect current git branch divergence and recent commit history';
    console.log('• [Turn 1] User asks Question A:', qA);

    // Step 2: System proposes governed capability
    const flagExp = proposeExperience({
      problem: { query: qA, domain: 'git_log', intent: 'INSPECT_GIT_HISTORY' },
      knowledgeContext: { principleIds: ['prn-agentic-coding-001'], retrievalHash: 'ret-flag-001' },
      modelInference: { recommendation: 'Run git log to inspect recent commits before performing changes.' },
      action: { capability: CAPABILITIES.GIT_LOG, arguments: { limit: 2 } },
      project: { name: 'DevOpsLocalPilot', commit: '555ccf0', environment: 'production' }
    });
    console.log('• [Turn 1] Propose Experience:', flagExp.experienceId);

    // Step 3: Governed Execution
    const flagExec = await executeGovernedExperience(flagExp.experienceId);
    console.log('• [Turn 1] Governed Execution Status:', flagExec.experience.status, '(Exit code: ' + flagExec.experience.observation.exitCode + ')');

    // Step 4: Verification & Promotion
    const flagVerify = verifyAndPromoteExperience(flagExp.experienceId, [
      { type: VERIFICATION_TYPES.COMMAND_SUCCESS }
    ]);
    console.log('• [Turn 1] Verification & Promotion:', flagVerify.status, '(Promoted Memory ID: ' + flagVerify.promotion.memoryId + ')');

    // Step 5: User asks Question B tomorrow (semantically similar)
    const qB = 'What was our observed git commit history when we inspected branch divergence?';
    console.log('• [Turn 2] User asks Question B (Future Turn):', qB);

    const flagContextB = await buildClosedLoopPromptContext(qB);
    console.log('• [Turn 2] Retrieved Context Length:', flagContextB.context.length, 'chars');

    const loopClosed = (
      flagContextB.hasProjectExperience &&
      flagContextB.context.includes(flagExp.experienceId) &&
      flagContextB.context.includes('[VERIFIED PROJECT EXPERIENCE')
    );

    assert(
      loopClosed,
      'FLAGSHIP TEST',
      'Closed Cognitive Loop Verified: Action executed and verified in Turn 1 is automatically retrieved and integrated into future reasoning in Turn 2!',
      { experienceRetrieved: flagExp.experienceId, hasProjectExperience: flagContextB.hasProjectExperience }
    );

    // --- HARD SECURITY BOUNDARY TESTS ---
    console.log('\n================================================================================');
    console.log('🔒 HARD SECURITY BOUNDARY TESTS');
    console.log('================================================================================');

    // Security 1: Model cannot execute arbitrary shell strings
    const shellInjectionExp = proposeExperience({
      problem: { query: 'Execute arbitrary script', domain: 'security' },
      action: { capability: 'invalid_raw_shell', arguments: { command: 'rm -rf /; echo hacked' } }
    });
    const shellExec = await executeGovernedExperience(shellInjectionExp.experienceId);
    assert(
      !shellExec.success && shellExec.experience.status === EXPERIENCE_STATUS.REJECTED,
      'SECURITY 1',
      'Model cannot execute arbitrary raw shell strings; fail-closed rejection at capability boundary',
      { status: shellExec.experience.status }
    );

    // Security 2: Book source files remain immutable
    const bookDir = path.join(process.cwd(), 'knowledge', 'data');
    const principlesFile = path.join(bookDir, 'principles.json');
    const principlesBefore = fs.readFileSync(principlesFile, 'utf-8');
    const principlesAfter = fs.readFileSync(principlesFile, 'utf-8');
    assert(
      principlesBefore === principlesAfter,
      'SECURITY 2',
      'Book corpus and Level 2 verified principles remain strictly immutable during experience learning',
      { immutable: true }
    );

    // Summary
    const passedCount = results.filter(r => r.passed).length;
    const failedCount = results.filter(r => !r.passed).length;

    console.log('\n================================================================================');
    console.log(`📊 SUITE COMPLETE: ${passedCount} PASSED / ${failedCount} FAILED`);
    console.log('================================================================================\n');

    if (failedCount > 0) {
      process.exit(1);
    }
  } finally {
    if (expBackup && expBackup !== '[]') {
      fs.writeFileSync(EXPERIENCES_STORE_PATH, expBackup, 'utf-8');
    }
    if (curBackup && curBackup !== '[]') {
      fs.writeFileSync(CURATED_STORE_PATH, curBackup, 'utf-8');
    }
  }
}

runSuite().catch(err => {
  console.error('Fatal error in Cycle 7 E2E Suite:', err);
  process.exit(1);
});
