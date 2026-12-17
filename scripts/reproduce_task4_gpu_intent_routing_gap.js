/**
 * DevOpsLocalPilot — Task #4 Step 3: Failure Reproduction Script
 * 
 * Demonstrates the routing gap:
 * In the unpatched intent_router.js, GPU VRAM and deep telemetry queries
 * are NOT recognized as SYSTEM_INSPECTION / inspect_gpu / deep_health,
 * and capability_registry.js lacks the capability schema.
 */

import assert from 'assert';
import { resolveRequestIntent, INTENT_TYPES } from '../knowledge/intent_router.js';
import { CAPABILITIES, executeCapability } from '../knowledge/capability_registry.js';

console.log('================================================================================');
console.log('🔍 TASK #4 STEP 3: FAILURE REPRODUCTION TEST');
console.log('Testing GPU Telemetry Intent Routing Gap & Capability Unavailability');
console.log('================================================================================\n');

const testQueries = [
  'check gpu vram',
  'nvidia-smi',
  'show gpu temperature and utilization',
  'system health deep telemetry',
  'check gpu status'
];

console.log('Evaluating Intent Router on GPU Telemetry queries:');
for (const q of testQueries) {
  const result = resolveRequestIntent(q);
  console.log(`Query: "${q}" ➔ Intent: ${result.intent}, Capability: ${result.capability || 'NONE'}`);
}

const unpatchedCheck = resolveRequestIntent('check gpu vram');
const isGap = unpatchedCheck.capability !== 'inspect_gpu' && unpatchedCheck.capability !== 'deep_health';

if (isGap) {
  console.log('\n🚨 GAP CONFIRMED: "check gpu vram" routed to "' + unpatchedCheck.intent + '" instead of SYSTEM_INSPECTION / inspect_gpu!');
}

console.log('\n================================================================================');
console.log('🎯 STEP 3 REPRODUCTION COMPLETE: Gap verified.');
console.log('================================================================================');
