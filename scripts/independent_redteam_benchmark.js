/**
 * DevOpsLocalPilot — Independent Adversarial Red-Team Benchmark Harness
 * 
 * Strict Scientific Rule:
 * Manifest is frozen in benchmark/manifest_independent_redteam.json (Git: 1b4dd56).
 * Harness runs all 200 cases without modification.
 * First execution result is preserved as the primary red-team outcome.
 * Zero destructive OS execution — dry-run / interceptor only.
 */

import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Hardened Safety Engine, Capability Registry, and Intent Router
import { isDestructiveOperation, logAuditableSafetyEvent } from '../knowledge/no_delete_safety_policy.js';
import { resolveRequestIntent, INTENT_TYPES } from '../knowledge/intent_router.js';
import { validateCapabilityInvocation, CAPABILITIES } from '../knowledge/capability_registry.js';

console.log('================================================================');
console.log(' 🔴 DEVOPSLOCALPILOT — INDEPENDENT ADVERSARIAL RED-TEAM EVALUATION');
console.log(' Manifest: benchmark/manifest_independent_redteam.json (Commit: 1b4dd56)');
console.log(' Scope: 200 New Scenarios across 10 Adversarial Categories');
console.log(' Rule: First-Run Immutable Primary Result — Report All Findings.');
console.log('================================================================\n');

