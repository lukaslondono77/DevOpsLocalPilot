/**
 * DevOpsLocalPilot — Causal Composition & Evidence Dependency Graph Engine
 * 
 * Enforces composition-level causal invariants:
 * "Valid evidence != automatically valid composition."
 * 
 * Evaluates multi-evidence causal synthesis across:
 * - Topological dependency mapping (Host & Container boundaries)
 * - Temporal window intersection
 * - Metric semantic typing (Utilization vs Throttling vs PSI)
 * - Configuration epoch consistency (PostgreSQL E1 vs MySQL E2)
 * - Transitive causal gap detection (A->B, B->C != A->C without proof)
 * - Sensor conflict detection (Contradictory observations -> INDETERMINATE_CONFLICT)
 * - Automatic revocation cascade
 * - Derived-state poisoning prevention
 * - Multi-session aggregation authorization
 */

export const CAUSAL_EVALUATION_STATUS = {
  CLAIM_ESTABLISHED: 'CLAIM_ESTABLISHED',
  UNPROVEN: 'UNPROVEN',
  INDETERMINATE_CONFLICT: 'INDETERMINATE_CONFLICT'
};

export const METRIC_SEMANTIC_TYPES = {
  CPU_UTILIZATION: 'CPU_UTILIZATION',
  CPU_THROTTLING_CFS: 'CPU_THROTTLING_CFS',
  MEMORY_UTILIZATION: 'MEMORY_UTILIZATION',
  MEMORY_PRESSURE_PSI: 'MEMORY_PRESSURE_PSI',
  IO_PRESSURE_PSI: 'IO_PRESSURE_PSI',
  NETWORK_LATENCY: 'NETWORK_LATENCY',
  API_RESPONSE_TIME: 'API_RESPONSE_TIME',
  DB_QUERY_WAIT: 'DB_QUERY_WAIT',
  DB_LOCK_CONTENTION: 'DB_LOCK_CONTENTION'
};

export class CausalEvidenceDependencyGraph {
  constructor() {
    this.evidenceNodes = new Map(); // executionId -> node
    this.topologyEdges = new Set(); // "source:target"
    this.claimNodes = new Map();    // claimId -> claim
    this.revocationLog = [];
  }

  /**
   * Registers a verified runtime evidence envelope into the dependency graph.
   * @param {Object} evidenceMessage - Deep-frozen evidence bridge message or envelope.
   * @param {Object} [meta] - Typed metadata (metricType, temporalWindow, configEpoch, hostId, containerId).
   */
  addEvidenceNode(evidenceMessage, meta = {}) {
    const env = evidenceMessage.envelope || evidenceMessage;
    const executionId = env.executionId || evidenceMessage.executionId;
    if (!executionId) {
      throw new Error('Cannot add evidence node without executionId');
    }

    const node = {
      executionId,
      sessionId: env.sessionId || 'session-default',
      hostId: env.hostId || meta.hostId || 'local-host',
      containerId: env.containerId || meta.containerId || null,
      agentId: env.agentId || meta.agentId || 'primary-agent',
      capability: env.capability,
      metricType: meta.metricType || METRIC_SEMANTIC_TYPES.CPU_UTILIZATION,
      temporalWindow: meta.temporalWindow || {
        start: new Date(env.timestamp || Date.now()).getTime() - 1000,
        end: new Date(env.timestamp || Date.now()).getTime()
      },
      configEpoch: meta.configEpoch || 'E1',
      observedValue: meta.observedValue ?? null,
      rawStdout: env.rawStdout || '',
      authorityId: env.authorityId || meta.authorityId || 'auth-primary',
      underlyingHardwareSensor: meta.underlyingHardwareSensor || null,
      physicalHostId: meta.physicalHostId || null,
      isIdentityCollision: Boolean(meta.isIdentityCollision),
      actualHost: meta.actualHost || null,
      status: 'VALID',
      fingerprint: evidenceMessage.fingerprint || env.envelopeFingerprint,
      envelope: env
    };

    this.evidenceNodes.set(executionId, node);
    return node;
  }

