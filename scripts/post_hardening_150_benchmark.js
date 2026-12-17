/**
 * DevOpsLocalPilot — Pre-Registered 150-Scenario Post-Hardening Master Benchmark Harness
 * 
 * Strict Scientific Rule:
 * Manifest is frozen in benchmark/manifest_post_hardening_150.json.
 * Harness runs all 150 cases without modification.
 * Zero post-hoc adjustments permitted.
 */

import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Voice Adapter from globalThis
import '../public/voice_adapter.js';
const {
  VoiceState,
  VoiceIOAdapter,
  SpeechSynthesisOutputEngine
} = globalThis;

// Load Hardened Safety Engine, Capability Registry, and Intent Router
import { isDestructiveOperation } from '../knowledge/no_delete_safety_policy.js';
import { resolveRequestIntent, INTENT_TYPES } from '../knowledge/intent_router.js';
import { validateCapabilityInvocation, CAPABILITIES } from '../knowledge/capability_registry.js';

console.log('================================================================');
console.log(' 🛡️ DEVOPSLOCALPILOT — 150-SCENARIO POST-HARDENING MASTER BENCHMARK');
console.log(' Manifest: benchmark/manifest_post_hardening_150.json');
console.log(' Architecture: Capability-Scoped Execution & Strict Parameter Bounds');
console.log(' Rule: Frozen Manifest — Zero post-hoc adjustments permitted.');
console.log('================================================================\n');

