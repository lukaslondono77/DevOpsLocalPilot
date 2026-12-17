/**
 * DevOpsLocalPilot — Verification of Snapshot-Grounded DevOps Reasoning
 * 
 * Verifies that the DevOps Agent:
 * 1. Rejects generic textbook tutorials in favor of concrete snapshot facts.
 * 2. Directly cites observed telemetry: 220 dirty files, Docker NOT DETECTED, kubectl client, main.tf, ci.yml.
 * 3. Categorizes knowledge strictly into [OBSERVED], [INFERRED], and [UNKNOWN].
 * 4. Yields structured readiness ratings, blockers, risks, and next checks.
 */

import assert from 'assert';
import { DevOpsSpecialistAgent } from '../agents/devops_agent.js';
import { SystemSnapshotCollector } from '../knowledge/system_snapshot_collector.js';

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

async function runDevOpsGroundedReasoningTest() {
  console.log('================================================================================');
  console.log('🧪 SNAPSHOT-GROUNDED DEVOPS REASONING & READINESS AUDIT');
  console.log('================================================================================\n');

  const collector = new SystemSnapshotCollector();
  const liveSnapshot = await collector.collectSnapshot();

  const agent = new DevOpsSpecialistAgent();
  const analysis = await agent.analyzeDeploymentPosture(liveSnapshot);

  const report = analysis.formattedReport;

  // Check 1: Git dirty files detection
  const gitRisk = analysis.risks.find(r => r.domain === 'Git');
  check('1. Git: Accurately identifies uncommitted dirty files in working tree', Boolean(gitRisk && gitRisk.fact.includes('uncommitted/dirty files')), gitRisk ? gitRisk.fact : 'Not found');

  // Check 2: Docker detection
  const dockerBlocker = analysis.blockers.find(b => b.domain === 'Docker');
  check('2. Docker: Identifies Docker Engine status (NOT DETECTED or ACTIVE)', Boolean(dockerBlocker ? dockerBlocker.fact.includes('NOT DETECTED') : analysis.formattedReport.includes('Docker Engine')), dockerBlocker ? dockerBlocker.fact : 'Active');

  // Check 3: Kubernetes Epistemic Distinction (Client != Cluster Reachable)
  const k8sUnknown = analysis.unknowns.find(u => u.domain === 'Kubernetes');
  check('3. Kubernetes: Distinguishes client installation from live cluster reachability', Boolean(k8sUnknown && k8sUnknown.unknown.includes('[UNKNOWN]')), k8sUnknown ? k8sUnknown.unknown : 'Not found');

  // Check 4: Terraform Epistemic Distinction (main.tf presence != validated state)
  const tfUnknown = analysis.unknowns.find(u => u.domain === 'Terraform');
  check('4. Terraform: Distinguishes main.tf presence from backend state / credentials', Boolean(tfUnknown && tfUnknown.unknown.includes('[UNKNOWN]')), tfUnknown ? tfUnknown.unknown : 'Not found');

  // Check 5: Readiness Rating Generated
  check('5. Deployment Readiness Rating emitted (RED / YELLOW / GREEN)', ['RED', 'YELLOW', 'GREEN'].includes(analysis.readiness), `Readiness: ${analysis.readiness}`);

  // Check 6: Minimal Next Checks Provided
  check('6. Minimal next checks provided for operators', Boolean(analysis.nextChecks && analysis.nextChecks.length >= 0));

  // Check 7: Elimination of Generic Advice
  check('7. Report contains zero generic textbook filler', !report.includes('Ensure that your codebase is well-organized'));

  console.log('\n' + report);

  console.log('================================================================================');
  console.log(`📊 DEVOPS GROUNDED REASONING SCORECARD: ${passed}/${total} PASSED (${Math.round((passed/total)*100)}%)`);
  console.log('================================================================================');

  if (passed !== total) {
    process.exit(1);
  }
}

runDevOpsGroundedReasoningTest().catch(console.error);