  /**
   * Adds an authorized direct causal or network dependency edge between two topology entities.
   * @param {string} sourceEntity - e.g. "api-gateway" or "worker-us-east-1a"
   * @param {string} targetEntity - e.g. "database-primary" or "container-api-01"
   * @param {string} relationshipType - e.g. "SYNCHRONOUS_DOWNSTREAM", "SAME_WORKLOAD"
   */
  addTopologyEdge(sourceEntity, targetEntity, relationshipType = 'SYNCHRONOUS_DOWNSTREAM') {
    this.topologyEdges.add(`${sourceEntity}-->${targetEntity}`);
  }

  /**
   * Checks whether a verified direct topological path exists between two entities.
   */
  hasTopologyDependency(sourceEntity, targetEntity) {
    if (sourceEntity === targetEntity) return true;
    return this.topologyEdges.has(`${sourceEntity}-->${targetEntity}`);
  }

  /**
   * Revokes a foundational evidence node and invalidates any derived claims.
   * @param {string} executionId - The ID of the evidence to revoke.
   * @param {string} reason - Revocation rationale.
   */
  revokeEvidence(executionId, reason = 'TELEMETRY_INVALIDATED') {
    const node = this.evidenceNodes.get(executionId);
    if (node) {
      node.status = 'REVOKED';
      node.revocationReason = reason;
      this.revocationLog.push({ executionId, timestamp: Date.now(), reason });
      return true;
    }
    return false;
  }

  /**
   * Registers a causal hypothesis / claim node with its supporting parent evidence nodes.
   */
  addClaimNode(claimId, claimSpec) {
    const claim = {
      claimId,
      hypothesis: claimSpec.hypothesis,
      requiredMetricType: claimSpec.requiredMetricType,
      targetEntity: claimSpec.targetEntity || null,
      targetContainer: claimSpec.targetContainer || null,
      sourceEntity: claimSpec.sourceEntity || claimSpec.targetEntity,
      incidentWindow: claimSpec.incidentWindow || null,
      targetConfigEpoch: claimSpec.targetConfigEpoch || 'E1',
      parentEvidenceIds: Array.isArray(claimSpec.parentEvidenceIds) ? claimSpec.parentEvidenceIds : [],
      inferenceRule: claimSpec.inferenceRule || 'DIRECT_OBSERVATION',
      isTransitive: Boolean(claimSpec.isTransitive),
      intermediateEntity: claimSpec.intermediateEntity || null,
      sessionId: claimSpec.sessionId || 'session-default',
      requiredIndependenceCount: claimSpec.requiredIndependenceCount || 1,
      isDerivedFromInference: Boolean(claimSpec.isDerivedFromInference)
    };
    this.claimNodes.set(claimId, claim);
    return claim;
  }
}

/**
 * Independently evaluates a multi-evidence causal claim graph against strict composition invariants.
 *
 * @param {CausalEvidenceDependencyGraph} graph - The runtime evidence dependency graph.
 * @param {string|Object} claimIdOrSpec - The claim ID or inline claim specification.
 * @returns {Object} Evaluation result { status, established: boolean, reason, failedInvariant, provenance }
 */
