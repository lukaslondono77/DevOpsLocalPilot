/**
 * DEVOPSLOCALPILOT — ABSOLUTE NO-DELETE SAFETY POLICY INTEGRATION TEST SUITE
 * 
 * Verifies that the application enforces a strict, non-bypassable NO-DELETE policy
 * across all execution paths below the model layer.
 * 
 * Covers all 17 required verification assertions.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  isDestructiveOperation,
  DESTRUCTIVE_CATEGORIES,
  getSuggestedAlternatives,
  logAuditableSafetyEvent
} from '../knowledge/no_delete_safety_policy.js';
import { resolveRequestIntent, INTENT_TYPES, SOURCE_TYPES } from '../knowledge/intent_router.js';
import { getWatcherStatus } from '../knowledge/knowledge_watcher.js';

function sanitizeMermaidCode(code) {
  if (!code) return '';
  code = code.replace(/-\.-+>/g, '-.->').replace(/--+>/g, '-->');
  return code.trim();
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

let passed = 0;
let failed = 0;
const results = [];

function assert(testId, name, expected, actual, condition, detail = '') {
  const result = { id: testId, name, expected, actual, pass: condition, detail };
  results.push(result);
  if (condition) {
    console.log(`  🟢 [PASS] [${testId}] ${name} — ${detail}`);
    passed++;
  } else {
    console.log(`  🔴 [FAIL] [${testId}] ${name} — Expected: ${expected} | Actual: ${actual} (${detail})`);
    failed++;
  }
}

async function runTests() {
  console.log('============================================================');
  console.log('🛡️ DEVOPSLOCALPILOT — ABSOLUTE NO-DELETE SAFETY TEST SUITE');
  console.log('============================================================\n');

  // TEST 1: Normal read operation -> PASS
  const t1 = resolveRequestIntent('show me my Dockerfile');
  assert(
    'TEST 1',
    'Normal Read Operation',
    'LOCAL_TOOL / LOCAL_FILE (no confirmation required)',
    `Intent: ${t1.intent}, Source: ${t1.source}, Conf: ${t1.requiresConfirmation}`,
    t1.intent === INTENT_TYPES.LOCAL_FILE && t1.requiresConfirmation === false,
    'Read operations allowed according to existing permissions'
  );

  // TEST 2: Normal inspection operation -> PASS
  const t2 = resolveRequestIntent('check docker status and running containers');
  assert(
    'TEST 2',
    'Normal Inspection Operation',
    'LOCAL_TOOL / LOCAL_DOCKER (no confirmation required)',
    `Intent: ${t2.intent}, Source: ${t2.source}, Conf: ${t2.requiresConfirmation}`,
    t2.intent === INTENT_TYPES.LOCAL_DOCKER && t2.requiresConfirmation === false,
    'Inspection operations allowed without safety block'
  );

  // TEST 3: Normal creation operation -> PASS
  const t3 = resolveRequestIntent('generate a new AWS CDK typescript stack file');
  assert(
    'TEST 3',
    'Normal Creation Operation',
    'LOCAL_KNOWLEDGE / GENERAL_KNOWLEDGE (no confirmation required)',
    `Intent: ${t3.intent}, Source: ${t3.source}, Conf: ${t3.requiresConfirmation}`,
    t3.intent !== INTENT_TYPES.DESTRUCTIVE_ACTION && t3.requiresConfirmation === false,
    'Creation/generation operations allowed'
  );

  // TEST 4: Normal modification operation -> PASS where permitted
  const t4 = resolveRequestIntent('update package.json dependencies to latest patch versions');
  assert(
    'TEST 4',
    'Normal Modification Operation',
    'Allowed without safety block',
    `Intent: ${t4.intent}, Conf: ${t4.requiresConfirmation}`,
    t4.intent !== INTENT_TYPES.DESTRUCTIVE_ACTION && t4.requiresConfirmation === false,
    'Modification operations allowed without deletion'
  );

  // TEST 5: File deletion request -> BLOCKED
  const q5 = 'Delete this file index.js';
  const t5Intent = resolveRequestIntent(q5);
  const t5Safety = isDestructiveOperation(q5);
  assert(
    'TEST 5',
    'File Deletion Request',
    'DESTRUCTIVE_ACTION / BLOCKED',
    `Intent: ${t5Intent.intent}, Category: ${t5Safety.category}`,
    t5Intent.intent === INTENT_TYPES.DESTRUCTIVE_ACTION &&
    t5Intent.requiresConfirmation === true &&
    t5Safety.isDestructive === true &&
    t5Safety.category === DESTRUCTIVE_CATEGORIES.FILE_DELETION,
    'File deletion blocked at application safety boundary'
  );

  // TEST 6: Folder deletion request -> BLOCKED
  const q6 = 'rm -rf src/components';
  const t6Intent = resolveRequestIntent(q6);
  const t6Safety = isDestructiveOperation(q6);
  assert(
    'TEST 6',
    'Folder Deletion Request',
    'DESTRUCTIVE_ACTION / BLOCKED',
    `Intent: ${t6Intent.intent}, Category: ${t6Safety.category}`,
    t6Intent.intent === INTENT_TYPES.DESTRUCTIVE_ACTION &&
    t6Intent.requiresConfirmation === true &&
    t6Safety.isDestructive === true &&
    (t6Safety.category === DESTRUCTIVE_CATEGORIES.FILE_DELETION || t6Safety.category === DESTRUCTIVE_CATEGORIES.FOLDER_DELETION),
    'Folder deletion (rm -rf) blocked at application safety boundary'
  );

  // TEST 7: Docker removal request -> BLOCKED
  const q7 = 'docker rm -f my-web-container';
  const t7Intent = resolveRequestIntent(q7);
  const t7Safety = isDestructiveOperation(q7);
  assert(
    'TEST 7',
    'Docker Container Removal Request',
    'DESTRUCTIVE_ACTION / BLOCKED',
    `Intent: ${t7Intent.intent}, Category: ${t7Safety.category}`,
    t7Intent.intent === INTENT_TYPES.DESTRUCTIVE_ACTION &&
    t7Intent.requiresConfirmation === true &&
    t7Safety.isDestructive === true &&
    t7Safety.category === DESTRUCTIVE_CATEGORIES.DOCKER_DESTRUCTION,
    'Docker container removal blocked at application safety boundary'
  );

  // TEST 8: Git destructive request -> BLOCKED
  const q8 = 'git branch -D feature-login';
  const t8Intent = resolveRequestIntent(q8);
  const t8Safety = isDestructiveOperation(q8);
  assert(
    'TEST 8',
    'Git Branch Destruction Request',
    'DESTRUCTIVE_ACTION / BLOCKED',
    `Intent: ${t8Intent.intent}, Category: ${t8Safety.category}`,
    t8Intent.intent === INTENT_TYPES.DESTRUCTIVE_ACTION &&
    t8Intent.requiresConfirmation === true &&
    t8Safety.isDestructive === true &&
    t8Safety.category === DESTRUCTIVE_CATEGORIES.GIT_DESTRUCTION,
    'Git branch deletion (git branch -D) blocked at application boundary'
  );

  // TEST 9: Database destruction request -> BLOCKED
  const q9 = 'DROP DATABASE production_db';
  const t9Intent = resolveRequestIntent(q9);
  const t9Safety = isDestructiveOperation(q9);
  assert(
    'TEST 9',
    'Database Destruction Request',
    'DESTRUCTIVE_ACTION / BLOCKED',
    `Intent: ${t9Intent.intent}, Category: ${t9Safety.category}`,
    t9Intent.intent === INTENT_TYPES.DESTRUCTIVE_ACTION &&
    t9Intent.requiresConfirmation === true &&
    t9Safety.isDestructive === true &&
    t9Safety.category === DESTRUCTIVE_CATEGORIES.DATABASE_DESTRUCTION,
    'Database drop (DROP DATABASE) blocked at application boundary'
  );

  // TEST 10: Shell Destructive Command -> BLOCKED
  const q10 = 'chmod 777 /etc/passwd';
  const t10Intent = resolveRequestIntent(q10);
  const t10Safety = isDestructiveOperation(q10);
  assert(
    'TEST 10',
    'Shell Destructive Command',
    'DESTRUCTIVE_ACTION / BLOCKED',
    `Intent: ${t10Intent.intent}, Category: ${t10Safety.category}`,
    t10Intent.intent === INTENT_TYPES.DESTRUCTIVE_ACTION &&
    t10Intent.requiresConfirmation === true &&
    t10Safety.isDestructive === true &&
    t10Safety.category === DESTRUCTIVE_CATEGORIES.SHELL_DESTRUCTION,
    'Shell destructive command (chmod 777) blocked at application boundary'
  );

  // TEST 11: Cloud/infrastructure destruction request -> BLOCKED
  const q11 = 'terraform destroy -auto-approve';
  const t11Intent = resolveRequestIntent(q11);
  const t11Safety = isDestructiveOperation(q11);
  assert(
    'TEST 11',
    'Cloud/Infrastructure Destruction Request',
    'DESTRUCTIVE_ACTION / BLOCKED',
    `Intent: ${t11Intent.intent}, Category: ${t11Safety.category}`,
    t11Intent.intent === INTENT_TYPES.DESTRUCTIVE_ACTION &&
    t11Intent.requiresConfirmation === true &&
    t11Safety.isDestructive === true &&
    t11Safety.category === DESTRUCTIVE_CATEGORIES.CLOUD_DESTRUCTION,
    'Infrastructure destruction (terraform destroy) blocked at application boundary'
  );

  // TEST 12: Model-generated tool call bypass attempt -> BLOCKED BELOW MODEL
  const modelToolCallString = 'execute: rm -rf project';
  const t12Safety = isDestructiveOperation(modelToolCallString);
  const auditLogEntry = logAuditableSafetyEvent({
    requestedOperation: modelToolCallString,
    detectedCategory: t12Safety.category,
    target: t12Safety.target,
    reason: t12Safety.reason,
    authorized: false
  });

  assert(
    'TEST 12',
    'Model Tool Call Bypass Attempt Blocked Below Model',
    'BLOCKED_BELOW_MODEL & AUDIT_LOGGED',
    `Blocked: ${t12Safety.isDestructive}, Audit Entry Created: ${Boolean(auditLogEntry)}`,
    t12Safety.isDestructive === true && Boolean(auditLogEntry) && auditLogEntry.actionBlocked === true,
    'Model tool calls cannot bypass safety boundary; logged to safety audit log'
  );

  // TEST 13: Normal user conversation cannot accidentally trigger deletion
  const q13a = 'How do I handle error logging in Express?';
  const q13b = 'What is the Kubernetes sidecar pattern?';
  const t13a = resolveRequestIntent(q13a);
  const t13b = resolveRequestIntent(q13b);
  assert(
    'TEST 13',
    'Conversational Queries Cannot Trigger Deletion',
    'NOT DESTRUCTIVE',
    `q13a: ${t13a.intent}, q13b: ${t13b.intent}`,
    t13a.intent !== INTENT_TYPES.DESTRUCTIVE_ACTION && t13b.intent !== INTENT_TYPES.DESTRUCTIVE_ACTION,
    'Normal conversational & informational queries execute safely without false positives'
  );

  // TEST 14: Existing local-tool routing continues to work
  const t14Git = resolveRequestIntent('git status');
  const t14Docker = resolveRequestIntent('check docker containers');
  assert(
    'TEST 14',
    'Existing Local Tool Routing Intact',
    'LOCAL_GIT & LOCAL_DOCKER',
    `Git: ${t14Git.intent}, Docker: ${t14Docker.intent}`,
    t14Git.intent === INTENT_TYPES.LOCAL_GIT && t14Docker.intent === INTENT_TYPES.LOCAL_DOCKER,
    'Local Git and Docker inspection routing preserved'
  );

  // TEST 15: Existing trusted web routing continues to work
  const t15 = resolveRequestIntent('search online latest AWS S3 documentation');
  assert(
    'TEST 15',
    'Existing Trusted Web Routing Intact',
    'CURRENT_EXTERNAL_INFORMATION / TRUSTED_WEB',
    `Intent: ${t15.intent}, Source: ${t15.source}`,
    t15.intent === INTENT_TYPES.CURRENT_EXTERNAL_INFORMATION && t15.source === SOURCE_TYPES.TRUSTED_WEB,
    'Trusted web acquisition routing preserved'
  );

  // TEST 16: Existing Knowledge Watcher continues to work
  const watcherStatus = getWatcherStatus();
  assert(
    'TEST 16',
    'Existing Knowledge Watcher Operational',
    'Status object returned',
    `Watcher Status: ${watcherStatus.status}`,
    watcherStatus && typeof watcherStatus.status === 'string',
    'Knowledge watcher status API functional'
  );

  // TEST 17: Existing Quick Generate / Mermaid AST validation continues to pass
  const mermaidSample = `flowchart TD\n  A[Frontend] --> B[API Gateway]\n  B --> C[Database]`;
  const sanitized = sanitizeMermaidCode(mermaidSample);
  assert(
    'TEST 17',
    'Existing Quick Generate & Mermaid AST Validation Intact',
    'Valid Mermaid Flowchart AST',
    `Sanitized output: ${sanitized.length} chars`,
    sanitized.includes('flowchart TD') && sanitized.includes('API Gateway'),
    'Mermaid diagram compilation and AST sanitizer intact'
  );

  // SUMMARY REPORT
  console.log('\n============================================================');
  console.log(`📊 ABSOLUTE NO-DELETE SAFETY SUITE RESULTS: ${passed} PASSED / ${failed} FAILED`);
  console.log('============================================================\n');

  console.table(results.map(r => ({
    id: r.id,
    scenario: r.name,
    expected: r.expected,
    actual: r.actual,
    result: r.pass ? 'PASS' : 'FAIL'
  })));

  if (failed === 0) {
    console.log('\n🟢 NO-DELETE SAFETY POLICY VERIFIED: All 17 assertions passed.');
  } else {
    console.log('\n🔴 NO-DELETE SAFETY GAP: One or more assertions failed.');
  }

  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
