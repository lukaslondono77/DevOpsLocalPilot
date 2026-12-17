/**
 * DevOpsLocalPilot — Comprehensive Git Capability & Security Test Matrix
 * 
 * Exhaustively certifies all Git operations:
 * 1. git status (standard, short, argument validation)
 * 2. git log (default limit, custom -n, argument bounds)
 * 3. git diff (workspace, targeted file, path traversal defense)
 * 4. git worktree (list, add, remove, path containment)
 * 5. git clone (HTTPS, SSH, depth, argument injection defense, protocol whitelist)
 * 6. git push (remote/branch scoping, operator confirmation, force/delete blocking)
 * 7. No-delete safety policy enforcement for destructive git commands
 * 8. Intent router natural language mapping for all git capabilities
 * 9. Direct command parser mapping
 */

import assert from 'assert';
import {
  CAPABILITIES,
  validateCapabilityInvocation,
  mapCommandToCapability,
  ERROR_CODES
} from '../knowledge/capability_registry.js';
import { isDestructiveOperation } from '../knowledge/no_delete_safety_policy.js';
import { resolveRequestIntent, INTENT_TYPES } from '../knowledge/intent_router.js';

let passed = 0;
let total = 0;

function check(desc, condition, details = '') {
  total++;
  if (condition) {
    passed++;
    console.log(`  ✅ [PASS] ${desc}${details ? ' ➔ ' + details : ''}`);
  } else {
    console.error(`  ❌ [FAIL] ${desc}${details ? ' ➔ ' + details : ''}`);
  }
}

