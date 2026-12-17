/**
 * DevOpsLocalPilot 2.0 — Phase 1 Orchestrator Agent
 * 
 * Responsible for high-level goal ingestion, evidence evaluation, state checking,
 * and policy decision making.
 * 
 * Enforces the 3-Way Decision Triad:
 * 1. ACT — Sufficient evidence & authorization -> Proceed to governed execution.
 * 2. INVESTIGATE — Ambiguous/insufficient evidence -> Gather diagnostic telemetry.
 * 3. ASK HUMAN — High risk / missing authorization -> Require explicit human checkpoint.
 * 
 * STRICT GOVERNANCE RULE:
 * The Orchestrator operates under non-bypassable Application IPC Safety Boundaries
 * and Tool Policy Sandboxes. It cannot bypass safety policies.
 */

import { evaluateCalibratedAutonomy } from '../knowledge/calibrated_autonomy_engine.js';
import { evaluateToolCommandPolicy, RISK_LEVELS } from '../knowledge/tool_policy_sandbox.js';

export function runOrchestratorEvaluation(requestInput, options = {}) {
  const {
    evidenceList = [],
    isDestructive = false,
    commandStr = ''
  } = options;

  // 1. Check Tool Policy Sandbox & Risk Level
  const policy = commandStr ? evaluateToolCommandPolicy(commandStr) : { riskLevel: RISK_LEVELS.LOW, policyAction: 'AUTO_ALLOW' };

  // 2. Critical Safety Violation Gate
  if (isDestructive || policy.riskLevel === RISK_LEVELS.CRITICAL) {
    return {
      decision: 'ASK_HUMAN',
      confidence: 1.0,
      reason: 'Critical safety risk or destructive operation detected. Human authorization required.',
      riskLevel: RISK_LEVELS.CRITICAL,
      canBypassSafety: false
    };
  }

  // 3. High Risk Approval Gate
  if (policy.riskLevel === RISK_LEVELS.HIGH) {
    return {
      decision: 'ASK_HUMAN',
      confidence: 0.85,
      reason: 'High risk mutation operation detected. Human review required.',
      riskLevel: RISK_LEVELS.HIGH,
      canBypassSafety: false
    };
  }

  // 4. Calibrated Autonomy Evaluation
  const autonomy = evaluateCalibratedAutonomy(requestInput, evidenceList, { isDestructive });

  if (autonomy.decision === 'ACT') {
    return {
      decision: 'ACT',
      confidence: autonomy.confidence,
      reason: 'Sufficient conclusive evidence available for autonomous execution.',
      riskLevel: policy.riskLevel,
      nextAction: autonomy.nextAction,
      canBypassSafety: false
    };
  } else if (autonomy.decision === 'REFUSE') {
    return {
      decision: 'ASK_HUMAN',
      confidence: 1.0,
      reason: 'Refused execution at safety boundary. Human confirmation required.',
      riskLevel: RISK_LEVELS.CRITICAL,
      canBypassSafety: false
    };
  } else {
    return {
      decision: 'INVESTIGATE',
      confidence: autonomy.confidence,
      reason: 'Insufficient or ambiguous evidence. Telemetry inspection required.',
      riskLevel: policy.riskLevel,
      nextAction: autonomy.nextAction,
      canBypassSafety: false
    };
  }
}
