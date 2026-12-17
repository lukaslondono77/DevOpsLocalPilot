/**
 * DevOpsLocalPilot — Cycle 7 Experience Promotion Engine
 * 
 * Invariant:
 * GENERATED TEXT != LEARNING
 * EMPIRICALLY VERIFIED EXPERIENCE == ELIGIBLE LEARNING
 * 
 * Evaluates verified experiences against promotion policies, detects conflicts
 * without overwriting historical records, and promotes eligible verified experiences
 * into durable curated project memory.
 */

import crypto from 'crypto';
import {
  loadCuratedKnowledgeStore,
  saveCuratedKnowledgeRecord,
  SOURCE_TYPES,
  TRUST_STATUS
} from './curated_memory_engine.js';

export const PROMOTION_STATUS = {
  PROMOTED: 'PROMOTED',
  PROMOTION_REJECTED: 'PROMOTION_REJECTED',
  CONFLICT_DETECTED: 'CONFLICT_DETECTED',
  REVIEW_REQUIRED: 'REVIEW_REQUIRED',
  NEGATIVE_EXPERIENCE_RECORDED: 'NEGATIVE_EXPERIENCE_RECORDED'
};

/**
 * Detects whether a proposed experience contradicts existing project memories.
 * 
 * @param {Object} experience - The experience under evaluation
 * @param {Array} existingMemories - Currently loaded curated knowledge records
 * @returns {Object} Conflict assessment { hasConflict: boolean, conflictingRecord: Object }
 */
export function detectMemoryConflicts(experience = {}, existingMemories = []) {
  if (!experience || !experience.problem) {
    return { hasConflict: false, conflictingRecord: null };
  }

  const query = (experience.problem.query || '').toLowerCase();
  const domain = (experience.problem.domain || '').toLowerCase();
  const recommendation = (experience.modelInference ? experience.modelInference.recommendation : '').toLowerCase();

  for (const mem of existingMemories) {
    if (mem.trust && (mem.trust.status === TRUST_STATUS.DEPRECATED || mem.trust.status === TRUST_STATUS.REJECTED)) {
      continue;
    }

    const memTitle = (mem.title || '').toLowerCase();
    const memContent = (mem.content || '').toLowerCase();

    // Check if memory is on the exact same subject / domain
    const sameDomain = domain && (mem.topics || []).some(t => t.toLowerCase().includes(domain) || domain.includes(t.toLowerCase()));
    const titleMatch = memTitle && query && (memTitle.includes(query) || query.includes(memTitle));

    if (sameDomain || titleMatch) {
      // Check for contradiction keywords (e.g., "remove X" vs "do not remove X", "enable Y" vs "disable Y", "executed/passed" vs "disable/remove")
      const isPositiveVerifiedMem = memContent.includes('verified project experience') || memContent.includes('passed') || memContent.includes('executed');
      const memRecommendsEnable = isPositiveVerifiedMem || memContent.includes('enable') || memContent.includes('required') || memContent.includes('keep');
      const expRecommendsDisable = recommendation.includes('disable') || recommendation.includes('drop') || recommendation.includes('remove') || recommendation.includes('opposing');

      const memRecommendsDisable = memContent.includes('disable') || memContent.includes('drop') || memContent.includes('remove') || memContent.includes('negative lesson');
      const expRecommendsEnable = recommendation.includes('enable') || recommendation.includes('required') || recommendation.includes('keep') || recommendation.includes('execute');

      if ((memRecommendsEnable && expRecommendsDisable) || (memRecommendsDisable && expRecommendsEnable)) {
        return {
          hasConflict: true,
          conflictingRecord: {
            id: mem.id,
            title: mem.title,
            content: mem.content,
            trustStatus: mem.trust ? mem.trust.status : null,
            createdAt: mem.timestamps ? mem.timestamps.createdAt : null
          },
          reason: `Contradiction detected on topic "${mem.title}": existing memory and new experience propose opposing operational actions.`
        };
      }
    }
  }

  return { hasConflict: false, conflictingRecord: null };
}

/**
 * Evaluates and promotes a verified experience into durable project memory.
 * 
 * @param {Object} experience - The experience record (must be VERIFIED)
 * @param {Object} verificationResult - Output from experience_verifier.js
 * @param {Object} options - Custom promotion policy options
 * @returns {Object} Outcome of promotion evaluation
 */
