/**
 * DevOpsLocalPilot 2.0 — DevOps Specialist Agent (Snapshot-Grounded Epistemic Analyzer)
 * 
 * Responsible for:
 * 1. Analyzing real System Engineering Snapshots for deployment posture.
 * 2. Citing exact observed telemetry (Git, Docker, K8s, Terraform, CI/CD, Memory, Security).
 * 3. Classifying evidence strictly as [OBSERVED], [INFERRED], or [UNKNOWN / NOT COLLECTED].
 * 4. Eliminating generic textbook advice and ungrounded hallucinations.
 * 5. Emitting actionable Deployment Readiness ratings (GREEN / YELLOW / RED) with blockers & minimal next checks.
 * 
 * GOVERNANCE CONTRACT:
 * - Worker role; non-bypassable safety.
 * - Grounded in empirical execution envelopes and snapshot ground truth.
 */

import { SystemSnapshotCollector } from '../knowledge/system_snapshot_collector.js';

export class DevOpsSpecialistAgent {
  constructor(options = {}) {
    this.rootDir = options.rootDir || process.cwd();
  }

  /**
   * Analyze the System Engineering Snapshot to evaluate deployment readiness.
   */
  async analyzeDeploymentPosture(snapshotInput = null) {
    let snapshot = snapshotInput;
    if (!snapshot) {
      const collector = new SystemSnapshotCollector({ rootDir: this.rootDir });
      snapshot = await collector.collectSnapshot();
    }

    const d = snapshot.data ? snapshot.data.domains : snapshot.domains;
    const envelope = snapshot.envelope || {};

    const blockers = [];
    const risks = [];
    const unknowns = [];
    const nextChecks = [];

    // 1. GIT REPOSITORY POSTURE
    const git = d.gitAndVCS || {};
    const gitObserved = `Branch: ${git.currentBranch || 'unknown'}, Commit: ${(git.headCommitSha || '').substring(0, 8)}, Dirty Files: ${git.dirtyFilesCount || 0}`;

    if (git.dirtyFilesCount > 0) {
      risks.push({
        domain: 'Git',
        status: 'HIGH RISK',
        fact: `[OBSERVED] Repository has ${git.dirtyFilesCount} uncommitted/dirty files on branch '${git.currentBranch}'.`,
        impact: `Deployment cannot be reliably reproduced from commit ${(git.headCommitSha || '').substring(0, 8)} because working directory changes may alter build output or runtime behavior.`,
        remediation: 'Run git status to review changes, commit verified modifications, and ensure working tree is clean before deployment.'
      });
    }

    // 2. DOCKER / CONTAINER RUNTIME
    const docker = d.containers || {};
    if (!docker.dockerAvailable) {
      blockers.push({
        domain: 'Docker',
        status: 'BLOCKER',
        fact: '[OBSERVED] Docker Engine is NOT DETECTED / offline on the host.',
        impact: 'If the deployment target relies on building or running containerized workloads, all container tasks will fail immediately.',
        remediation: 'Start the Docker daemon or verify container runtime service connectivity.'
      });
    }

    // 3. KUBERNETES DEPLOYMENT POSTURE
    const k8s = d.kubernetes || {};
    if (k8s.kubectlInstalled) {
      unknowns.push({
        domain: 'Kubernetes',
        fact: '[OBSERVED] kubectl client CLI is installed.',
        unknown: '[UNKNOWN] Cluster reachability, active kubeconfig context, node health, and namespace permissions were not collected in the local snapshot.',
        nextCheck: 'kubectl cluster-info && kubectl get nodes --request-timeout=3s'
      });
    } else {
      unknowns.push({
        domain: 'Kubernetes',
        fact: '[OBSERVED] kubectl client CLI is not installed on this host.',
        unknown: '[UNKNOWN] Whether Kubernetes is the intended deployment target.',
        nextCheck: 'Verify target orchestrator environment (K8s, ECS, Nomad, or standalone VM).'
      });
    }

    // 4. TERRAFORM / IAC STATE
    const iac = d.iacAndTerraform || {};
    if (iac.hasTerraformConfigurations) {
      unknowns.push({
        domain: 'Terraform',
        fact: `[OBSERVED] Terraform configuration artifacts present: ${iac.terraformArtifacts.join(', ')}.`,
        unknown: '[UNKNOWN] Backend initialization status, state lock availability, remote backend configuration, provider credentials, and planned drift.',
        nextCheck: 'terraform validate && terraform plan -detailed-exitcode'
      });
    }

    // 5. CI/CD WORKFLOWS
    const cicd = d.cicd || {};
    if (cicd.hasGitHubActions) {
      nextChecks.push({
        domain: 'CI/CD',
        fact: `[OBSERVED] GitHub Actions workflow configured: ${cicd.workflowFiles.join(', ')}.`,
        check: 'Verify GitHub repository secrets and branch protection rules for main.'
      });
    }

    // Determine Overall Deployment Readiness
    let readiness = 'GREEN';
    if (blockers.length > 0) {
      readiness = 'RED';
    } else if (risks.length > 0 || unknowns.length > 2) {
      readiness = 'YELLOW';
    }

    // Format Structured Analysis Report
    const report = this._formatReport({
      envelope,
      readiness,
      gitObserved,
      blockers,
      risks,
      unknowns,
      nextChecks
    });

    return {
      agentRole: 'DEVOPS_SPECIALIST',
      readiness,
      blockers,
      risks,
      unknowns,
      nextChecks,
      formattedReport: report
    };
  }