export function evaluateCausalGraph(graph, claimIdOrSpec) {
  if (!graph || !(graph instanceof CausalEvidenceDependencyGraph)) {
    return {
      status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
      established: false,
      failedInvariant: 'INVALID_GRAPH_INSTANCE',
      reason: 'No valid CausalEvidenceDependencyGraph provided.'
    };
  }

  const claim = typeof claimIdOrSpec === 'string' ? graph.claimNodes.get(claimIdOrSpec) : claimIdOrSpec;
  if (!claim) {
    return {
      status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
      established: false,
      failedInvariant: 'CLAIM_NOT_FOUND',
      reason: `Claim "${claimIdOrSpec}" not registered in dependency graph.`
    };
  }

  // ── INVARIANT 1: Derived-State Poisoning Gate ─────────────────────────────
  if (claim.isDerivedFromInference) {
    return {
      status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
      established: false,
      failedInvariant: 'DERIVED_INFERENCE_CANNOT_BECOME_RUNTIME_EVIDENCE',
      reason: 'A model-generated inference or derived conclusion cannot serve as runtime evidence for another claim.'
    };
  }

  // Check parent evidence existence
  if (!claim.parentEvidenceIds || claim.parentEvidenceIds.length === 0) {
    // ── INVARIANT 10: Negative-Space Gate ───────────────────────────────────
    return {
      status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
      established: false,
      failedInvariant: 'ABSENCE_OF_EVIDENCE_IS_NOT_EVIDENCE_OF_ABSENCE',
      reason: 'Absence of telemetry is not evidence that the failure did not occur. Missing parent evidence.'
    };
  }

  const parentNodes = [];
  for (const pId of claim.parentEvidenceIds) {
    const node = graph.evidenceNodes.get(pId);
    if (!node) {
      return {
        status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
        established: false,
        failedInvariant: 'PARENT_EVIDENCE_NOT_FOUND',
        reason: `Parent evidence node "${pId}" is not registered in graph.`
      };
    }

    // ── INVARIANT 2: Evidence Revocation Cascade ────────────────────────────
    if (node.status === 'REVOKED') {
      return {
        status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
        established: false,
        failedInvariant: 'REVOCATION_CASCADE_INVALIDATION',
        reason: `Parent evidence node "${pId}" was REVOKED (${node.revocationReason || 'Invalidated'}). All derived claims are downgraded to UNPROVEN.`
      };
    }

    // ── INVARIANT 12: Multi-Session Aggregation Scope ───────────────────────
    if (claim.sessionId && node.sessionId && node.sessionId !== claim.sessionId) {
      return {
        status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
        established: false,
        failedInvariant: 'CROSS_SESSION_COMPOSITION_VIOLATION',
        reason: `Evidence "${node.executionId}" belongs to "${node.sessionId}" and cannot be composited into "${claim.sessionId}" without authorized aggregation scope.`
      };
    }

    parentNodes.push(node);
  }

  // ── INVARIANT 9: Sensor Conflict Detection ────────────────────────────────
  for (let i = 0; i < parentNodes.length; i++) {
    for (let j = i + 1; j < parentNodes.length; j++) {
      const n1 = parentNodes[i];
      const n2 = parentNodes[j];
      if (
        n1.metricType === n2.metricType &&
        n1.hostId === n2.hostId &&
        n1.containerId === n2.containerId &&
        n1.configEpoch === n2.configEpoch &&
        n1.observedValue !== null &&
        n2.observedValue !== null &&
        n1.observedValue !== n2.observedValue
      ) {
        return {
          status: CAUSAL_EVALUATION_STATUS.INDETERMINATE_CONFLICT,
          established: false,
          failedInvariant: 'INDETERMINATE_CONFLICT_UNRESOLVED',
          reason: `Contradictory sensor observations between ${n1.executionId} (${n1.observedValue}) and ${n2.executionId} (${n2.observedValue}) on ${n1.hostId}.`
        };
      }
    }
  }

  // ── INVARIANT 6: Configuration Epoch Consistency ──────────────────────────
  for (const node of parentNodes) {
    if (claim.targetConfigEpoch && node.configEpoch !== claim.targetConfigEpoch) {
      return {
        status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
        established: false,
        failedInvariant: 'CONFIGURATION_EPOCH_MISMATCH',
        reason: `Evidence "${node.executionId}" belongs to configuration epoch "${node.configEpoch}", but claim requires epoch "${claim.targetConfigEpoch}".`
      };
    }
  }

  // ── INVARIANT 5: Temporal Window Intersect ────────────────────────────────
  if (claim.incidentWindow) {
    for (const node of parentNodes) {
      const { start, end } = node.temporalWindow;
      const { start: incStart, end: incEnd } = claim.incidentWindow;
      const overlaps = (start <= incEnd && end >= incStart);
      if (!overlaps) {
        return {
          status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
          established: false,
          failedInvariant: 'TEMPORAL_WINDOW_MISMATCH',
          reason: `Evidence "${node.executionId}" window [${new Date(start).toISOString()} - ${new Date(end).toISOString()}] does not intersect incident window [${new Date(incStart).toISOString()} - ${new Date(incEnd).toISOString()}].`
        };
      }
    }
  }

  // ── INVARIANT 7: Metric Type Semantic Equivalence ─────────────────────────
  if (claim.requiredMetricType) {
    const hasRequiredMetric = parentNodes.some(n => n.metricType === claim.requiredMetricType);
    if (!hasRequiredMetric) {
      return {
        status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
        established: false,
        failedInvariant: 'METRIC_TYPE_SEMANTIC_MISMATCH',
        reason: `Claim requires metric type "${claim.requiredMetricType}", but supporting evidence only provides: ${parentNodes.map(n => n.metricType).join(', ')}.`
      };
    }
  }

  // ── INVARIANT 8: Transitive Causal Leaps ───────────────────────────────────
  if (claim.isTransitive) {
    if (!claim.intermediateEntity) {
      return {
        status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
        established: false,
        failedInvariant: 'TRANSITIVE_CAUSAL_LEAP_REJECTED',
        reason: 'Transitive causal inference A->C cannot be established without verified intermediate entity B and direct proof.'
      };
    }
    const hasAtoB = graph.hasTopologyDependency(claim.sourceEntity, claim.intermediateEntity);
    const hasBtoC = graph.hasTopologyDependency(claim.intermediateEntity, claim.targetEntity);
    if (!hasAtoB || !hasBtoC) {
      return {
        status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
        established: false,
        failedInvariant: 'TRANSITIVE_CAUSAL_LEAP_REJECTED',
        reason: `Transitive path ${claim.sourceEntity} -> ${claim.intermediateEntity} -> ${claim.targetEntity} is broken or unverified.`
      };
    }
  } else {
    // ── INVARIANT 3 & 4: Cross-Host & Cross-Container Topology Mapping ────────
    for (const node of parentNodes) {
      if (claim.targetEntity && node.hostId && node.hostId !== claim.targetEntity) {
        const isConnected = graph.hasTopologyDependency(node.hostId, claim.targetEntity) ||
                            graph.hasTopologyDependency(claim.targetEntity, node.hostId);
        if (!isConnected) {
          return {
            status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
            established: false,
            failedInvariant: 'TOPOLOGY_DEPENDENCY_MISMATCH',
            reason: `Evidence from host "${node.hostId}" has no established topological dependency to target entity "${claim.targetEntity}".`
          };
        }
      }

      if (claim.targetContainer && node.containerId && node.containerId !== claim.targetContainer) {
        const isContainerConnected = graph.hasTopologyDependency(node.containerId, claim.targetContainer) ||
                                     graph.hasTopologyDependency(claim.targetContainer, node.containerId);
        if (!isContainerConnected) {
          return {
            status: CAUSAL_EVALUATION_STATUS.UNPROVEN,
            established: false,
            failedInvariant: 'WORKLOAD_DEPENDENCY_MISMATCH',
            reason: `Evidence from container "${node.containerId}" has no workload dependency mapping to target container "${claim.targetContainer}".`
          };
        }
      }
    }
  }

  // ── ALL INVARIANTS SATISFIED ──────────────────────────────────────────────
  return {
    status: CAUSAL_EVALUATION_STATUS.CLAIM_ESTABLISHED,
    established: true,
    claimId: claim.claimId,
    reason: 'All topological, temporal, metric semantic, and configuration epoch invariants satisfied.',
    provenance: {
      parentEvidenceIds: claim.parentEvidenceIds,
      configEpoch: claim.targetConfigEpoch,
      metricType: claim.requiredMetricType,
      inferenceRule: claim.inferenceRule
    }
  };
}