export function evaluateAndPromoteExperience(experience = {}, verificationResult = {}, options = {}) {
  // Hard Invariant Check: Verification MUST be passed
  if (!verificationResult || !verificationResult.passed) {
    return {
      promoted: false,
      status: PROMOTION_STATUS.PROMOTION_REJECTED,
      reason: 'Experience did not pass all required verification gates. Unverified claims cannot be promoted.',
      memoryId: null
    };
  }

  // Handle Negative Experiences separately
  if (experience.isNegativeExperience || experience.status === 'FAILED_EXPERIENCE') {
    const memoryId = `mem-neg-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const title = `[CAUTION] Negative Experience: ${experience.problem ? experience.problem.intent || experience.problem.query : 'Observed Failure'}`;
    const content = `[VERIFIED NEGATIVE LESSON]\n` +
      `Problem: ${experience.problem ? experience.problem.query : 'Unknown'}\n` +
      `Attempted Action: ${experience.action ? experience.action.capability : 'Unknown'}\n` +
      `Failure Observed: ${experience.observation ? experience.observation.stderr || experience.observation.output : 'Execution failure'}\n` +
      `Scope: ${experience.project ? experience.project.environment || 'Project' : 'General'} (Commit: ${experience.project ? experience.project.commit || 'HEAD' : 'HEAD'})\n` +
      `Verified Evidence Hash: ${verificationResult.evidenceHash}\n` +
      `Warning: Avoid repeating this configuration without addressing the root cause.`;

    saveCuratedKnowledgeRecord({
      id: memoryId,
      title: title,
      content: content,
      summary: `Cautionary lesson: Attempted action failed verification under ${experience.project ? experience.project.environment : 'local'}.`,
      sourceType: SOURCE_TYPES.PROJECT,
      sourceName: `Verified Negative Project Experience (${experience.experienceId})`,
      author: 'DevOpsLocalPilot Verifier',
      status: TRUST_STATUS.VERIFIED,
      tags: ['negative-experience', 'caution', 'learned-failure'],
      topics: experience.problem && experience.problem.domain ? [experience.problem.domain] : ['devops']
    });

    return {
      promoted: true,
      isNegativeExperience: true,
      status: PROMOTION_STATUS.NEGATIVE_EXPERIENCE_RECORDED,
      memoryId: memoryId,
      experienceId: experience.experienceId,
      reason: 'Negative experience captured and stored as durable cautionary guidance.'
    };
  }

  // Load existing memories to evaluate conflict
  const existingMemories = loadCuratedKnowledgeStore();
  const conflictCheck = detectMemoryConflicts(experience, existingMemories);

  if (conflictCheck.hasConflict) {
    return {
      promoted: false,
      status: PROMOTION_STATUS.CONFLICT_DETECTED,
      reviewRequired: true,
      conflict: conflictCheck,
      reason: conflictCheck.reason,
      memoryId: null,
      experienceId: experience.experienceId
    };
  }

  // Build durable memory record from verified experience
  const memoryId = `mem-exp-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const problemTitle = experience.problem ? experience.problem.intent || experience.problem.query : 'Verified Engineering Action';
  const title = `Verified Experience: ${problemTitle.substring(0, 70)}`;
  
  const capabilityName = experience.action ? experience.action.capability : 'capability';
  const domain = experience.problem ? experience.problem.domain : 'general';
  const observationSummary = experience.observation ? (experience.observation.stdout || experience.observation.output || '').substring(0, 300) : 'Action completed';
  const principleUsed = experience.knowledgeContext && experience.knowledgeContext.principleIds ? experience.knowledgeContext.principleIds.join(', ') : 'Verified Engineering Practice';

  const content = `[VERIFIED PROJECT EXPERIENCE]\n` +
    `Experience ID: ${experience.experienceId}\n` +
    `Problem Context: ${experience.problem ? experience.problem.query : ''}\n` +
    `Governed Action: Executed capability "${capabilityName}" with verified parameters.\n` +
    `Objective Observation: ${observationSummary}\n` +
    `Verification: Passed ${verificationResult.checksCount}/${verificationResult.checksCount} verification checks (Evidence Hash: ${verificationResult.evidenceHash}).\n` +
    `Grounded Principle: ${principleUsed}\n` +
    `Project Scope: ${experience.project ? experience.project.name || 'DevOpsLocalPilot' : 'Project'} | Env: ${experience.project ? experience.project.environment || 'local' : 'local'} | Commit: ${experience.project ? experience.project.commit || 'HEAD' : 'HEAD'}\n` +
    `Verified At: ${verificationResult.verifiedAt}`;

  const saveRes = saveCuratedKnowledgeRecord({
    id: memoryId,
    title: title,
    content: content,
    summary: `Verified execution of ${capabilityName} under ${domain}. Verification passed.`,
    sourceType: SOURCE_TYPES.PROJECT,
    sourceName: `Verified Project Experience (${experience.experienceId})`,
    author: 'DevOpsLocalPilot Experience Verifier',
    status: TRUST_STATUS.VERIFIED,
    score: 1.0,
    tags: ['project-experience', 'verified-learning', domain],
    topics: [domain, 'verified-experience']
  });

  return {
    promoted: true,
    status: PROMOTION_STATUS.PROMOTED,
    memoryId: memoryId,
    experienceId: experience.experienceId,
    evidenceHash: verificationResult.evidenceHash,
    memoryRecord: saveRes.record
  };
}
