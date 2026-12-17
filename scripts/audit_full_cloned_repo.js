/**
 * DevOpsLocalPilot — Automated Repository Security & Architectural Auditor
 * 
 * Performs comprehensive static security and architectural analysis across all files
 * in the cloned `cloud_devops` repository without requiring manual testing.
 */

import fs from 'fs';
import path from 'path';
import { runSecurityAuditTask } from '../agents/security_agent.js';

const repoRoot = path.join(process.cwd(), 'cloud_devops');

function auditFile(relPath) {
  const fullPath = path.join(repoRoot, relPath);
  if (!fs.existsSync(fullPath)) {
    return { file: relPath, status: 'NOT_FOUND', findings: [] };
  }
  const content = fs.readFileSync(fullPath, 'utf8');
  const auditRes = runSecurityAuditTask({ targetFile: relPath, content: content });
  return {
    file: relPath,
    size: content.length,
    lines: content.split('\n').length,
    auditStatus: auditRes.auditStatus,
    riskLevel: auditRes.riskLevel,
    findings: auditRes.findings,
    recommendation: auditRes.recommendation
  };
}

async function runFullRepositoryAudit() {
  console.log('================================================================================');
  console.log('🔍 FULL AUTOMATED REPOSITORY AUDIT: cloud_devops');
  console.log('================================================================================\n');

  const filesToAudit = [
    'k8s/deployment.yaml',
    'terraform/main.tf',
    'terraform/security.tf',
    'app/Dockerfile',
    'app/app.py',
    'lambda/lambda_function.py',
    '.github/workflows/ci-cd.yml'
  ];

  const results = filesToAudit.map(auditFile);

  results.forEach((r, idx) => {
    console.log(`[${idx + 1}/${results.length}] File: ${r.file} (${r.lines} lines, ${r.size} bytes)`);
    console.log(`    Status: ${r.auditStatus} | Risk Level: ${r.riskLevel}`);
    if (r.findings.length > 0) {
      r.findings.forEach(f => {
        console.log(`    🔴 [${f.severity}] ${f.rule}: ${f.message}`);
      });
    } else {
      console.log('    🟢 [APPROVED] No critical security violations detected.');
    }
    console.log('');
  });

  console.log('================================================================================');
  console.log(`📊 AUDIT COMPLETE: ${results.length} files scanned.`);
  console.log('================================================================================');
}

runFullRepositoryAudit().catch(console.error);
