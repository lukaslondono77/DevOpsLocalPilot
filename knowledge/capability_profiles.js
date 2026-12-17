/**
 * DevOpsLocalPilot — Deep Capability Profiles & Policy Engine
 * 
 * Pillar 1: Deterministic Policy Authority
 * 
 * Invariant:
 * The model can request a capability; the policy engine decides whether that capability is executable.
 * Never let the model itself decide that it has permission.
 */

import { CAPABILITIES } from './capability_registry.js';

export const CAPABILITY_PROFILES = {
  DEVOPS_DIAGNOSTIC: 'DEVOPS_DIAGNOSTIC',
  DEVOPS_REMEDIATION: 'DEVOPS_REMEDIATION',
  ARCHITECT: 'ARCHITECT',
  INCIDENT_RESPONDER: 'INCIDENT_RESPONDER'
};

export const PROFILE_DEFINITIONS = {
  [CAPABILITY_PROFILES.DEVOPS_DIAGNOSTIC]: {
    name: 'DevOps Diagnostic Profile',
    description: 'Read-only telemetry, log inspection, and system metrics. Remediation tools permanently disabled.',
    allowedCapabilities: new Set([
      CAPABILITIES.GIT_STATUS,
      CAPABILITIES.GIT_LOG,
      CAPABILITIES.GIT_DIFF,
      CAPABILITIES.GIT_WORKTREE_LIST,
      CAPABILITIES.DOCKER_STATUS,
      CAPABILITIES.INSPECT_GPU,
      CAPABILITIES.INSPECT_MEMORY,
      CAPABILITIES.INSPECT_NETWORK,
      CAPABILITIES.INSPECT_RUNTIME
    ]),
    remediationAllowed: false,
    requiresHumanGate: false,
    evidenceRequirement: 'HIGH'
  },
  [CAPABILITY_PROFILES.DEVOPS_REMEDIATION]: {
    name: 'DevOps Remediation Profile',
    description: 'Read-write operational tools with mandatory Human-in-the-Loop operator confirmation gate.',
    allowedCapabilities: new Set([
      CAPABILITIES.GIT_STATUS,
      CAPABILITIES.GIT_LOG,
      CAPABILITIES.GIT_DIFF,
      CAPABILITIES.GIT_WORKTREE_LIST,
      CAPABILITIES.GIT_WORKTREE_ADD,
      CAPABILITIES.GIT_WORKTREE_REMOVE,
      CAPABILITIES.GIT_CLONE,
      CAPABILITIES.GIT_PUSH,
      CAPABILITIES.DOCKER_STATUS,
      CAPABILITIES.RUN_TESTS,
      CAPABILITIES.RUN_BUILD,
      CAPABILITIES.FREE_PORT,
      CAPABILITIES.INSPECT_GPU,
      CAPABILITIES.INSPECT_MEMORY,
      CAPABILITIES.INSPECT_NETWORK,
      CAPABILITIES.INSPECT_RUNTIME
    ]),
    remediationAllowed: true,
    requiresHumanGate: true,
    evidenceRequirement: 'VERY_HIGH'
  },
  [CAPABILITY_PROFILES.ARCHITECT]: {
    name: 'Solutions Architect Profile',
    description: 'Topology, configuration, and IaC analysis. Zero active subprocess execution allowed.',
    allowedCapabilities: new Set([
      CAPABILITIES.GIT_STATUS,
      CAPABILITIES.GIT_DIFF
    ]),
    remediationAllowed: false,
    requiresHumanGate: false,
    evidenceRequirement: 'HIGH'
  },
  [CAPABILITY_PROFILES.INCIDENT_RESPONDER]: {
    name: 'Incident Responder Profile',
    description: 'Fast read-only diagnostics with pre-approved safe restart runbooks requiring operator approval.',
    allowedCapabilities: new Set([
      CAPABILITIES.GIT_STATUS,
      CAPABILITIES.DOCKER_STATUS,
      CAPABILITIES.FREE_PORT,
      CAPABILITIES.INSPECT_GPU,
      CAPABILITIES.INSPECT_MEMORY,
      CAPABILITIES.INSPECT_NETWORK,
      CAPABILITIES.INSPECT_RUNTIME
    ]),
    remediationAllowed: true,
    requiresHumanGate: true,
    evidenceRequirement: 'VERY_HIGH'
  }
};

/**
 * Evaluate if a capability is permitted under the active capability profile.
 */
export function evaluateCapabilityPermission(capabilityName, profileName = CAPABILITY_PROFILES.DEVOPS_DIAGNOSTIC) {
  const profile = PROFILE_DEFINITIONS[profileName] || PROFILE_DEFINITIONS[CAPABILITY_PROFILES.DEVOPS_DIAGNOSTIC];

  if (!profile.allowedCapabilities.has(capabilityName)) {
    return {
      allowed: false,
      profile: profileName,
      reason: `Capability "${capabilityName}" is not permitted under the active "${profile.name}" profile.`,
      requiresHumanGate: profile.requiresHumanGate
    };
  }

  return {
    allowed: true,
    profile: profileName,
    remediationAllowed: profile.remediationAllowed,
    requiresHumanGate: profile.requiresHumanGate,
    evidenceRequirement: profile.evidenceRequirement
  };
}
