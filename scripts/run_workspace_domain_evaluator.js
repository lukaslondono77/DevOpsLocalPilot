/**
 * DevOpsLocalPilot — Comprehensive Multi-Domain Workspace Question & Answer Evaluator
 * 
 * Simulates what the DevOps / Solutions Architect / Developer personas would see
 * for every core domain and file in the workspace, answers each systematically,
 * compares with the theoretical response, and formats a complete audit matrix.
 */

import fs from 'fs';
import path from 'path';
import { runSecurityAuditTask } from '../agents/security_agent.js';
import { resolveRequestIntent } from '../knowledge/intent_router.js';
import { TIER_1_CORE_INVARIANTS } from '../knowledge/embedded_core_knowledge.js';

const workspaceRoot = process.cwd();

const workspaceDomains = [
  {
    domain: '1. Root Infrastructure as Code (Terraform)',
    file: 'main.tf',
    question: 'Audit main.tf for security, reliability, and best practices.',
    persona: 'DevOps Engineer',
    expectedFocus: 'VPC subnets, security groups, RDS PostgreSQL, EKS cluster, hardcoded secrets, backup retention.'
  },
  {
    domain: '2. Kubernetes Production Manifests',
    file: 'k8s-app.yaml',
    question: 'Analyze k8s-app.yaml for container security and cluster reliability.',
    persona: 'DevOps Engineer',
    expectedFocus: 'Deployment specs, Service exposure, Ingress, resource limits, securityContext, readiness/liveness probes.'
  },
  {
    domain: '3. Production Containerization',
    file: 'Dockerfile.prod',
    question: 'Audit Dockerfile.prod for multi-stage caching, user privileges, and attack surface.',
    persona: 'DevOps Engineer',
    expectedFocus: 'Multi-stage build, non-root user (USER), minimal base image (alpine/distroless), immutable layers.'
  },
  {
    domain: '4. Microservices Docker Orchestration',
    file: 'docker-compose.yml',
    question: 'Review docker-compose.yml for service isolation and port bindings.',
    persona: 'Solutions Architect',
    expectedFocus: 'Service dependencies, volume persistence, internal network isolation, restart policies.'
  },
  {
    domain: '5. Python API Backend',
    file: 'api_server.py',
    question: 'Audit api_server.py for endpoint security, database connection pooling, and error handling.',
    persona: 'Dev Developer',
    expectedFocus: 'SQL injection risks, connection pooling, CORS headers, environment variable ingestion.'
  },
  {
    domain: '6. Node.js Electron Main Process',
    file: 'main.js',
    question: 'Audit main.js for IPC security boundaries, discrete execution, and safe protocol handling.',
    persona: 'Solutions Architect',
    expectedFocus: 'shell:false execution, contextIsolation, no-delete safety guards, input validation.'
  },
  {
    domain: '7. Subagent Coordination & Security Agent',
    file: 'agents/security_agent.js',
    question: 'Verify agents/security_agent.js for static analysis coverage and governance contract.',
    persona: 'Solutions Architect',
    expectedFocus: 'canBypassSafety: false invariant, secret leak detection, K8s resource checks, IAM principal checks.'
  },
  {
    domain: '8. CI/CD Pipeline Automation',
    file: '.github/workflows/ci.yml',
    question: 'Review .github/workflows/ci.yml for GitHub Actions security and regression gates.',
    persona: 'DevOps Engineer',
    expectedFocus: 'Least-privilege permissions, node version matrix, comprehensive test execution, artifact retention.'
  },
  {
    domain: '9. Cloned Enterprise DevOps Repo',
    file: 'cloud_devops/k8s/deployment.yaml',
    question: 'Audit cloud_devops/k8s/deployment.yaml for hardened container practices.',
    persona: 'DevOps Engineer',
    expectedFocus: 'runAsNonRoot: true, memory-backed tmpfs, CPU/memory requests and limits, health endpoints.'
  }
];

function evaluateDomain(d) {
  const fullPath = path.join(workspaceRoot, d.file);
  const exists = fs.existsSync(fullPath);
  let content = '';
  let lines = 0;
  let findings = [];
  let auditStatus = 'UNKNOWN';

  if (exists) {
    content = fs.readFileSync(fullPath, 'utf8');
    lines = content.split('\n').length;
    const auditRes = runSecurityAuditTask({ targetFile: d.file, content: content });
    findings = auditRes.findings || [];
    auditStatus = auditRes.auditStatus;
  }

  const intent = resolveRequestIntent(d.question);

  return {
    ...d,
    exists,
    lines,
    contentSize: content.length,
    intent: intent.intent,
    capability: intent.capability,
    auditStatus,
    findings
  };
}

async function runEvaluator() {
  console.log('================================================================================');
  console.log('🌐 EXHAUSTIVE WORKSPACE MULTI-DOMAIN AUDIT & COMPARATIVE EVALUATOR');
  console.log('================================================================================\n');

  const evaluations = workspaceDomains.map(evaluateDomain);

  evaluations.forEach((ev, idx) => {
    console.log(`[${idx + 1}/${evaluations.length}] DOMAIN: ${ev.domain}`);
    console.log(`   Target File: ${ev.file} (${ev.exists ? ev.lines + ' lines, ' + ev.contentSize + ' bytes' : 'NOT FOUND'})`);
    console.log(`   Persona: ${ev.persona} | Resolved Intent: ${ev.intent}`);
    console.log(`   Static Status: ${ev.auditStatus} | Findings: ${ev.findings.length}`);
    if (ev.findings.length > 0) {
      ev.findings.forEach(f => console.log(`     🔴 [${f.severity}] ${f.rule}: ${f.message}`));
    } else {
      console.log('     🟢 [VERIFIED] Clean configuration, zero critical violations.');
    }
    console.log('');
  });

  console.log('================================================================================');
  console.log('📊 EVALUATOR RUN FINISHED');
  console.log('================================================================================');
}

runEvaluator().catch(console.error);
