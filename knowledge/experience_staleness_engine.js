/**
 * DevOpsLocalPilot — Cycle 10 Experience Staleness & Revalidation Engine
 * 
 * Invariant:
 * Stored project experiences are scoped to specific environmental baselines.
 * When the operating environment drifts (e.g. Node version, OS, container runtime),
 * older experiences must be assessed for staleness and reverified rather than
 * blindly treated as perpetually true.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  loadExperienceStore,
  EXPERIENCE_STATUS
} from './experience_learning_engine.js';
import { verifyExperienceRecord, VERIFICATION_TYPES, VERIFICATION_STATUS } from './experience_verifier.js';
import { evaluateAndPromoteExperience } from './experience_promotion_engine.js';

const EXPERIENCES_FILE_PATH = path.join(process.cwd(), 'knowledge', 'data', 'experiences.json');

export const STALENESS_THRESHOLDS = {
  FRESH: 0.25,
  REVIEW_RECOMMENDED: 0.50,
  STALE: 0.75
};

/**
 * Cleanly parse a semantic version string (e.g. 'v20.11.1', '22.4.0', '18.0')
 * into numeric major, minor, and patch components.
 */
export function parseSemver(versionStr) {
  if (!versionStr || typeof versionStr !== 'string') {
    return { major: 0, minor: 0, patch: 0, isValid: false };
  }
  const match = versionStr.trim().match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/i);
  if (!match) {
    return { major: 0, minor: 0, patch: 0, isValid: false };
  }
  return {
    major: parseInt(match[1], 10) || 0,
    minor: match[2] !== undefined ? parseInt(match[2], 10) : 0,
    patch: match[3] !== undefined ? parseInt(match[3], 10) : 0,
    isValid: true
  };
}

/**
 * Compares stored project metadata with current environment to evaluate staleness.
 * 
 * @param {Object} experience - Stored experience record
 * @param {Object} currentEnv - Current system environment metadata
 * @returns {Object} Staleness assessment { stalenessScore: number, isStale: boolean, reasons: Array }
 */
export function evaluateExperienceStaleness(experience = {}, currentEnv = {}) {
  if (!experience || !experience.project) {
    return { stalenessScore: 0.0, isStale: false, reasons: [] };
  }

  const expProject = experience.project || {};
  let driftScore = 0.0;
  const reasons = [];

  // 1. Runtime / Engine Version Drift (e.g. Node v18 vs Node v22)
  if (expProject.runtimeVersion && currentEnv.runtimeVersion) {
    if (expProject.runtimeVersion !== currentEnv.runtimeVersion) {
      const expSemver = parseSemver(expProject.runtimeVersion);
      const currSemver = parseSemver(currentEnv.runtimeVersion);

      if (expSemver.isValid && currSemver.isValid) {
        const majorDiff = Math.abs(currSemver.major - expSemver.major);
        const minorDiff = Math.abs(currSemver.minor - expSemver.minor);

        if (majorDiff >= 2) {
          driftScore += 0.40;
          reasons.push(`Major runtime version upgrade (${expProject.runtimeVersion} -> ${currentEnv.runtimeVersion})`);
        } else if (majorDiff === 1) {
          driftScore += 0.20;
          reasons.push(`Single major runtime step (${expProject.runtimeVersion} -> ${currentEnv.runtimeVersion})`);
        } else if (minorDiff >= 3) {
          driftScore += 0.10;
          reasons.push(`Significant minor runtime version shift (${expProject.runtimeVersion} -> ${currentEnv.runtimeVersion})`);
        }
      }
    }
  }

  // 2. Commit Version Distance
  if (expProject.commit && currentEnv.commit && expProject.commit !== currentEnv.commit) {
    driftScore += 0.15;
    reasons.push(`Commit version difference (recorded on ${expProject.commit}, current is ${currentEnv.commit})`);
  }

  // 3. Environment Target Drift (e.g. staging vs production)
  if (expProject.environment && currentEnv.environment && expProject.environment !== currentEnv.environment) {
    driftScore += 0.25;
    reasons.push(`Environment target mismatch (${expProject.environment} vs ${currentEnv.environment})`);
  }

  // 4. Age Decay (e.g. older than 30 days)
  const createdAt = new Date(experience.createdAt || Date.now()).getTime();
  const now = currentEnv.now ? new Date(currentEnv.now).getTime() : Date.now();
  const ageDays = Math.floor((now - createdAt) / (1000 * 60 * 60 * 24));

  if (ageDays > 30) {
    driftScore += 0.20;
    reasons.push(`Experience age is ${ageDays} days (>30 day revalidation window)`);
  }

  const finalScore = Math.min(1.0, Math.round(driftScore * 100) / 100);
  const isStale = finalScore >= STALENESS_THRESHOLDS.STALE;
  const reviewRequired = finalScore >= STALENESS_THRESHOLDS.REVIEW_RECOMMENDED;

  return {
    experienceId: experience.experienceId,
    stalenessScore: finalScore,
    isStale: isStale,
    reviewRequired: reviewRequired,
    reasons: reasons,
    evaluatedAt: new Date().toISOString()
  };
}

/**
 * Triggers a revalidation workflow on a stale experience.
 * 
 * @param {string} experienceId - Target experience to reverify
 * @param {Object} freshObservation - New empirical observation captured under current environment
 * @param {Array} requiredChecks - Verification checks to execute
 * @param {Object} currentEnv - Current environment metadata
 * @returns {Object} Revalidation outcome
 */
export function revalidateExperience(experienceId, freshObservation = {}, requiredChecks = [], currentEnv = {}) {
  const store = loadExperienceStore();
  const idx = store.findIndex(e => e.experienceId === experienceId);
  if (idx < 0) {
    return { success: false, error: `Experience ${experienceId} not found` };
  }

  const exp = store[idx];
  exp.status = EXPERIENCE_STATUS.UNDER_VERIFICATION;
  exp.observation = freshObservation;
  exp.project = {
    ...exp.project,
    ...currentEnv,
    revalidatedAt: new Date().toISOString()
  };

  const verifyOutcome = verifyExperienceRecord(exp, requiredChecks);
  exp.verification = verifyOutcome;

  if (!verifyOutcome.passed) {
    exp.status = EXPERIENCE_STATUS.VERIFICATION_FAILED;
    exp.learning.promotionEligible = false;
    fs.writeFileSync(EXPERIENCES_FILE_PATH, JSON.stringify(store, null, 2), 'utf-8');

    return {
      success: false,
      status: EXPERIENCE_STATUS.VERIFICATION_FAILED,
      reason: 'Revalidation failed under current environment.',
      verification: verifyOutcome,
      experience: exp
    };
  }

  exp.status = EXPERIENCE_STATUS.PROMOTED;
  exp.learning.promotionEligible = true;
  fs.writeFileSync(EXPERIENCES_FILE_PATH, JSON.stringify(store, null, 2), 'utf-8');

  // Promote updated record
  const promoOutcome = evaluateAndPromoteExperience(exp, verifyOutcome);

  return {
    success: true,
    status: EXPERIENCE_STATUS.PROMOTED,
    revalidated: true,
    memoryId: promoOutcome.memoryId,
    verification: verifyOutcome,
    experience: exp
  };
}
