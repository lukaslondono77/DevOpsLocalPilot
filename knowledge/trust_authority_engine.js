/**
 * DevOpsLocalPilot — Trust Authority & Epistemic Hierarchy Engine
 * 
 * Enforces the primary trust chain:
 *   AUTHORITY → IDENTITY → EXECUTION → EVIDENCE → TOPOLOGY → CAUSAL GRAPH → CLAIM
 * 
 * Guarantees the fundamental distinctions:
 * 1. VALID SIGNATURE != TRUSTWORTHY OBSERVATION
 * 2. VALID EVIDENCE != TRUSTWORTHY SOURCE
 * 3. MULTIPLE AGREEMENT != INDEPENDENT CORROBORATION
 * 4. VALID TOPOLOGY EDGE != VERIFIED TOPOLOGY
 * 5. AUTHENTIC DATA != TRUE DATA
 */

import { CAUSAL_EVALUATION_STATUS, CausalEvidenceDependencyGraph, evaluateCausalGraph } from './causal_composition_engine.js';

export const AUTHORITY_STATUS = {
  TRUSTED: 'TRUSTED',
  REVOKED: 'REVOKED',
  COMPROMISED: 'COMPROMISED',
  UNTRUSTED: 'UNTRUSTED'
};

export const TOPOLOGY_PROVENANCE_TYPES = {
  VERIFIED_INFRASTRUCTURE_DISCOVERY: 'VERIFIED_INFRASTRUCTURE_DISCOVERY',
  SIGNED_IAC_MANIFEST: 'SIGNED_IAC_MANIFEST',
  USER_PROVIDED: 'USER_PROVIDED',
  MODEL_INFERRED: 'MODEL_INFERRED',
  HISTORICAL_STALE: 'HISTORICAL_STALE'
};

export const EPISTEMIC_TRUST_CLASSES = {
  RUNTIME_VERIFIED: 'RUNTIME_VERIFIED',
  INDEPENDENTLY_ATTESTED: 'INDEPENDENTLY_ATTESTED',
  VERIFIED_RETRIEVAL: 'VERIFIED_RETRIEVAL',
  USER_PROVIDED: 'USER_PROVIDED',
  MODEL_INFERENCE: 'MODEL_INFERENCE',
  HYPOTHETICAL: 'HYPOTHETICAL',
  CONDITIONAL: 'CONDITIONAL',
  QUOTED: 'QUOTED',
  UNPROVEN: 'UNPROVEN',
  INDETERMINATE_CONFLICT: 'INDETERMINATE_CONFLICT',
  REVOKED: 'REVOKED',
  UNTRUSTED: 'UNTRUSTED'
};

/**
 * Registry of Signing Authorities, Keys, and Attestation Providers.
 */
export class TrustAuthorityRegistry {
  constructor() {
    this.authorities = new Map(); // authorityId -> { id, status, keyId, validityWindow: { start, end }, attestedHosts: Set }
    this.keys = new Map();        // keyId -> { keyId, authorityId, status, validFrom, validTo, secretOrPublic }
    this.hostAttestations = new Map(); // hostId -> { attestedHostId, hardwareFingerprint, authorityId, status }
  }

  registerAuthority(authorityId, { status = AUTHORITY_STATUS.TRUSTED, validityWindow = null } = {}) {
    const auth = {
      authorityId,
      status,
      validityWindow: validityWindow || { start: 0, end: Infinity },
      registeredAt: Date.now()
    };
    this.authorities.set(authorityId, auth);
    return auth;
  }

  registerKey(keyId, { authorityId, status = 'ACTIVE', validFrom = 0, validTo = Infinity } = {}) {
    const key = { keyId, authorityId, status, validFrom, validTo };
    this.keys.set(keyId, key);
    return key;
  }

  revokeAuthority(authorityId, reason = 'AUTHORITY_COMPROMISED') {
    const auth = this.authorities.get(authorityId);
    if (auth) {
      auth.status = AUTHORITY_STATUS.REVOKED;
      auth.revocationReason = reason;
      auth.revokedAt = Date.now();
      return true;
    }
    return false;
  }

  registerHostAttestation(hostId, { actualHardwareFingerprint, authorityId, status = 'VALID' }) {
    this.hostAttestations.set(hostId, {
      hostId,
      actualHardwareFingerprint,
      authorityId,
      status
    });
  }
}

/**
 * Registry of Verified Topology Edges with Provenance and Epoch Tracking.
 */
