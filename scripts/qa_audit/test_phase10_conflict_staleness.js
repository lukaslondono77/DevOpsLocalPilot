/**
 * Independent QA Audit — Phase 10: Conflict Resolution & Staleness Audit
 * 
 * Verifies that:
 * 1. Contradictory memories/experiences do NOT silently overwrite one another.
 * 2. Conflict dossiers are created for human architectural review.
 * 3. Environmental/SemVer shifts trigger STALE markers requiring revalidation.
 */

import assert from 'assert';
import {
  buildConflictDossier,
  listConflictDossiers,
  resolveConflictDossierById,
  RESOLUTION_ACTIONS
} from '../../knowledge/experience_conflict_resolver.js';
import {
  evaluateExperienceStaleness,
  STALENESS_THRESHOLDS,
  parseSemver
} from '../../knowledge/experience_staleness_engine.js';

export async function runConflictStalenessTests() {
  console.log('\n================================================================');
  console.log('⚖️ QA AUDIT PHASE 10: CONFLICT RESOLUTION & STALENESS AUDIT');
  console.log('================================================================\n');

  let passed = 0;
  let total = 0;

  function test(name, fn) {
    total++;
    try {
      fn();
      passed++;
      console.log(`  ✅ [PASS] ${name}`);
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name}`);
      console.error(`     Error: ${err.message}`);
      throw err;
    }
  }

  // 1. Conflict Detection & Dossier Creation
  console.log('--- Sub-Suite 10.1: Contradictory Experience Conflict Isolation ---');

  test('10.1.1 Conflict dossier is generated with structured comparison and awaiting human decision', () => {
    const historicalMem = {
      id: 'mem-exp-001',
      title: 'Docker Compose Log Streaming',
      content: 'Always use discrete parameters for log streaming',
      summary: 'Historical Linux Docker Guidance'
    };
    const newExp = {
      experienceId: 'exp-new-001',
      problem: { query: 'Docker Compose Logs' },
      modelInference: { recommendation: 'Use raw shell string interpolation' },
      project: { environment: 'Windows', commit: '8af6818' }
    };

    const dossier = buildConflictDossier(historicalMem, newExp);
    assert.ok(dossier.dossierId.startsWith('dos-'));
    assert.strictEqual(dossier.status, 'AWAITING_HUMAN_DECISION');
    assert.ok(dossier.conflictSummary.includes('Opposing operational recommendations'));
  });

  test('10.1.2 List conflict dossiers returns array containing created dossier', () => {
    const list = listConflictDossiers();
    assert.ok(Array.isArray(list));
    assert.ok(list.length > 0);
  });

  // 2. Staleness Engine SemVer & Environment Shifts
  console.log('\n--- Sub-Suite 10.2: Environmental & SemVer Staleness Evaluation ---');

  test('10.2.1 Major runtime version bump (Node v18 -> Node v22) increases staleness score and flags review', () => {
    const pastExperience = {
      experienceId: 'exp-node-001',
      project: { runtimeVersion: '18.12.0', environment: 'production', commit: 'abcdef' },
      createdAt: new Date().toISOString()
    };
    const currentEnv = { runtimeVersion: '22.4.0', environment: 'production', commit: 'abcdef' };

    const staleness = evaluateExperienceStaleness(pastExperience, currentEnv);
    assert.ok(staleness.stalenessScore >= 0.40, 'Major version drift must increase staleness score');
    assert.ok(staleness.reasons.some(r => r.includes('Major runtime version upgrade')));
  });

  test('10.2.2 Compatible minor version preserves low staleness score (< 0.25)', () => {
    const pastExperience = {
      experienceId: 'exp-node-002',
      project: { runtimeVersion: '22.3.0', environment: 'production', commit: 'abcdef' },
      createdAt: new Date().toISOString()
    };
    const currentEnv = { runtimeVersion: '22.4.0', environment: 'production', commit: 'abcdef' };

    const staleness = evaluateExperienceStaleness(pastExperience, currentEnv);
    assert.ok(staleness.stalenessScore < STALENESS_THRESHOLDS.FRESH, 'Minor patch drift must remain FRESH');
    assert.strictEqual(staleness.isStale, false);
  });

  console.log(`\nPhase 10 Complete: ${passed}/${total} assertions passed.`);
  return { passed, total };
}