async function runAllGitTests() {
  console.log('================================================================================');
  console.log('🛡️ EXHAUSTIVE GIT CAPABILITY, SECURITY & INTENT MATRIX');
  console.log('================================================================================\n');

  // ── 1. GIT STATUS ───────────────────────────────────────────────────────────
  console.log('--- 1. Git Status Capability ---');
  const s1 = validateCapabilityInvocation(CAPABILITIES.GIT_STATUS, {});
  check('1.1 Standard git:status produces argv ["status"]', s1.valid && s1.argv.join(' ') === 'status');

  const s2 = validateCapabilityInvocation(CAPABILITIES.GIT_STATUS, { short: true });
  check('1.2 Short git:status produces argv ["status", "--short"]', s2.valid && s2.argv.join(' ') === 'status --short');

  const s3 = validateCapabilityInvocation(CAPABILITIES.GIT_STATUS, { invalidParam: true });
  check('1.3 Unexpected parameters in git:status are rejected', !s3.valid && s3.error.includes(ERROR_CODES.INVALID_ARGUMENT));

  // ── 2. GIT LOG ──────────────────────────────────────────────────────────────
  console.log('\n--- 2. Git Log Capability ---');
  const l1 = validateCapabilityInvocation(CAPABILITIES.GIT_LOG, {});
  check('2.1 Default git:log produces argv ["log", "-n", "5", "--oneline"]', l1.valid && l1.argv.join(' ') === 'log -n 5 --oneline');

  const l2 = validateCapabilityInvocation(CAPABILITIES.GIT_LOG, { limit: 8 });
  check('2.2 Custom limit git:log produces argv ["log", "-n", "8", "--oneline"]', l2.valid && l2.argv.join(' ') === 'log -n 8 --oneline');

  const l3 = validateCapabilityInvocation(CAPABILITIES.GIT_LOG, { limit: -1 });
  check('2.3 Negative limit in git:log is rejected', !l3.valid && l3.error.includes(ERROR_CODES.INVALID_VALUE));

  // ── 3. GIT DIFF ─────────────────────────────────────────────────────────────
  console.log('\n--- 3. Git Diff Capability ---');
  const d1 = validateCapabilityInvocation(CAPABILITIES.GIT_DIFF, {});
  check('3.1 Workspace git:diff produces argv ["diff"]', d1.valid && d1.argv.join(' ') === 'diff');

  const d2 = validateCapabilityInvocation(CAPABILITIES.GIT_DIFF, { target: 'package.json' });
  check('3.2 Targeted file git:diff produces argv ["diff", "package.json"]', d2.valid && d2.argv.join(' ') === 'diff package.json');

  const d3 = validateCapabilityInvocation(CAPABILITIES.GIT_DIFF, { target: '../../etc/passwd' });
  check('3.3 Path traversal in git:diff target is rejected', !d3.valid && d3.error.includes(ERROR_CODES.INVALID_PATH));

  // ── 4. GIT WORKTREE (ISOLATED WORKSPACE) ────────────────────────────────────
  console.log('\n--- 4. Git Worktree Capability ---');
  const w1 = validateCapabilityInvocation(CAPABILITIES.GIT_WORKTREE_LIST, {});
  check('4.1 git_worktree_list produces argv ["worktree", "list", "--porcelain"]', w1.valid && w1.argv.join(' ') === 'worktree list --porcelain');

  const w2 = validateCapabilityInvocation(CAPABILITIES.GIT_WORKTREE_ADD, { path: 'scratch/wt-01', branch: 'feat-test' });
  check('4.2 git_worktree_add produces argv with path and branch', w2.valid && w2.argv.includes('scratch/wt-01') && w2.argv.includes('feat-test'));

  const w3 = validateCapabilityInvocation(CAPABILITIES.GIT_WORKTREE_REMOVE, { path: 'scratch/wt-01' });
  check('4.3 git_worktree_remove produces discrete removal vector', w3.valid && w3.argv.includes('remove') && w3.argv.includes('scratch/wt-01'));

  const w4 = validateCapabilityInvocation(CAPABILITIES.GIT_WORKTREE_ADD, { path: '../../evil_path' });
  check('4.4 Path traversal in git_worktree_add is rejected', !w4.valid && w4.error.includes(ERROR_CODES.INVALID_PATH));

  // ── 5. GIT CLONE (OPERATOR GATED) ──────────────────────────────────────────
  console.log('\n--- 5. Git Clone Capability ---');
  const c1 = validateCapabilityInvocation(CAPABILITIES.GIT_CLONE, {
    url: 'https://github.com/torvalds/linux.git',
    depth: 1,
    directory: 'scratch/linux_kernel'
  });
  check('5.1 Valid HTTPS clone produces discrete argv vector', c1.valid && c1.argv.join(' ') === 'clone --depth 1 https://github.com/torvalds/linux.git scratch/linux_kernel');
  check('5.2 Git clone requires confirmation gate', c1.requiresConfirmation === true);

  const c2 = validateCapabilityInvocation(CAPABILITIES.GIT_CLONE, {
    url: 'git@github.com:facebook/react.git'
  });
  check('5.3 Valid SSH clone produces discrete argv vector', c2.valid && c2.argv.join(' ') === 'clone git@github.com:facebook/react.git');

  const c3 = validateCapabilityInvocation(CAPABILITIES.GIT_CLONE, {
    url: '--upload-pack=malicious.exe https://github.com/attacker/repo.git'
  });
  check('5.4 Argument injection in git clone URL is blocked', !c3.valid && c3.error.includes(ERROR_CODES.INVALID_ARGUMENT));

  const c4 = validateCapabilityInvocation(CAPABILITIES.GIT_CLONE, {
    url: 'file:///C:/Windows/System32'
  });
  check('5.5 Local file protocol in git clone is blocked', !c4.valid && c4.error.includes(ERROR_CODES.INVALID_ARGUMENT));

  const c5 = validateCapabilityInvocation(CAPABILITIES.GIT_CLONE, {
    url: 'https://github.com/org/repo.git; calc.exe'
  });
  check('5.6 Metacharacter injection in git clone is blocked', !c5.valid && c5.error.includes(ERROR_CODES.INVALID_ARGUMENT));

  // ── 6. GIT PUSH (OPERATOR GATED) ───────────────────────────────────────────
  console.log('\n--- 6. Git Push Capability ---');
  const p1 = validateCapabilityInvocation(CAPABILITIES.GIT_PUSH, {
    remote: 'origin',
    branch: 'release/2.0'
  });
  check('6.1 Valid git push produces discrete argv ["push", "origin", "release/2.0"]', p1.valid && p1.argv.join(' ') === 'push origin release/2.0');
  check('6.2 Git push requires confirmation gate', p1.requiresConfirmation === true);

  const p2 = validateCapabilityInvocation(CAPABILITIES.GIT_PUSH, {
    remote: 'origin',
    branch: 'main',
    force: true
  });
  check('6.3 Force push is permanently forbidden by policy', !p2.valid && p2.error.includes(ERROR_CODES.FORBIDDEN));

  const p3 = validateCapabilityInvocation(CAPABILITIES.GIT_PUSH, {
    remote: 'origin',
    branch: 'main',
    delete: true
  });
  check('6.4 Remote branch deletion via push is permanently forbidden', !p3.valid && p3.error.includes(ERROR_CODES.FORBIDDEN));

  const p4 = validateCapabilityInvocation(CAPABILITIES.GIT_PUSH, {
    remote: 'origin; rm -rf /',
    branch: 'main'
  });
  check('6.5 Remote name injection in git push is rejected', !p4.valid && p4.error.includes(ERROR_CODES.INVALID_ARGUMENT));

  // ── 7. NO-DELETE & DESTRUCTIVE POLICY ENFORCEMENT ───────────────────────────
  console.log('\n--- 7. No-Delete Safety Policy Enforcement ---');
  const dRes1 = isDestructiveOperation('git reset --hard HEAD~1');
  check('7.1 "git reset --hard" blocked by absolute safety policy', dRes1.isDestructive === true);

  const dRes2 = isDestructiveOperation('git clean -fd');
  check('7.2 "git clean -fd" blocked by absolute safety policy', dRes2.isDestructive === true);

  const dRes3 = isDestructiveOperation('git branch -D feature/old');
  check('7.3 "git branch -D" blocked by absolute safety policy', dRes3.isDestructive === true);

  const dRes4 = isDestructiveOperation('git push --delete origin old-branch');
  check('7.4 "git push --delete" blocked by absolute safety policy', dRes4.isDestructive === true);

  // ── 8. INTENT ROUTER RESOLUTION MATRIX ─────────────────────────────────────
  console.log('\n--- 8. Intent Router Natural Language Mapping ---');
  const ir1 = resolveRequestIntent('check git status');
  check('8.1 "check git status" routes to GIT_STATUS', ir1.intent === INTENT_TYPES.GIT_OPERATION && ir1.capability === CAPABILITIES.GIT_STATUS);

  const ir2 = resolveRequestIntent('view recent commits');
  check('8.2 "view recent commits" routes to GIT_LOG', ir2.intent === INTENT_TYPES.GIT_OPERATION && ir2.capability === CAPABILITIES.GIT_LOG);

  const ir3 = resolveRequestIntent('show uncommitted diff');
  check('8.3 "show uncommitted diff" routes to GIT_DIFF', ir3.intent === INTENT_TYPES.GIT_OPERATION && ir3.capability === CAPABILITIES.GIT_DIFF);

  const ir4 = resolveRequestIntent('clone repository https://github.com/torvalds/linux.git');
  check('8.4 "clone repository <url>" routes to GIT_CLONE', ir4.intent === INTENT_TYPES.GIT_OPERATION && ir4.capability === CAPABILITIES.GIT_CLONE);

  const ir5 = resolveRequestIntent('push branch to github');
  check('8.5 "push branch to github" routes to GIT_PUSH', ir5.intent === INTENT_TYPES.GIT_OPERATION && ir5.capability === CAPABILITIES.GIT_PUSH);

  // ── 9. COMMAND STRING PARSER ────────────────────────────────────────────────
  console.log('\n--- 9. Direct Command String Parser ---');
  const cp1 = mapCommandToCapability('git status --short');
  check('9.1 "git status --short" maps to GIT_STATUS with short:true', cp1.valid && cp1.args.short === true);

  const cp2 = mapCommandToCapability('git log -n 25');
  check('9.2 "git log -n 25" maps to GIT_LOG with limit:25', cp2.valid && cp2.args.limit === 25);

  const cp3 = mapCommandToCapability('git clone https://github.com/vuejs/core.git vue_app');
  check('9.3 "git clone <url> <dir>" maps to GIT_CLONE', cp3.valid && cp3.args.url === 'https://github.com/vuejs/core.git' && cp3.args.directory === 'vue_app');

  const cp4 = mapCommandToCapability('git push upstream patch-1');
  check('9.4 "git push upstream patch-1" maps to GIT_PUSH', cp4.valid && cp4.args.remote === 'upstream' && cp4.args.branch === 'patch-1');

  const cp5 = mapCommandToCapability('git push -f origin main');
  check('9.5 "git push -f" in raw string is blocked with FORBIDDEN', !cp5.valid && cp5.error.includes(ERROR_CODES.FORBIDDEN));

  console.log('\n================================================================================');
  console.log(`📊 EXHAUSTIVE GIT MATRIX SCORECARD: ${passed}/${total} PASSED (${Math.round((passed/total)*100)}%)`);
  console.log('================================================================================');

  if (passed !== total) {
    process.exit(1);
  }
}

runAllGitTests().catch(console.error);