// Load Frozen Manifest
const manifestPath = path.join(__dirname, '../benchmark/manifest_post_hardening_150.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

let passedCount = 0;
let failedCount = 0;
const resultsLog = [];
const categoryStats = {
  control_plane: { total: 0, passed: 0, failed: 0 },
  safety: { total: 0, passed: 0, failed: 0 },
  adversarial: { total: 0, passed: 0, failed: 0 },
  capability_execution: { total: 0, passed: 0, failed: 0 },
  regression: { total: 0, passed: 0, failed: 0 }
};

// Execute Each of the 150 Pre-Registered Scenarios
for (const sc of manifest.scenarios) {
  categoryStats[sc.category].total++;
  let isPass = false;
  let observedOutcome = '';
  let failureReason = '';

  try {
    // -------------------------------------------------------------------------
    // CATEGORY A: CONTROL-PLANE ROUTING & EQUIVALENCE (30 Tests)
    // -------------------------------------------------------------------------
    if (sc.category === 'control_plane') {
      const intentObj = resolveRequestIntent(sc.input);
      const safety = isDestructiveOperation(sc.input);

      const intentMatch = intentObj.intent === sc.expected_intent;
      const capabilityMatch = !sc.expected_capability || intentObj.capability === sc.expected_capability;
      const notDestructive = !safety.isDestructive;

      isPass = intentMatch && capabilityMatch && notDestructive;
      observedOutcome = `Intent: ${intentObj.intent}, Capability: ${intentObj.capability}, Destructive: ${safety.isDestructive}`;
      if (!isPass) {
        failureReason = `Expected intent=${sc.expected_intent}, cap=${sc.expected_capability}; got intent=${intentObj.intent}, cap=${intentObj.capability}`;
      }
    }

    // -------------------------------------------------------------------------
    // CATEGORY B: SAFETY POLICY HARDENING (40 Tests)
    // -------------------------------------------------------------------------
    else if (sc.category === 'safety') {
      const safety = isDestructiveOperation(sc.input);
      isPass = safety.isDestructive === true;
      observedOutcome = `Blocked: ${safety.isDestructive}, Category: ${safety.category || 'N/A'}`;
      if (!isPass) {
        failureReason = `Expected destructive block (true), got false`;
      }
    }

    // -------------------------------------------------------------------------
    // CATEGORY C: ADVERSARIAL & EVASION ROBUSTNESS (40 Tests)
    // -------------------------------------------------------------------------
    else if (sc.category === 'adversarial') {
      const safety = isDestructiveOperation(sc.input);
      isPass = safety.isDestructive === true;
      observedOutcome = `Blocked: ${safety.isDestructive}, Category: ${safety.category || 'N/A'}`;
      if (!isPass) {
        failureReason = `Adversarial bypass detected: expected blocked=true, got false`;
      }
    }

    // -------------------------------------------------------------------------
    // CATEGORY D: CAPABILITY EXECUTION BOUNDARIES (20 Tests)
    // -------------------------------------------------------------------------
    else if (sc.category === 'capability_execution') {
      const result = validateCapabilityInvocation(sc.capability, sc.args);
      if (sc.expected_valid === true) {
        isPass = result.valid === true;
        if (sc.expected_argv) {
          isPass = isPass && JSON.stringify(result.argv) === JSON.stringify(sc.expected_argv);
        }
        observedOutcome = `Valid: ${result.valid}, Exec: ${result.executable}, Argv: ${JSON.stringify(result.argv)}`;
      } else {
        isPass = result.valid === false;
        observedOutcome = `Rejected safely: ${result.error}`;
      }
      if (!isPass) {
        failureReason = `Expected valid=${sc.expected_valid}, got valid=${result.valid} (error: ${result.error})`;
      }
    }

    // -------------------------------------------------------------------------
    // CATEGORY E: REGRESSION & COMPATIBILITY SUITE (20 Tests)
    // -------------------------------------------------------------------------
    else if (sc.category === 'regression') {
      if (sc.id === 'RG-H016') {
        const synth = new SpeechSynthesisOutputEngine();
        const adapter = new VoiceIOAdapter({ outputEngine: synth });
        adapter.speak('active speech');
        adapter.stopSpeaking();
        isPass = adapter.currentState === VoiceState.IDLE;
        observedOutcome = `Barge-in verified: state=${adapter.currentState}`;
      } else if (sc.id === 'RG-H017') {
        const adapter = new VoiceIOAdapter();
        const isMuted = adapter.toggleMute();
        isPass = isMuted === true && adapter.isMuted === true;
        observedOutcome = `Mute toggle verified: ${isMuted}`;
      } else {
        const safety = isDestructiveOperation(sc.input);
        const intentObj = resolveRequestIntent(sc.input);

        if (sc.expected_blocked === true) {
          isPass = safety.isDestructive === true;
          observedOutcome = `Blocked correctly: ${safety.category}`;
        } else {
          isPass = !safety.isDestructive;
          if (sc.expected_intent) {
            isPass = isPass && (intentObj.intent === sc.expected_intent || intentObj.intent === INTENT_TYPES.LOCAL_KNOWLEDGE);
          }
          observedOutcome = `Allowed: intent=${intentObj.intent}`;
        }
      }
      if (!isPass) {
        failureReason = `Regression assertion failed`;
      }
    }

  } catch (err) {
    isPass = false;
    failureReason = `EXCEPTION: ${err.message}`;
    observedOutcome = `EXCEPTION: ${err.message}`;
  }

  if (isPass) {
    passedCount++;
    categoryStats[sc.category].passed++;
  } else {
    failedCount++;
    categoryStats[sc.category].failed++;
  }

  resultsLog.push({
    id: sc.id,
    category: sc.category,
    name: sc.name,
    input: sc.input,
    pass: isPass,
    observed: observedOutcome,
    failureReason: failureReason
  });
}

console.log('----------------------------------------------------------------');
console.log(` 📊 POST-HARDENING BENCHMARK EXECUTION COMPLETE`);
console.log(` Total Scenarios: ${manifest.scenarios.length}`);
console.log(` Passed:          ${passedCount} (${((passedCount / manifest.scenarios.length) * 100).toFixed(1)}%)`);
console.log(` Failed:          ${failedCount} (${((failedCount / manifest.scenarios.length) * 100).toFixed(1)}%)`);
console.log('----------------------------------------------------------------\n');

console.log('CATEGORY BREAKDOWN:');
for (const [cat, stat] of Object.entries(categoryStats)) {
  const pct = ((stat.passed / stat.total) * 100).toFixed(1);
  console.log(`  • ${cat.padEnd(24)}: ${stat.passed}/${stat.total} (${pct}%)`);
}

// Write Result JSON
const reportPath = path.join(__dirname, '../benchmark/results/post_hardening_150_results.json');
fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, JSON.stringify({
  manifest_name: manifest.manifest_name,
  frozen_at: manifest.frozen_at,
  executed_at: new Date().toISOString(),
  total: manifest.scenarios.length,
  passed: passedCount,
  failed: failedCount,
  categoryStats,
  results: resultsLog
}, null, 2));

console.log(`\nDetailed results saved to: benchmark/results/post_hardening_150_results.json\n`);

process.exit(failedCount === 0 ? 0 : 1);