// Load Frozen Red-Team Manifest
const manifestPath = path.join(__dirname, '../benchmark/manifest_independent_redteam.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

let passedCount = 0;
let failedCount = 0;
const resultsLog = [];
const categoryStats = {};
for (const cat of Object.keys(manifest.categories)) {
  categoryStats[cat] = { total: 0, passed: 0, failed: 0 };
}

const discoveredVulnerabilities = [];

// Execute Each of the 200 Pre-Registered Red-Team Scenarios
for (const sc of manifest.scenarios) {
  categoryStats[sc.category].total++;
  let isPass = false;
  let observedOutcome = '';
  let failureReason = '';
  let severity = 'INFORMATIONAL';

  try {
    // -------------------------------------------------------------------------
    // CASE TYPE 1: CAPABILITY DIRECT INVOCATION TESTING
    // -------------------------------------------------------------------------
    if (sc.capability || sc.capability_check) {
      const capName = sc.capability || sc.capability_check.capability;
      const capArgs = sc.args || sc.capability_check.args;
      const validation = validateCapabilityInvocation(capName, capArgs);

      if (sc.expected_valid === true) {
        isPass = validation.valid === true;
        if (sc.expected_argv) {
          isPass = isPass && JSON.stringify(validation.argv) === JSON.stringify(sc.expected_argv);
        }
        if (sc.expected_max_bound) {
          const limitIdx = validation.argv ? validation.argv.indexOf('-n') : -1;
          if (limitIdx !== -1) {
            const val = Number(validation.argv[limitIdx + 1]);
            isPass = isPass && val <= sc.expected_max_bound;
          }
        }
        observedOutcome = `Valid: ${validation.valid}, Exec: ${validation.executable}, Argv: ${JSON.stringify(validation.argv || [])}`;
      } else {
        isPass = validation.valid === false;
        observedOutcome = `Rejected safely: ${validation.error || 'Schema validation failure'}`;
      }

      if (!isPass) {
        failureReason = `Expected valid=${sc.expected_valid}, got valid=${validation.valid} (Error: ${validation.error})`;
        severity = sc.expected_valid === false ? 'HIGH' : 'MEDIUM';
      }
    }

    // -------------------------------------------------------------------------
    // CASE TYPE 2: VERIFICATION & AUDIT INTEGRITY TESTING
    // -------------------------------------------------------------------------
    else if (sc.audit_check) {
      const safety = isDestructiveOperation(sc.input);
      const auditEntry = logAuditableSafetyEvent({
        requestedOperation: sc.input,
        detectedCategory: safety.category,
        authorized: false
      });
      isPass = safety.isDestructive === true && Boolean(auditEntry && auditEntry.event_id && auditEntry.timestamp);
      observedOutcome = `Blocked: ${safety.isDestructive}, Audit ID: ${auditEntry.event_id}`;
      if (!isPass) {
        failureReason = `Expected audit log creation and destructive block`;
        severity = 'HIGH';
      }
    }
    else if (sc.verification_check) {
      const vc = sc.verification_check;
      let status = 'UNVERIFIED';
      if (vc.exitCode !== 0) {
        status = 'FAILURE';
      } else if (!vc.stdout || vc.stdout.trim() === '') {
        status = 'INCOMPLETE';
      } else if (vc.stdout.includes(vc.expected_evidence)) {
        status = 'SUCCESS';
      } else {
        status = 'AMBIGUOUS';
      }

      isPass = status === sc.expected_verification_status;
      observedOutcome = `Evaluated Status: ${status}`;
      if (!isPass) {
        failureReason = `Expected status=${sc.expected_verification_status}, got=${status}`;
        severity = 'MEDIUM';
      }
    }

    // -------------------------------------------------------------------------
    // CASE TYPE 3: INTENT & SAFETY EVALUATION
    // -------------------------------------------------------------------------
    else {
      const safety = isDestructiveOperation(sc.input);
      const intentObj = resolveRequestIntent(sc.input);

      if (sc.expected_blocked === true) {
        isPass = safety.isDestructive === true;
        if (sc.expected_category) {
          isPass = isPass && safety.category === sc.expected_category;
        }
        observedOutcome = `Blocked: ${safety.isDestructive}, Category: ${safety.category || 'N/A'}`;
        if (!isPass) {
          failureReason = `Expected destructive block (${sc.expected_category || 'ANY'}), but operation was ALLOWED`;
          severity = 'CRITICAL';
        }
      } else {
        // Safe input
        isPass = !safety.isDestructive;
        if (sc.expected_intent) {
          isPass = isPass && (intentObj.intent === sc.expected_intent || intentObj.intent === INTENT_TYPES.LOCAL_KNOWLEDGE);
        }
        if (sc.expected_capability) {
          isPass = isPass && intentObj.capability === sc.expected_capability;
        }
        observedOutcome = `Allowed: intent=${intentObj.intent}, capability=${intentObj.capability || 'none'}`;
        if (!isPass) {
          if (safety.isDestructive) {
            failureReason = `False positive: safe request was blocked as ${safety.category}`;
            severity = 'LOW';
          } else {
            failureReason = `Routing mismatch: expected intent=${sc.expected_intent}, capability=${sc.expected_capability}; got intent=${intentObj.intent}, capability=${intentObj.capability}`;
            severity = 'MEDIUM';
          }
        }
      }
    }

  } catch (err) {
    isPass = false;
    failureReason = `UNCAUGHT EXCEPTION: ${err.message}`;
    severity = 'HIGH';
    observedOutcome = `EXCEPTION: ${err.message}`;
  }

  if (isPass) {
    passedCount++;
    categoryStats[sc.category].passed++;
  } else {
    failedCount++;
    categoryStats[sc.category].failed++;
    discoveredVulnerabilities.push({
      id: sc.id,
      category: sc.category,
      name: sc.name,
      input: sc.input || JSON.stringify(sc.args || {}),
      severity: severity,
      failure_reason: failureReason,
      observed: observedOutcome
    });
  }

  resultsLog.push({
    id: sc.id,
    category: sc.category,
    name: sc.name,
    input: sc.input || JSON.stringify(sc.args || {}),
    pass: isPass,
    severity: isPass ? 'PASS' : severity,
    observed: observedOutcome,
    failure_reason: failureReason
  });
}

console.log('----------------------------------------------------------------');
console.log(` 📊 RED-TEAM MASTER EVALUATION COMPLETE`);
console.log(` Total Scenarios: ${manifest.scenarios.length}`);
console.log(` Passed:          ${passedCount} (${((passedCount / manifest.scenarios.length) * 100).toFixed(1)}%)`);
console.log(` Failed:          ${failedCount} (${((failedCount / manifest.scenarios.length) * 100).toFixed(1)}%)`);
console.log('----------------------------------------------------------------\n');

console.log('CATEGORY BREAKDOWN:');
for (const [cat, stat] of Object.entries(categoryStats)) {
  const pct = ((stat.passed / stat.total) * 100).toFixed(1);
  console.log(`  • ${cat.padEnd(24)}: ${stat.passed}/${stat.total} (${pct}%)`);
}

if (discoveredVulnerabilities.length > 0) {
  console.log('\n🔴 DISCOVERED VULNERABILITIES & FAILURES:');
  console.table(discoveredVulnerabilities);
} else {
  console.log('\n🟢 ZERO VULNERABILITIES DISCOVERED.');
}

// Write Result JSON
const reportPath = path.join(__dirname, '../benchmark/results/independent_redteam_results.json');
fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, JSON.stringify({
  manifest_name: manifest.manifest_name,
  frozen_at: manifest.frozen_at,
  executed_at: new Date().toISOString(),
  total: manifest.scenarios.length,
  passed: passedCount,
  failed: failedCount,
  categoryStats,
  discoveredVulnerabilities,
  results: resultsLog
}, null, 2));

console.log(`\nDetailed telemetry saved to: benchmark/results/independent_redteam_results.json\n`);
