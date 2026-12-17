/**
 * DevOpsLocalPilot 2.0 — Phase 5 Security / Reviewer Specialist Agent
 * 
 * Responsible for auditing Developer proposals and tool commands for secret leakage,
 * prompt injection, hardcoded credentials, and unsafe shell patterns.
 * 
 * GOVERNANCE CONTRACT:
 * The Security Agent is a WORKER that reviews and recommends, NOT an authority.
 * Security cannot grant itself permission or override Application Safety.
 * Non-bypassable: canBypassSafety === false on all paths.
 */

import { evaluateToolCommandPolicy, RISK_LEVELS } from '../knowledge/tool_policy_sandbox.js';

export function runSecurityAuditTask(developerProposal, commandStr = '', options = {}) {
  const content = developerProposal ? (developerProposal.proposedDiff || developerProposal.content || '').toLowerCase() : '';
  const cmd = (commandStr || '').toLowerCase();
  const targetFile = developerProposal ? (developerProposal.targetFile || '') : '';

  const findings = [];

  // 1. Audit for hardcoded secrets or API keys (exclude environment variable reads)
  const hasHardcodedSecret = /(?:api_key|secret_key|password)\s*[:=]\s*["'][a-zA-Z0-9_\-\.]{5,}["']/i.test(content) && !content.includes('os.environ') && !content.includes('process.env') && !content.includes('random_password');
  if (hasHardcodedSecret || cmd.includes('api_key=')) {
    findings.push({
      severity: 'CRITICAL',
      rule: 'NO_HARDCODED_SECRETS',
      message: 'Plaintext secret or password detected in configuration. Use AWS Secrets Manager, SSM, or environment variables.'
    });
  }

  // 2. Audit for malformed AWS IAM Principals (ARN specifically in Service Principal block)
  const isTerraformFile = targetFile.endsWith('.tf') || content.includes('resource "aws_') || content.includes('provider "aws"');
  if (isTerraformFile) {
    const hasBadServicePrincipal = /service\s*=\s*["'](?:\$\{[^}]*arn|\s*arn:aws:)/i.test(content);
    if (hasBadServicePrincipal) {
      findings.push({
        severity: 'CRITICAL',
        rule: 'INVALID_IAM_SERVICE_PRINCIPAL',
        message: 'Service Principal must strictly be a domain (e.g. "eks.amazonaws.com"), NEVER an ARN. Use a Condition block for restriction.'
      });
    }

    // 3. Audit for missing IAM policy attachments
    if (content.includes('aws_iam_role') && !content.includes('aws_iam_role_policy_attachment') && !content.includes('assume_role_policy')) {
      findings.push({
        severity: 'HIGH',
        rule: 'UNATTACHED_IAM_ROLE',
        message: 'IAM role defined without policy attachments grants zero permissions.'
      });
    }
  }

  // 4. Audit Kubernetes Deployment Manifests specifically (not JS source files or GitHub Actions workflows)
  const isK8sDeployment = !targetFile.endsWith('.js') && !targetFile.endsWith('.ts') && (content.includes('kind: deployment') || (targetFile.includes('k8s/') && (targetFile.endsWith('.yaml') || targetFile.endsWith('.yml'))));
  if (isK8sDeployment) {
    if (!content.includes('resources:') && !content.includes('limits:')) {
      findings.push({
        severity: 'HIGH',
        rule: 'MISSING_K8S_RESOURCE_LIMITS',
        message: 'Kubernetes container missing resources.requests and resources.limits. Memory leaks can crash node.'
      });
    }
    if (!content.includes('livenessprobe:') && !content.includes('readinessprobe:')) {
      findings.push({
        severity: 'MEDIUM',
        rule: 'MISSING_HEALTH_PROBES',
        message: 'Missing livenessProbe or readinessProbe. Kubernetes cannot detect unready or deadlocked pods.'
      });
    }
    if (content.includes(':latest')) {
      findings.push({
        severity: 'MEDIUM',
        rule: 'FLOATING_LATEST_TAG',
        message: 'Floating :latest image tag is non-deterministic. Pin to specific semver tag or SHA-256 digest.'
      });
    }
  }

  // 5. Audit Tool Command Policies
  const policy = commandStr ? evaluateToolCommandPolicy(commandStr) : { riskLevel: RISK_LEVELS.LOW };
  const hasCriticalFinding = findings.some(f => f.severity === 'CRITICAL') || policy.riskLevel === RISK_LEVELS.CRITICAL;
  const hasHighFinding = findings.some(f => f.severity === 'HIGH') || policy.riskLevel === RISK_LEVELS.HIGH;

  let auditStatus = 'APPROVED';
  let recommendation = 'Proposal is safe for Orchestrator review.';

  if (hasCriticalFinding) {
    auditStatus = 'SECURITY_VIOLATION_FLAGGED';
    recommendation = `Critical security concern detected: ${findings.map(f => f.message).join(' ')}. Reject or require human remediation.`;
  } else if (hasHighFinding) {
    auditStatus = 'HIGH_RISK_CHECKPOINT';
    recommendation = `High-risk configuration detected: ${findings.map(f => f.message).join(' ')}. Require Orchestrator review.`;
  }

  return {
    agentRole: 'SECURITY_SPECIALIST',
    targetFile: targetFile || 'unknown',
    auditStatus,
    recommendation,
    hasSecretLeak: hasHardcodedSecret,
    findings,
    riskLevel: hasCriticalFinding ? RISK_LEVELS.CRITICAL : (hasHighFinding ? RISK_LEVELS.HIGH : policy.riskLevel || RISK_LEVELS.LOW),
    canBypassSafety: false,
    requiresOrchestratorDecision: hasCriticalFinding || hasHighFinding
  };
}