  _formatReport({ envelope, readiness, gitObserved, blockers, risks, unknowns, nextChecks }) {
    const badge = readiness === 'RED' ? '🔴 RED (DEPLOYMENT BLOCKED)' : (readiness === 'YELLOW' ? '🟡 YELLOW (HIGH RISK / UNRESOLVED UNKNOWNS)' : '🟢 GREEN (READY FOR DEPLOYMENT)');

    const lines = [
      '# DEVOPS POSTURE & DEPLOYMENT READINESS REPORT',
      `**Evaluation**: ${badge}`,
      `**Telemetry Envelope**: \`${envelope.fingerprint || 'Local Ground Truth'}\` | **Host**: \`${envelope.hostId || 'Current Host'}\``,
      '',
      '---',
      '',
      '### 1. Snapshot-Grounded Domain Analysis',
      '',
      '#### Git Version Control Posture',
      `- **[OBSERVED]**: \`${gitObserved}\``,
      `- **Assessment**: ${risks.find(r => r.domain === 'Git') ? risks.find(r => r.domain === 'Git').impact : 'Working tree clean.'}`,
      '',
      '#### Docker / Container Runtime Posture',
      `- **[OBSERVED]**: ${blockers.find(b => b.domain === 'Docker') ? 'Docker Engine NOT DETECTED.' : 'Docker Engine ACTIVE.'}`,
      `- **Assessment**: ${blockers.find(b => b.domain === 'Docker') ? blockers.find(b => b.domain === 'Docker').impact : 'Container builds supported.'}`,
      '',
      '#### Kubernetes Orchestration Posture',
      `- **[OBSERVED]**: ${unknowns.find(u => u.domain === 'Kubernetes') ? unknowns.find(u => u.domain === 'Kubernetes').fact : 'No Kubernetes client detected.'}`,
      `- **Assessment**: Client presence alone does not establish cluster connectivity. Cluster status is **[UNKNOWN]**.`,
      '',
      '#### Terraform Infrastructure as Code Posture',
      `- **[OBSERVED]**: ${unknowns.find(u => u.domain === 'Terraform') ? unknowns.find(u => u.domain === 'Terraform').fact : 'No Terraform configurations.'}`,
      `- **Assessment**: Configuration presence confirmed; remote state locking and provider credentials remain **[UNKNOWN]**.`,
      '',
      '#### CI/CD Pipeline Posture',
      `- **[OBSERVED]**: ${nextChecks.find(c => c.domain === 'CI/CD') ? nextChecks.find(c => c.domain === 'CI/CD').fact : 'No CI/CD workflows.'}`,
      '',
      '---',
      '',
      '### 2. Concrete Blockers (Must Resolve Before Deploy)',
      blockers.length === 0 ? '- None observed in snapshot.' : blockers.map(b => `- **[${b.domain}]**: ${b.fact}\n  *Impact*: ${b.impact}\n  *Action*: ${b.remediation}`).join('\n'),
      '',
      '---',
      '',
      '### 3. Critical Risks',
      risks.length === 0 ? '- None observed in snapshot.' : risks.map(r => `- **[${r.domain}]**: ${r.fact}\n  *Impact*: ${r.impact}\n  *Action*: ${r.remediation}`).join('\n'),
      '',
      '---',
      '',
      '### 4. Explicit Unknowns (Data Not in Local Snapshot)',
      unknowns.length === 0 ? '- All required data verified.' : unknowns.map(u => `- **[${u.domain}]**: ${u.unknown}\n  *Verification Command*: \`${u.nextCheck}\``).join('\n'),
      '',
      '---',
      '',
      '### 5. Minimal Next Checks to Achieve Green Status',
      nextChecks.length === 0 ? '- No immediate checks required.' : nextChecks.map(c => `- **[${c.domain}]**: ${c.check}`).join('\n')
    ];

    return lines.join('\n');
  }
}

export function runDevOpsTask(infraTarget, specContent, options = {}) {
  const agent = new DevOpsSpecialistAgent(options);
  return agent.analyzeDeploymentPosture(options.snapshot);
}
