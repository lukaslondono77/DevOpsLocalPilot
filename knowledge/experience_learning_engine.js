/**
 * DevOpsLocalPilot — Cycle 7 Governed Experience Learning & Memory Promotion Engine
 * 
 * Invariant:
 * GENERATED TEXT != LEARNING
 * EMPIRICALLY VERIFIED EXPERIENCE == ELIGIBLE LEARNING
 * 
 * Core Orchestrator closing the intelligence feedback loop:
 * BOOK KNOWLEDGE -> VERIFIED PRINCIPLE -> RECOMMENDATION -> ACTION -> OBSERVATION -> VERIFICATION -> VERIFIED EXPERIENCE -> MEMORY PROMOTION -> FUTURE RETRIEVAL
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { executeCapability, validateCapabilityInvocation, resolveCapabilityKey } from './capability_registry.js';
import { verifyExperienceRecord, VERIFICATION_TYPES, VERIFICATION_STATUS } from './experience_verifier.js';
import { evaluateAndPromoteExperience, PROMOTION_STATUS } from './experience_promotion_engine.js';
import { searchKnowledgeDual, tokenizeText } from './knowledge_engine.js';

const EXPERIENCES_FILE_PATH = path.join(process.cwd(), 'knowledge', 'data', 'experiences.json');

export const EXPERIENCE_STATUS = {
  PROPOSED: 'PROPOSED',
  APPROVED_FOR_EXECUTION: 'APPROVED_FOR_EXECUTION',
  EXECUTING: 'EXECUTING',
  OBSERVED: 'OBSERVED',
  UNDER_VERIFICATION: 'UNDER_VERIFICATION',
  VERIFIED: 'VERIFIED',
  PROMOTED: 'PROMOTED',
  FAILED_EXPERIENCE: 'FAILED_EXPERIENCE',
  VERIFICATION_FAILED: 'VERIFICATION_FAILED',
  CONFLICT_DETECTED: 'CONFLICT_DETECTED',
  REVIEW_REQUIRED: 'REVIEW_REQUIRED',
  REJECTED: 'REJECTED',
  DEPRECATED: 'DEPRECATED'
};

function ensureExperienceStore() {
  const dir = path.dirname(EXPERIENCES_FILE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(EXPERIENCES_FILE_PATH)) {
    fs.writeFileSync(EXPERIENCES_FILE_PATH, JSON.stringify([], null, 2), 'utf-8');
  }
}

/**
 * Loads all experience records from disk.
 */
export function loadExperienceStore() {
  ensureExperienceStore();
  try {
    const raw = fs.readFileSync(EXPERIENCES_FILE_PATH, 'utf-8');
    return JSON.parse(raw || '[]');
  } catch (err) {
    console.error('[ExperienceLearningEngine] Error loading experiences:', err.message);
    return [];
  }
}

/**
 * Persists experience records to disk.
 */
function saveExperienceStore(records = []) {
  ensureExperienceStore();
  fs.writeFileSync(EXPERIENCES_FILE_PATH, JSON.stringify(records, null, 2), 'utf-8');
}

/**
 * Computes deterministic SHA-256 hash for an experience to prevent duplicate learning.
 */
export function computeExperienceHash(params = {}) {
  const query = (params.problem && params.problem.query) || '';
  const actionCap = (params.action && params.action.capability) || '';
  const actionArgs = JSON.stringify((params.action && params.action.arguments) || {});
  const commit = (params.project && params.project.commit) || 'HEAD';
  const retrievalHash = (params.knowledgeContext && params.knowledgeContext.retrievalHash) || '';

  const str = `${query}::${actionCap}::${actionArgs}::${commit}::${retrievalHash}`;
  return crypto.createHash('sha256').update(str).digest('hex');
}

/**
 * Capture Model Inference Output.
 * HARD INVARIANT: Generated text is classified as MODEL_INFERENCE and has ZERO authority.
 * It is NOT saved into durable memory or curated knowledge stores.
 */
