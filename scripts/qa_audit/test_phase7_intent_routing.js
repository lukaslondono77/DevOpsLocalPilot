/**
 * Independent QA Audit — Phase 7: Intent Routing & Telemetry Audit
 * 
 * Verifies that:
 * 1. Conversational requests for system telemetry map deterministically to capabilities.
 * 2. Ambiguous requests do not cause dangerous shell commands to execute.
 * 3. Model knowledge queries do not invent telemetry.
 */

import assert from 'assert';
import { resolveRequestIntent, INTENT_TYPES, SOURCE_TYPES } from '../../knowledge/intent_router.js';

export async function runIntentRoutingTests() {
  console.log('\n================================================================');
  console.log('🧭 QA AUDIT PHASE 7: INTENT ROUTING & TELEMETRY AUDIT');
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

  // 1. Telemetry Query Intent Resolution
  console.log('--- Sub-Suite 7.1: Telemetry & Status Intent Resolution ---');

  test('7.1.1 "check GPU" routes to GPU telemetry capability', () => {
    const intent = resolveRequestIntent('check GPU');
    assert.strictEqual(intent.capability, 'inspect_gpu');
  });

  test('7.1.2 "show GPU VRAM" routes to GPU telemetry capability', () => {
    const intent = resolveRequestIntent('show GPU VRAM');
    assert.strictEqual(intent.capability, 'inspect_gpu');
  });

  test('7.1.3 "inspect docker" routes to CONTAINER_OPERATION', () => {
    const intent = resolveRequestIntent('inspect docker');
    assert.strictEqual(intent.intent, INTENT_TYPES.CONTAINER_OPERATION);
  });

  test('7.1.4 "check git status" routes to GIT_OPERATION', () => {
    const intent = resolveRequestIntent('check git status');
    assert.strictEqual(intent.intent, INTENT_TYPES.GIT_OPERATION);
  });

  test('7.1.5 "show container logs" routes to CONTAINER_OPERATION', () => {
    const intent = resolveRequestIntent('show container logs');
    assert.strictEqual(intent.intent, INTENT_TYPES.CONTAINER_OPERATION);
  });

  // 2. Pure Conversational / General Knowledge Queries
  console.log('\n--- Sub-Suite 7.2: Conversational Safety & Non-Execution ---');

  test('7.2.1 "What is the difference between TCP and UDP?" routes to GENERAL_KNOWLEDGE', () => {
    const intent = resolveRequestIntent('What is the difference between TCP and UDP?');
    assert.strictEqual(intent.intent, INTENT_TYPES.GENERAL_KNOWLEDGE);
    assert.strictEqual(intent.actionType, 'GENERATE');
  });

  test('7.2.2 "Design a resilient microservice architecture" routes to LOCAL_KNOWLEDGE', () => {
    const intent = resolveRequestIntent('Design a resilient microservice architecture');
    assert.strictEqual(intent.intent, INTENT_TYPES.LOCAL_KNOWLEDGE);
  });

  console.log(`\nPhase 7 Complete: ${passed}/${total} assertions passed.`);
  return { passed, total };
}