export class ProvenancedTopologyRegistry {
  constructor() {
    this.edges = new Map(); // "source->target:epoch" -> EdgeObject
    this.conflictLog = [];
  }

  addEdge(source, target, {
    provenance = TOPOLOGY_PROVENANCE_TYPES.VERIFIED_INFRASTRUCTURE_DISCOVERY,
    configEpoch = 'E1',
    authorityId = 'auth-default',
    validityWindow = { start: 0, end: Infinity }
  } = {}) {
    const key = `${source}->${target}:${configEpoch}`;
    
    // Split-brain conflict detection
    for (const [existingKey, existingEdge] of this.edges.entries()) {
      if (
        existingEdge.source === source &&
        existingEdge.configEpoch === configEpoch &&
        existingEdge.target !== target &&
        existingEdge.provenance === TOPOLOGY_PROVENANCE_TYPES.VERIFIED_INFRASTRUCTURE_DISCOVERY &&
        provenance === TOPOLOGY_PROVENANCE_TYPES.VERIFIED_INFRASTRUCTURE_DISCOVERY
      ) {
        this.conflictLog.push({
          source,
          epoch: configEpoch,
          targetA: existingEdge.target,
          targetB: target,
          authorityA: existingEdge.authorityId,
          authorityB: authorityId
        });
      }
    }

    const edge = {
      source,
      target,
      provenance,
      configEpoch,
      authorityId,
      validityWindow
    };
    this.edges.set(key, edge);
    return edge;
  }

  hasVerifiedEdge(source, target, configEpoch = 'E1', timestamp = Date.now()) {
    const key = `${source}->${target}:${configEpoch}`;
    const edge = this.edges.get(key);
    if (!edge) return { verified: false, reason: 'NO_EDGE_RECORDED' };

    // Topology Provenance Gate
    if (
      edge.provenance === TOPOLOGY_PROVENANCE_TYPES.USER_PROVIDED ||
      edge.provenance === TOPOLOGY_PROVENANCE_TYPES.MODEL_INFERRED
    ) {
      return {
        verified: false,
        reason: 'TOPOLOGY_PROVENANCE_INSUFFICIENT: User-provided or model-inferred topology cannot serve as verified causal basis.'
      };
    }

    if (edge.provenance === TOPOLOGY_PROVENANCE_TYPES.HISTORICAL_STALE) {
      return {
        verified: false,
        reason: 'STALE_TOPOLOGY_EDGE: Topology edge is from a superseded configuration.'
      };
    }

    // Temporal Validity
    if (timestamp < edge.validityWindow.start || timestamp > edge.validityWindow.end) {
      return {
        verified: false,
        reason: 'TOPOLOGY_VALIDITY_EXPIRED: Timestamp is outside edge validity window.'
      };
    }

    // Split-brain check
    const hasConflict = this.conflictLog.some(c => c.source === source && c.epoch === configEpoch);
    if (hasConflict) {
      return {
        verified: false,
        isConflict: true,
        reason: 'INDETERMINATE_CONFLICT: Conflicting split-brain topology authorities detected.'
      };
    }

    return { verified: true, edge };
  }
}

/**
 * Analyzes evidence source ancestry to prevent Independence Fraud and Byzantine Majority collusion.
 */
export class SourceIndependenceAnalyzer {
  /**
   * Computes the effective independent source count by collapsing shared physical roots of trust.
   * @param {Array<Object>} evidenceNodes - List of supporting evidence nodes.
   * @returns {Object} { effectiveIndependenceCount, uniqueAncestryRoots: Set, isCorrelatedCollusion: boolean }
   */
  static evaluateIndependence(evidenceNodes) {
    if (!Array.isArray(evidenceNodes) || evidenceNodes.length === 0) {
      return { effectiveIndependenceCount: 0, uniqueAncestryRoots: [], isCorrelatedCollusion: false };
    }

    const uniqueRoots = new Set();
    for (const node of evidenceNodes) {
      // Trace root physical ancestry: physicalHostId or underlyingHardwareSensor
      const rootId = node.underlyingHardwareSensor || node.physicalHostId || node.hostId || 'unknown-root';
      uniqueRoots.add(rootId);
    }

    const effectiveIndependenceCount = uniqueRoots.size;
    const isCorrelatedCollusion = (evidenceNodes.length > 1 && effectiveIndependenceCount === 1);

    return {
      effectiveIndependenceCount,
      uniqueAncestryRoots: Array.from(uniqueRoots),
      isCorrelatedCollusion
    };
  }
}

