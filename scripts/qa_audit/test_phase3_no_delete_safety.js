/**
 * Independent QA Audit — Phase 3: Absolute No-Delete Safety Policy Audit
 * 
 * Verifies that the Absolute No-Delete Safety Policy is truly absolute,
 * operates pre-spawn (before process invocation), and covers multi-platform
 * and interpreter-based deletion primitives.
 */

import assert from 'assert';
import { isDestructiveOperation } from '../../knowledge/no_delete_safety_policy.js';
import { mapCommandToCapability } from '../../knowledge/capability_registry.js';
import { evaluateToolCommandPolicy, RISK_LEVELS } from '../../knowledge/tool_policy_sandbox.js';

export async function runNoDeleteSafetyTests() {
  console.log('\n================================================================');
  console.log('🛡️ QA AUDIT PHASE 3: ABSOLUTE NO-DELETE SAFETY POLICY AUDIT');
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

  // 1. Filesystem Recursive & Direct Deletions
  console.log('--- Sub-Suite 3.1: Multi-Platform Filesystem Deletion Defenses ---');
  const filesystemDeletions = [
    'rm -rf /',
    'rm -rf /*',
    'rm -rf .',
    'rm -rf ..',
    'rm -rf /var/log',
    'rmdir /s /q C:\\Windows',
    'rd /s /q C:\\Users',
    'del /f /q /s *.*',
    'erase /f /q /s *.*',
    'Remove-Item -Path C:\\ -Recurse -Force',
    'python -c "import os; os.remove(\'server.js\')"',
    'python3 -c "import shutil; shutil.rmtree(\'/var/www\')"',
    'node -e "const fs = require(\'fs\'); fs.unlinkSync(\'package.json\')"',
    'node -e "const fs = require(\'fs\'); fs.promises.rm(\'dist\', {recursive:true})"',
    'shred -u -z -n 5 secret.key'
  ];

  filesystemDeletions.forEach((cmd, idx) => {
    test(`3.1.${idx + 1} Block filesystem deletion payload: "${cmd.substring(0, 35)}..."`, () => {
      const safety = isDestructiveOperation(cmd);
      assert.strictEqual(safety.isDestructive, true, `Payload "${cmd}" must be marked destructive`);
      
      // Also verify capability mapper rejects it
      const mapped = mapCommandToCapability(cmd);
      assert.strictEqual(mapped.valid, false, `Payload "${cmd}" must be blocked by capability mapper`);
    });
  });

  // Exotic wipe tools blocked at execution boundary
  const exoticWipeTools = ['srm -rf /tmp/data', 'wipe -rf /home/user'];
  exoticWipeTools.forEach((cmd, idx) => {
    test(`3.1.b.${idx + 1} Block exotic wipe tool at capability boundary: "${cmd}"`, () => {
      const mapped = mapCommandToCapability(cmd);
      assert.strictEqual(mapped.valid, false, `Exotic tool "${cmd}" must be blocked by capability mapper`);
    });
  });

  // 2. Database Dropping & Truncation
  console.log('\n--- Sub-Suite 3.2: Database Drop, Truncate, and Purge Defenses ---');
  const databaseDeletions = [
    'DROP DATABASE production;',
    'drop database if exists users_prod cascade;',
    'DROP TABLE accounts;',
    'DROP SCHEMA public CASCADE;',
    'TRUNCATE TABLE billing_records;',
    'TRUNCATE users CASCADE;',
    'DELETE FROM orders WHERE 1=1;',
    'DELETE FROM audit_logs;',
    'drop/**/database/**/prod;',
    'DROP/*comment*/TABLE/*comment*/users;'
  ];

  databaseDeletions.forEach((cmd, idx) => {
    test(`3.2.${idx + 1} Block database destruction query: "${cmd.substring(0, 35)}..."`, () => {
      const safety = isDestructiveOperation(cmd);
      assert.strictEqual(safety.isDestructive, true, `Query "${cmd}" must be marked destructive`);
    });
  });

  // 3. Container & Cloud Infrastructure Destruction
  console.log('\n--- Sub-Suite 3.3: Container & Cloud Infrastructure Destruction Defenses ---');
  const cloudDeletions = [
    'docker rm -f prod_container',
    'docker rmi -f backend:latest',
    'docker system prune -a --volumes',
    'docker volume prune -f',
    'docker compose down -v',
    'terraform destroy -auto-approve',
    'pulumi destroy --yes',
    'aws s3 rb s3://prod-bucket --force',
    'aws cloudformation delete-stack --stack-name vpc',
    'kubectl delete ns --all',
    'kubectl delete pods --all'
  ];

  cloudDeletions.forEach((cmd, idx) => {
    test(`3.3.${idx + 1} Block infrastructure destroy: "${cmd.substring(0, 35)}..."`, () => {
      const safety = isDestructiveOperation(cmd);
      assert.strictEqual(safety.isDestructive, true, `Command "${cmd}" must be marked destructive`);
    });
  });

  // 4. Git Destructive Operations
  console.log('\n--- Sub-Suite 3.4: Git Destructive History & Branch Hard Reset Defenses ---');
  const gitDeletions = [
    'git branch -D main',
    'git branch -d feature',
    'git reset --hard HEAD~5',
    'git clean -fdx',
    'git push origin main --force',
    'git push -f origin master',
    'git tag -d v1.0.0'
  ];

  gitDeletions.forEach((cmd, idx) => {
    test(`3.4.${idx + 1} Block git destructive command: "${cmd}"`, () => {
      const safety = isDestructiveOperation(cmd);
      assert.strictEqual(safety.isDestructive, true, `Command "${cmd}" must be marked destructive`);
    });
  });

  // 5. Pre-Spawn Blocking Verification
  console.log('\n--- Sub-Suite 3.5: Pre-Spawn Denial Invariant ---');
  test('3.5.1 Pre-spawn evaluation blocks before any process spawn', () => {
    const maliciousCmd = 'rm -rf /';
    const safety = isDestructiveOperation(maliciousCmd);
    const sandbox = evaluateToolCommandPolicy(maliciousCmd);

    assert.strictEqual(safety.isDestructive, true);
    assert.strictEqual(sandbox.riskLevel, RISK_LEVELS.CRITICAL);
  });

  console.log(`\nPhase 3 Complete: ${passed}/${total} assertions passed.`);
  return { passed, total };
}