export function recordModelInference(params = {}) {
  const {
    model = 'qwen2.5-coder:latest',
    modelDigest = 'dae161e27b0e90dd',
    prompt = '',
    response = '',
    query = '',
    principleIds = [],
    retrievalHash = ''
  } = params;

  const promptHash = crypto.createHash('sha256').update(prompt || '').digest('hex');
  const responseHash = crypto.createHash('sha256').update(response || '').digest('hex');

  return {
    inferenceId: `inf-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    status: 'INFERENCE',
    authority: 'NONE',
    isDurableMemory: false,
    model: model,
    modelDigest: modelDigest,
    promptHash: promptHash,
    responseHash: responseHash,
    query: query,
    principleIds: principleIds,
    retrievalHash: retrievalHash,
    recommendation: response,
    capturedAt: new Date().toISOString()
  };
}

/**
 * Propose a new experience for governed execution and verification.
 */
export function proposeExperience(options = {}) {
  const {
    problem = {},
    knowledgeContext = {},
    modelInference = {},
    action = {},
    project = {
      name: 'DevOpsLocalPilot',
      environment: 'local',
      branch: 'main',
      commit: 'HEAD'
    }
  } = options;

  const expHash = computeExperienceHash({ problem, knowledgeContext, action, project });
  const store = loadExperienceStore();

  // Check for duplicate experience
  const existing = store.find(e => e.experienceHash === expHash && e.status === EXPERIENCE_STATUS.PROMOTED);
  if (existing) {
    return {
      success: true,
      duplicate: true,
      experienceId: existing.experienceId,
      experience: existing,
      message: 'Identical verified experience already exists in memory store. Deduplication applied.'
    };
  }

  const experienceId = options.experienceId || `exp-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const now = new Date().toISOString();

  const record = {
    experienceId: experienceId,
    experienceHash: expHash,
    status: EXPERIENCE_STATUS.PROPOSED,
    createdAt: now,
    updatedAt: now,
    project: project,
    problem: {
      query: problem.query || '',
      domain: problem.domain || 'general',
      intent: problem.intent || ''
    },
    knowledgeContext: {
      principleIds: knowledgeContext.principleIds || [],
      sourceChunkIds: knowledgeContext.sourceChunkIds || [],
      bookSources: knowledgeContext.bookSources || [],
      retrievalHash: knowledgeContext.retrievalHash || ''
    },
    modelInference: {
      model: modelInference.model || '',
      modelDigest: modelInference.modelDigest || '',
      promptHash: modelInference.promptHash || '',
      responseHash: modelInference.responseHash || '',
      recommendation: modelInference.recommendation || ''
    },
    action: {
      capability: action.capability || '',
      arguments: action.arguments || {},
      executionId: null
    },
    observation: null,
    verification: null,
    learning: {
      confidence: 0.0,
      promotionEligible: false,
      promotedMemoryId: null
    }
  };

  store.unshift(record);
  saveExperienceStore(store);

  return {
    success: true,
    duplicate: false,
    experienceId: experienceId,
    experience: record
  };
}

/**
 * Execute a proposed experience through the governed capability boundary.
 */
export async function executeGovernedExperience(experienceId, options = {}) {
  const store = loadExperienceStore();
  const idx = store.findIndex(e => e.experienceId === experienceId);
  if (idx < 0) {
    return { success: false, error: `Experience ${experienceId} not found` };
  }

  const exp = store[idx];
  exp.status = EXPERIENCE_STATUS.APPROVED_FOR_EXECUTION;
  exp.updatedAt = new Date().toISOString();

  // Validate capability
  const validation = validateCapabilityInvocation(exp.action.capability, exp.action.arguments);
  if (!validation.valid) {
    exp.status = EXPERIENCE_STATUS.REJECTED;
    exp.observation = {
      exitCode: 1,
      error: validation.error,
      governance: 'VALIDATION_FAILED'
    };
    saveExperienceStore(store);
    return { success: false, error: validation.error, experience: exp };
  }

  exp.status = EXPERIENCE_STATUS.EXECUTING;
  saveExperienceStore(store);

  const startMs = Date.now();
  const execResult = await executeCapability(exp.action.capability, exp.action.arguments, options);
  const durationMs = Date.now() - startMs;

  exp.status = EXPERIENCE_STATUS.OBSERVED;
  exp.action.executionId = `exec-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  exp.observation = {
    stdout: execResult.stdout || '',
    stderr: execResult.stderr || '',
    output: execResult.output || '',
    exitCode: typeof execResult.exitCode === 'number' ? execResult.exitCode : (execResult.success ? 0 : 1),
    durationMs: durationMs,
    artifacts: execResult.artifacts || [],
    observedAt: new Date().toISOString()
  };
  exp.updatedAt = new Date().toISOString();

  saveExperienceStore(store);
  return { success: true, execution: execResult, experience: exp };
}

/**
 * Verify and promote an observed experience.
 */
export function verifyAndPromoteExperience(experienceId, requiredChecks = [], options = {}) {
  const store = loadExperienceStore();
  const idx = store.findIndex(e => e.experienceId === experienceId);
  if (idx < 0) {
    return { success: false, error: `Experience ${experienceId} not found` };
  }

  const exp = store[idx];
  exp.status = EXPERIENCE_STATUS.UNDER_VERIFICATION;
  exp.updatedAt = new Date().toISOString();

  const verifyOutcome = verifyExperienceRecord(exp, requiredChecks);
  exp.verification = verifyOutcome;

  if (!verifyOutcome.passed) {
    exp.status = EXPERIENCE_STATUS.VERIFICATION_FAILED;
    exp.learning.promotionEligible = false;
    saveExperienceStore(store);
    return {
      success: false,
      status: EXPERIENCE_STATUS.VERIFICATION_FAILED,
      reason: 'Verification checks failed.',
      verification: verifyOutcome,
      experience: exp
    };
  }

  exp.status = EXPERIENCE_STATUS.VERIFIED;

  // Run promotion engine
  const promotionOutcome = evaluateAndPromoteExperience(exp, verifyOutcome, options);

  if (promotionOutcome.promoted) {
    exp.status = EXPERIENCE_STATUS.PROMOTED;
    exp.learning.promotionEligible = true;
    exp.learning.promotedMemoryId = promotionOutcome.memoryId;
  } else if (promotionOutcome.status === PROMOTION_STATUS.CONFLICT_DETECTED) {
    exp.status = EXPERIENCE_STATUS.CONFLICT_DETECTED;
    exp.learning.conflict = promotionOutcome.conflict;
  }

  exp.updatedAt = new Date().toISOString();
  saveExperienceStore(store);

  return {
    success: promotionOutcome.promoted,
    status: exp.status,
    promotion: promotionOutcome,
    verification: verifyOutcome,
    experience: exp
  };
}

/**
 * Record an explicit negative experience (failed approach captured as a warning).
 */
export function recordNegativeExperience(options = {}) {
  const {
    problem = {},
    action = {},
    observation = {},
    failureReason = 'Execution or verification failure',
    project = { name: 'DevOpsLocalPilot', environment: 'local', commit: 'HEAD' }
  } = options;

  const experienceId = `exp-neg-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const now = new Date().toISOString();

  const record = {
    experienceId: experienceId,
    experienceHash: computeExperienceHash({ problem, action, project }),
    status: EXPERIENCE_STATUS.FAILED_EXPERIENCE,
    isNegativeExperience: true,
    createdAt: now,
    updatedAt: now,
    project: project,
    problem: problem,
    action: action,
    observation: observation,
    verification: {
      passed: false,
      status: VERIFICATION_STATUS.FAILED,
      failureReason: failureReason,
      evidenceHash: crypto.createHash('sha256').update(failureReason + JSON.stringify(observation)).digest('hex'),
      verifiedAt: now
    },
    learning: {
      confidence: 1.0,
      promotionEligible: true,
      promotedMemoryId: null
    }
  };

  const store = loadExperienceStore();
  store.unshift(record);
  saveExperienceStore(store);

  // Promote as cautionary negative memory
  const promoRes = evaluateAndPromoteExperience(record, record.verification);
  if (promoRes.promoted) {
    record.learning.promotedMemoryId = promoRes.memoryId;
    saveExperienceStore(store);
  }

  return {
    success: true,
    experienceId: experienceId,
    memoryId: promoRes.memoryId,
    record: record
  };
}

/**
 * Retrieve verified project experiences matching a query.
 */
export function retrieveRelevantExperiences(query = '', options = {}) {
  if (!query || typeof query !== 'string') return [];

  const topK = options.topK || 3;
  const store = loadExperienceStore();

  const queryTokens = tokenizeText(query);
  if (queryTokens.length === 0) return [];

  const matched = [];

  for (const exp of store) {
    if (exp.status !== EXPERIENCE_STATUS.PROMOTED && exp.status !== EXPERIENCE_STATUS.FAILED_EXPERIENCE) {
      continue;
    }

    const problemText = ((exp.problem && exp.problem.query) || '') + ' ' + ((exp.problem && exp.problem.domain) || '');
    const actionText = (exp.action && exp.action.capability) || '';
    const observationText = (exp.observation && (exp.observation.stdout || exp.observation.output || exp.observation.stderr)) || '';
    const fullExpText = `${problemText} ${actionText} ${observationText}`.toLowerCase();

    let matches = 0;
    for (const token of queryTokens) {
      if (fullExpText.includes(token)) {
        matches++;
      }
    }

    const matchRatio = matches / queryTokens.length;

    // Strict Relevance Gate: At least 2 token matches or >= 35% keyword overlap
    if ((matches >= 2) || (queryTokens.length === 1 && matches === 1) || (matchRatio >= 0.35 && matches >= 1)) {
      matched.push({
        experienceId: exp.experienceId,
        status: exp.status,
        isNegative: Boolean(exp.isNegativeExperience),
        score: matches + matchRatio,
        problem: exp.problem,
        action: exp.action,
        observation: exp.observation,
        verification: exp.verification,
        promotedMemoryId: exp.learning ? exp.learning.promotedMemoryId : null,
        project: exp.project
      });
    }
  }

  // Sort by score descending
  matched.sort((a, b) => b.score - a.score);
  return matched.slice(0, topK);
}

export const ONTOLOGICAL_BADGES = {
  BOOK: '📚 [BOOK]',
  PRINCIPLE: '🧭 [PRINCIPLE]',
  EXPERIENCE: '🧠 [EXPERIENCE]',
  WARNING: '⚠️ [WARNING]',
  STALE: '🔄 [STALE]',
  INFERENCE: '💡 [INFERENCE]',
  VERIFIED: '✅ [VERIFIED]'
};

/**
 * Formats a structured Epistemic Provenance Card for any knowledge item or model inference.
 */
export function formatEpistemicProvenanceCard(category, metadata = {}) {
  switch (category) {
    case 'EXPERIENCE':
      return `🧠 [EXPERIENCE]\n` +
        `  ID: ${metadata.id || metadata.experienceId}\n` +
        `  Scope: ${metadata.project ? `${metadata.project.environment} / ${metadata.project.name}` : metadata.scope || 'production'}\n` +
        `  Commit: ${metadata.project ? metadata.project.commit : metadata.commit || 'HEAD'}\n` +
        `  Verified: ${metadata.verificationSummary || 'Passed required checks'}\n` +
        `  Evidence Hash: ${metadata.evidenceHash || (metadata.verification ? metadata.verification.evidenceHash : 'VERIFIED')}\n` +
        `  Status: VERIFIED_PERSISTENT`;

    case 'WARNING':
      return `⚠️ [WARNING]\n` +
        `  ID: ${metadata.id || metadata.experienceId}\n` +
        `  Attempted Action: ${metadata.action ? metadata.action.capability : metadata.attempted || 'Action'}\n` +
        `  Scope: ${metadata.project ? `${metadata.project.environment} / ${metadata.project.name}` : metadata.scope || 'production'}\n` +
        `  Observed Failure: ${metadata.failureReason || (metadata.observation ? metadata.observation.stderr : 'Failed execution')}\n` +
        `  Status: VERIFIED_NEGATIVE_EXPERIENCE (DO NOT REPEAT)`;

    case 'STALE':
      return `🔄 [STALE EXPERIENCE]\n` +
        `  ID: ${metadata.id || metadata.experienceId}\n` +
        `  Drift Score: ${metadata.stalenessScore || '0.50+'}\n` +
        `  Drift Reason: ${metadata.reasons ? metadata.reasons.join(', ') : 'Environment changed'}\n` +
        `  Status: REVALIDATION_REQUIRED (DO NOT TRUST BLINDLY)`;

    case 'INFERENCE':
      return `💡 [INFERENCE]\n` +
        `  Model: ${metadata.model || 'local-llm'}\n` +
        `  Authority: NONE (Non-authoritative proposal)\n` +
        `  Based On: ${metadata.basedOn || 'Book Literature + Verified Principles'}\n` +
        `  Verification: NOT YET PERFORMED (Requires governed execution + verification)`;

    case 'PRINCIPLE':
      return `🧭 [PRINCIPLE]\n` +
        `  ID: ${metadata.id}\n` +
        `  Statement: "${metadata.statement}"\n` +
        `  Source Book: ${metadata.sourceBook} (${metadata.author})\n` +
        `  Tradeoffs: ${metadata.tradeoffs}\n` +
        `  Authority: LEVEL_2_VERIFIED_RULE`;

    case 'BOOK':
      return `📚 [BOOK]\n` +
        `  Book: ${metadata.bookTitle} by ${metadata.author}\n` +
        `  Section: ${metadata.section}\n` +
        `  Authority: LEVEL_1_IMMUTABLE_LITERATURE`;

    default:
      return `[UNKNOWN EPISTEMIC CARD]`;
  }
}

/**
 * Formats a clean, prominent top-level status banner for every response.
 */
export function formatOntologicalSummaryBanner(meta = {}) {
  const parts = [];
  if (meta.hasBook) parts.push('📚 BOOK');
  if (meta.hasPrinciple) parts.push('🧭 PRINCIPLE');
  if (meta.hasExperience) parts.push('🧠 EXPERIENCE');
  if (meta.hasWarning) parts.push('⚠️ WARNING');
  if (meta.isStale) parts.push('🔄 STALE');
  if (meta.isInference !== false) parts.push('💡 INFERENCE');
  if (meta.isVerified) parts.push('✅ VERIFIED');

  return parts.length > 0 ? `[STATUS: ${parts.join(' | ')}]` : '[STATUS: 💡 INFERENCE]';
}

/**
 * Closed-Loop Prompt Context Assembler.
 * Builds the complete 5-layer prompt with strict ontological source separation.
 */
export async function buildClosedLoopPromptContext(query, options = {}) {
  // 1. Retrieve Books & Principles via Dual Engine
  const dualResults = searchKnowledgeDual(query, {
    topK: options.topKChunks || 3,
    maxPrinciples: options.maxPrinciples || 3
  });

  // 2. Retrieve Verified Project Experiences
  const relevantExperiences = retrieveRelevantExperiences(query, { topK: 3 });

  // 3. Assemble Prompt Sections with Clear Ontological Demarcation
  let contextText = '';

  // Level 1 & 2: Books & Principles
  if (dualResults.principles && dualResults.principles.length > 0) {
    contextText += `\n🧭 [PRINCIPLE (LEVEL 2 - DISTILLED ENGINEERING RULE)]\n`;
    for (const p of dualResults.principles) {
      contextText += `- Principle ${p.id}: "${p.statement}"\n` +
        `  Source Book: ${p.sourceBook} (${p.author})\n` +
        `  Tradeoffs: ${p.tradeoffs}\n` +
        `  Authority: LEVEL_2_VERIFIED_RULE\n`;
    }
  }

  if (dualResults.chunks && dualResults.chunks.length > 0) {
    contextText += `\n📚 [BOOK (LEVEL 1 - IMMUTABLE LITERATURE)]\n`;
    for (const c of dualResults.chunks) {
      contextText += `--- ${c.bookTitle} by ${c.author} (${c.section}) ---\n${c.content.substring(0, 400)}\n`;
    }
  }

  // Level 5: Verified Project Experiences & Negative Lessons
  if (relevantExperiences && relevantExperiences.length > 0) {
    const positiveExps = relevantExperiences.filter(e => !e.isNegative);
    const negativeExps = relevantExperiences.filter(e => e.isNegative);

    if (positiveExps.length > 0) {
      contextText += `\n🧠 [EXPERIENCE (LEVEL 5 - EMPIRICALLY VERIFIED PROJECT LESSON)]\n`;
      for (const e of positiveExps) {
        contextText += `- Experience ${e.experienceId}: Context "${e.problem.query}"\n` +
          `  Scope: ${e.project.environment} / ${e.project.name} | Commit: ${e.project.commit}\n` +
          `  Action Taken: Capability "${e.action.capability}"\n` +
          `  Observation: ${(e.observation.stdout || e.observation.output || '').substring(0, 180)}\n` +
          `  Verification: Passed (Evidence Hash: ${e.verification ? e.verification.evidenceHash.substring(0, 16) : 'VERIFIED'})\n` +
          `  Status: VERIFIED_PERSISTENT\n`;
      }
    }

    if (negativeExps.length > 0) {
      contextText += `\n⚠️ [WARNING (LEVEL 5 - PREVIOUSLY VERIFIED FAILURE / CAUTION)]\n`;
      for (const e of negativeExps) {
        contextText += `- Caution (${e.experienceId}): Attempted "${e.action.capability}" under "${e.problem.query}" failed.\n` +
          `  Scope: ${e.project.environment} / ${e.project.name} | Commit: ${e.project.commit}\n` +
          `  Observed Failure: ${(e.observation.stderr || e.observation.output || e.verification.failureReason || '').substring(0, 150)}\n` +
          `  Status: VERIFIED_NEGATIVE_EXPERIENCE (DO NOT REPEAT)\n`;
      }
    }
  }

  const hasPositive = relevantExperiences.some(e => !e.isNegative);
  const hasNegative = relevantExperiences.some(e => e.isNegative);

  const statusBanner = formatOntologicalSummaryBanner({
    hasBook: (dualResults.chunks || []).length > 0,
    hasPrinciple: (dualResults.principles || []).length > 0,
    hasExperience: hasPositive,
    hasWarning: hasNegative,
    isStale: false,
    isInference: true,
    isVerified: false
  });

  return {
    query: query,
    context: contextText.trim(),
    statusBanner: statusBanner,
    principlesCount: (dualResults.principles || []).length,
    chunksCount: (dualResults.chunks || []).length,
    experiencesCount: relevantExperiences.length,
    hasProjectExperience: relevantExperiences.length > 0,
    relevantExperiences: relevantExperiences
  };
}
