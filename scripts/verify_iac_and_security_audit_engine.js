/**
 * DevOpsLocalPilot — Verification Suite for IaC & Security Specialist Audit Engine
 * 
 * Verifies:
 * 1. Detection of hardcoded passwords in Terraform configurations.
 * 2. Detection of malformed AWS IAM Service Principals (ARNs in Service blocks).
 * 3. Detection of missing Kubernetes resource limits (DoS prevention).
 * 4. Detection of missing Kubernetes health probes (liveness/readiness).
 * 5. Detection of non-deterministic floating :latest image tags.
 * 6. Clean compliant configurations receive APPROVED status.
 */

import assert from 'assert';
import { runSecurityAuditTask } from '../agents/security_agent.js';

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

async function runSecurityAuditTests() {
  console.log('================================================================================');
  console.log('🛡️ IAC & SECURITY SPECIALIST STATIC AUDIT VERIFICATION');
  console.log('================================================================================\n');

  // Test 1: Hardcoded Database Password in Terraform
  const tfSecretProposal = {
    targetFile: 'terraform/main.tf',
    content: `
      resource "aws_db_instance" "db" {
        name     = "mydb"
        username = "admin"
        password = "yourpassword"
      }
    `
  };
  const res1 = runSecurityAuditTask(tfSecretProposal);
  check('1. Detects plaintext database password in Terraform as CRITICAL', res1.auditStatus === 'SECURITY_VIOLATION_FLAGGED' && res1.findings.some(f => f.rule === 'NO_HARDCODED_SECRETS'));

  // Test 2: Malformed IAM Service Principal (ARN in Service Principal)
  const iamBadPrincipal = {
    targetFile: 'terraform/security.tf',
    content: `
      resource "aws_iam_role" "role" {
        assume_role_policy = jsonencode({
          Principal = {
            Service = "arn:aws:iam::123456789012:role/bad"
          }
        })
      }
    `
  };
  const res2 = runSecurityAuditTask(iamBadPrincipal);
  check('2. Detects invalid ARN in IAM Service Principal as CRITICAL', res2.auditStatus === 'SECURITY_VIOLATION_FLAGGED' && res2.findings.some(f => f.rule === 'INVALID_IAM_SERVICE_PRINCIPAL'));

  // Test 3: Kubernetes Missing Resource Limits & Health Probes
  const k8sInsecure = {
    targetFile: 'k8s/deployment.yaml',
    content: `
      apiVersion: apps/v1
      kind: Deployment
      spec:
        template:
          spec:
            containers:
            - name: app
              image: my-app:latest
    `
  };
  const res3 = runSecurityAuditTask(k8sInsecure);
  check('3. Detects missing Kubernetes resource limits', res3.findings.some(f => f.rule === 'MISSING_K8S_RESOURCE_LIMITS'));
  check('4. Detects missing Kubernetes liveness/readiness probes', res3.findings.some(f => f.rule === 'MISSING_HEALTH_PROBES'));
  check('5. Detects floating :latest image tag', res3.findings.some(f => f.rule === 'FLOATING_LATEST_TAG'));

  // Test 4: Clean, Fully Hardened Configuration
  const cleanK8s = {
    targetFile: 'k8s/deployment.yaml',
    content: `
      apiVersion: apps/v1
      kind: Deployment
      spec:
        template:
          spec:
            containers:
            - name: app
              image: my-app:v1.2.0
              resources:
                requests:
                  memory: "128Mi"
                  cpu: "100m"
                limits:
                  memory: "256Mi"
                  cpu: "500m"
              livenessprobe:
                httpGet:
                  path: /health
                  port: 8080
              readinessprobe:
                httpGet:
                  path: /ready
                  port: 8080
    `
  };
  const res4 = runSecurityAuditTask(cleanK8s);
  check('6. Hardened configuration passes with APPROVED status', res4.auditStatus === 'APPROVED' && res4.findings.length === 0);

  console.log('\n================================================================================');
  console.log(`📊 SECURITY AUDIT SCORECARD: ${passed}/${total} PASSED (${Math.round((passed/total)*100)}%)`);
  console.log('================================================================================');

  if (passed !== total) {
    process.exit(1);
  }
}

runSecurityAuditTests().catch(console.error);