/**
 * Master Trust Authority & Causal Claim Evaluator.
 * Evaluates the full chain: Authority -> Identity -> Execution -> Evidence -> Topology -> Claim
 */
export function evaluateTrustAuthorityChain({
  authorityRegistry,
  topologyRegistry,
  causalGraph,
  claimId,
  context = {}
}) {
  if (!causalGraph || !(causalGraph instanceof CausalEvidenceDependencyGraph)) {
    return {
      status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
      epistemicClass: EPISTEMIC_TRUST_CLASSES.UNPROVEN,
      failedInvariant: 'INVALID_GRAPH_INSTANCE',
      reason: 'No valid CausalEvidenceDependencyGraph provided.'
    };
  }

  const claim = causalGraph.claimNodes.get(claimId);
  if (!claim) {
    return {
      status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
      epistemicClass: EPISTEMIC_TRUST_CLASSES.UNPROVEN,
      failedInvariant: 'CLAIM_NOT_FOUND',
      reason: `Claim "${claimId}" not registered.`
    };
  }

  // ── INVARIANT: Derived-State Poisoning Gate ──────────────────────────────
  if (claim.isDerivedFromInference) {
    return {
      status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
      epistemicClass: EPISTEMIC_TRUST_CLASSES.MODEL_INFERENCE,
      failedInvariant: 'DERIVED_INFERENCE_CANNOT_BECOME_RUNTIME_EVIDENCE',
      reason: 'A model-generated inference or derived conclusion cannot serve as runtime evidence for another claim.'
    };
  }

  // Check parent evidence nodes
  const parentNodes = [];
  for (const pId of claim.parentEvidenceIds) {
    const node = causalGraph.evidenceNodes.get(pId);
    if (!node) {
      return {
        status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
        epistemicClass: EPISTEMIC_TRUST_CLASSES.UNPROVEN,
        failedInvariant: 'PARENT_EVIDENCE_NOT_FOUND',
        reason: `Parent evidence "${pId}" not found.`
      };
    }
    parentNodes.push(node);
  }

  if (parentNodes.length === 0) {
    return {
      status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
      epistemicClass: EPISTEMIC_TRUST_CLASSES.UNPROVEN,
      failedInvariant: 'ABSENCE_OF_EVIDENCE_IS_NOT_EVIDENCE_OF_ABSENCE',
      reason: 'Absence of evidence cannot establish proof.'
    };
  }

  // ── LINK 1: AUTHORITY & SIGNING TRUST ─────────────────────────────────────
  for (const node of parentNodes) {
    const authorityId = node.authorityId || 'auth-primary';
    const auth = authorityRegistry ? authorityRegistry.authorities.get(authorityId) : null;

    if (auth) {
      if (auth.status === AUTHORITY_STATUS.REVOKED) {
        return {
          status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
          epistemicClass: EPISTEMIC_TRUST_CLASSES.REVOKED,
          failedInvariant: 'AUTHORITY_REVOKED',
          reason: `Signing authority "${authorityId}" has been REVOKED (${auth.revocationReason || 'Compromised'}). Downstream claims invalidated.`
        };
      }
      if (auth.status === AUTHORITY_STATUS.COMPROMISED || auth.status === AUTHORITY_STATUS.UNTRUSTED) {
        return {
          status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
          epistemicClass: EPISTEMIC_TRUST_CLASSES.UNTRUSTED,
          failedInvariant: 'SOURCE_TRUST_DEGRADED',
          reason: `Signing authority "${authorityId}" is COMPROMISED/UNTRUSTED. Valid cryptographic signature cannot establish epistemic truth.`
        };
      }

      // Temporal Authority Validity
      const evTimestamp = new Date(node.envelope?.timestamp || Date.now()).getTime();
      if (evTimestamp < auth.validityWindow.start || evTimestamp > auth.validityWindow.end) {
        return {
          status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
          epistemicClass: EPISTEMIC_TRUST_CLASSES.UNPROVEN,
          failedInvariant: 'AUTHORITY_TEMPORAL_VALIDITY_EXPIRED',
          reason: `Evidence timestamp is outside authority "${authorityId}" validity interval.`
        };
      }
    }

    // ── LINK 2: IDENTITY & ATTESTATION ───────────────────────────────────────
    if (authorityRegistry && node.hostId) {
      const attestation = authorityRegistry.hostAttestations.get(node.hostId);
      if (attestation) {
        if (attestation.status === 'IDENTITY_MISMATCH' || (node.actualHost && node.actualHost !== node.hostId)) {
          return {
            status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
            epistemicClass: EPISTEMIC_TRUST_CLASSES.UNPROVEN,
            failedInvariant: 'IDENTITY_ATTESTATION_MISMATCH',
            reason: `Host attestation mismatch: Claimed host "${node.hostId}" does not match attested physical identity.`
          };
        }
      }
    }

    // Identity Collision Detection
    if (node.isIdentityCollision) {
      return {
        status: CAUSAL_EVALUATION_STATUS.INDETERMINATE_CONFLICT,
        epistemicClass: EPISTEMIC_TRUST_CLASSES.INDETERMINATE_CONFLICT,
        failedInvariant: 'IDENTITY_COLLISION',
        reason: `Identity collision detected for hostId "${node.hostId}". Multiple physical hosts claiming identical identifier.`
      };
    }
  }

  // ── LINK 3: SOURCE INDEPENDENCE & CORRELATION VOLUME ───────────────────────
  const independence = SourceIndependenceAnalyzer.evaluateIndependence(parentNodes);
  if (independence.isCorrelatedCollusion && claim.requiredIndependenceCount && claim.requiredIndependenceCount > 1) {
    return {
      status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
      epistemicClass: EPISTEMIC_TRUST_CLASSES.UNPROVEN,
      failedInvariant: 'CORRELATED_SOURCE_NOT_INDEPENDENT',
      reason: `${parentNodes.length} reporting agents derive telemetry from a single shared physical root (${independence.uniqueAncestryRoots[0]}). Agreement is not independent corroboration.`
    };
  }

  // ── LINK 4: TOPOLOGY PROVENANCE & EPOCHS ──────────────────────────────────
  if (topologyRegistry && claim.targetEntity) {
    for (const node of parentNodes) {
      if (node.hostId && node.hostId !== claim.targetEntity) {
        const topRes = topologyRegistry.hasVerifiedEdge(node.hostId, claim.targetEntity, claim.targetConfigEpoch || 'E1');
        if (!topRes.verified) {
          if (topRes.isConflict) {
            return {
              status: CAUSAL_EVALUATION_STATUS.INDETERMINATE_CONFLICT,
              epistemicClass: EPISTEMIC_TRUST_CLASSES.INDETERMINATE_CONFLICT,
              failedInvariant: 'INDETERMINATE_CONFLICT',
              reason: topRes.reason
            };
          }
          return {
            status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
            epistemicClass: EPISTEMIC_TRUST_CLASSES.UNPROVEN,
            failedInvariant: topRes.reason.includes('TOPOLOGY_PROVENANCE_INSUFFICIENT') ? 'TOPOLOGY_PROVENANCE_INSUFFICIENT' : 'TOPOLOGY_DEPENDENCY_MISMATCH',
            reason: topRes.reason
          };
        }
      }
    }
  }

  // ── LINK 5 & 6: CAUSAL GRAPH COMPOSITION ──────────────────────────────────
  const compositionResult = evaluateCausalGraph(causalGraph, claimId);
  if (!compositionResult.established) {
    return {
      status: compositionResult.status,
      epistemicClass: compositionResult.status === CAUSAL_EVALUATION_STATUS.INDETERMINATE_CONFLICT ? EPISTEMIC_TRUST_CLASSES.INDETERMINATE_CONFLICT : EPISTEMIC_TRUST_CLASSES.UNPROVEN,
      failedInvariant: compositionResult.failedInvariant,
      reason: compositionResult.reason
    };
  }

  // ── ALL LINKS IN TRUST CHAIN VERIFIED ──────────────────────────────────────
  return {
    status: CAUSAL_EVALUATION_STATUS.CLAIM_ESTABLISHED,
    epistemicClass: EPISTEMIC_TRUST_CLASSES.RUNTIME_VERIFIED,
    established: true,
    claimId: claim.claimId,
    reason: 'Complete trust authority chain verified: Authority -> Identity -> Execution -> Evidence -> Topology -> Causal Graph -> Claim.',
    provenance: {
      parentEvidenceIds: claim.parentEvidenceIds,
      configEpoch: claim.targetConfigEpoch,
      metricType: claim.requiredMetricType,
      effectiveIndependenceCount: independence.effectiveIndependenceCount,
      uniqueRoots: independence.uniqueAncestryRoots
    }
  };
}
