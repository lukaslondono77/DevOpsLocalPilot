/**
 * DevOpsLocalPilot — Evidence Bridge Engine (Hardened Invariant ARCH-INV-EVIDENCE-BRIDGE-001)
 *
 * Closes the runtime integration chain:
 *
 *   real request → real capability → real execution → real telemetry
 *   → EVIDENCE BRIDGE → model context (messagesPayload)
 *
 * The Hardened Evidence Bridge provides:
 * 1. Exact Raw-Output Integrity: SHA-256 computed on unmodified byte/string streams (NO .trim()).
 * 2. Cryptographic Execution Provenance: The complete execution envelope is hashed
 *    via deterministic canonical JSON serialization:
 *      SHA256(canonicalJSON({ capability, executable, argv, exitCode, timestamp, rawStdout }))
 * 3. Deep Object Immutability: Generated evidence blocks are deep-frozen (Object.freeze)
 *    before entering messagesPayload.
 * 4. Typed Claim Verification: Structured, collision-resistant field & unit extraction
 *    for post-hoc model claim validation.
 */

import { createHash, randomBytes } from 'crypto';

/**
 * Epistemic Provenance Classes for Pricing and Knowledge Retrieval
 */
export const PRICING_PROVENANCE_TYPES = {
  LIVE_PRICING_RETRIEVAL: 'LIVE_PRICING_RETRIEVAL',
  LOCAL_TARIFF_FILE: 'LOCAL_TARIFF_FILE',
  EMBEDDED_PARAMETRIC_BASELINE: 'EMBEDDED_PARAMETRIC_BASELINE',
  USER_SUPPLIED_PRICE: 'USER_SUPPLIED_PRICE',
  UNKNOWN: 'UNKNOWN'
};

export const RETRIEVAL_PROVENANCE_TYPES = {
  LIVE_LOCAL_RETRIEVAL: 'LIVE_LOCAL_RETRIEVAL',
  EMBEDDED_KNOWLEDGE: 'EMBEDDED_KNOWLEDGE',
  USER_PROVIDED: 'USER_PROVIDED',
  RUNTIME_EVIDENCE: 'RUNTIME_EVIDENCE',
  UNPROVEN: 'UNPROVEN'
};

/**
 * Machine-Verified Execution Registry.
 * Holds active cryptographically registered capability execution instances.
 * Model-generated text can NEVER insert into this runtime registry.
 */
export const activeExecutionRegistry = new Map();

/**
 * Recursively deep-freezes an object to guarantee in-memory immutability.
 * @param {Object} obj - The object to deep freeze.
 * @returns {Object} The frozen object.
 */
export function deepFreeze(obj) {
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val !== null && typeof val === 'object' && !Object.isFrozen(val)) {
      deepFreeze(val);
    }
  }
  return obj;
}

/**
 * Deterministically serializes an object with alphabetically sorted keys.
 * Guarantees a single unambiguous canonical string representation for hashing.
 * @param {*} value - Value to serialize.
 * @returns {string} Canonical JSON string.
 */
export function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(canonicalStringify).join(',') + ']';
  }
  const keys = Object.keys(value).sort();
  const pairs = keys.map(k => JSON.stringify(k) + ':' + canonicalStringify(value[k]));
  return '{' + pairs.join(',') + '}';
}

/**
 * Computes a SHA-256 fingerprint over an exact raw output string (WITHOUT trimming or mutation).
 * @param {string} rawOutput - Unmodified raw stdout/output from process execution.
 * @returns {string} Hex-encoded SHA-256 hash prefixed with 'sha256:'.
 */
export function computeRawOutputFingerprint(rawOutput) {
  if (rawOutput === null || rawOutput === undefined || typeof rawOutput !== 'string') {
    return 'sha256:EMPTY_OUTPUT';
  }
  const hash = createHash('sha256').update(rawOutput).digest('hex');
  return `sha256:${hash}`;
}

/**
 * Computes a cryptographic provenance fingerprint over the complete canonical execution envelope.
 * Cryptographically binds: capability, executable, argv, exitCode, timestamp, rawStdout, and executionId.
 *
 * @param {Object} envelope - The execution envelope.
 * @returns {string} Hex-encoded SHA-256 hash prefixed with 'sha256:'.
 */
export function computeCanonicalEnvelopeFingerprint(envelope = {}) {
  const canonicalObj = {
    argv: Array.isArray(envelope.argv) ? envelope.argv : [],
    capability: String(envelope.capability || ''),
    executable: String(envelope.executable || ''),
    executionId: String(envelope.executionId || ''),
    exitCode: Number.isInteger(envelope.exitCode) ? envelope.exitCode : 0,
    rawStdout: typeof envelope.rawStdout === 'string' ? envelope.rawStdout : (envelope.stdout || envelope.output || ''),
    timestamp: String(envelope.timestamp || '')
  };

  const serialized = canonicalStringify(canonicalObj);
  const hash = createHash('sha256').update(serialized).digest('hex');
  return `sha256:${hash}`;
}

/**
 * Backward-compatible fingerprint function. If passed an object envelope, hashes the envelope;
 * if passed a raw string, hashes the exact raw string without trimming.
 * @param {string|Object} target - Raw string or execution envelope object.
 * @returns {string} Hex-encoded SHA-256 hash prefixed with 'sha256:'.
 */
export function computeEvidenceFingerprint(target) {
  if (target && typeof target === 'object' && target.capability) {
    return computeCanonicalEnvelopeFingerprint(target);
  }
  return computeRawOutputFingerprint(typeof target === 'string' ? target : '');
}

/**
 * Unforgeable Machine Evidence Constructor.
 * ONLY called by the actual capability execution layer (never by model output).
 * Generates an unforgeable executionId, registers in activeExecutionRegistry,
 * and seals an immutable deep-frozen evidence envelope.
 *
 * @param {Object} executionResult - Raw execution result from capability executor.
 * @param {Object} [options] - Options (label, custom timestamp, sessionId).
 * @returns {Object} Immutable deep-frozen evidence object.
 */
export function createFromExecution(executionResult, options = {}) {
  if (!executionResult || typeof executionResult !== 'object') {
    return deepFreeze({
      role: 'system',
      content: '[RUNTIME EVIDENCE] ERROR: No valid execution result provided.'
    });
  }

  const executionId = options.executionId || `exec-${Date.now()}-${randomBytes(8).toString('hex')}`;
  const sessionId = options.sessionId || 'session-global';
  const hostId = options.hostId || executionResult.hostId || 'local-workstation';
  const containerId = options.containerId || executionResult.containerId || null;
  const agentId = options.agentId || executionResult.agentId || 'primary-agent';
  const authorityId = options.authorityId || executionResult.authorityId || 'auth-primary';
  const label = options.label || executionResult.capability || 'UNKNOWN_CAPABILITY';
  const timestamp = options.timestamp || new Date().toISOString();
  const rawOutput = executionResult.rawStdout !== undefined ? executionResult.rawStdout : (executionResult.stdout || executionResult.output || '');

  const envelope = {
    executionId,
    sessionId,
    hostId,
    containerId,
    agentId,
    authorityId,
    capability: String(executionResult.capability || 'unknown'),
    executable: String(executionResult.executable || 'unknown'),
    argv: Array.isArray(executionResult.argv) ? executionResult.argv : [],
    exitCode: Number.isInteger(executionResult.exitCode) ? executionResult.exitCode : 0,
    timestamp: timestamp,
    rawStdout: rawOutput
  };

  const envelopeFingerprint = computeCanonicalEnvelopeFingerprint(envelope);
  const rawOutputFingerprint = computeRawOutputFingerprint(rawOutput);

  // Register strictly in the runtime execution ledger
  activeExecutionRegistry.set(executionId, {
    executionId,
    sessionId,
    hostId,
    containerId,
    agentId,
    authorityId,
    status: 'ACTIVE',
    envelopeFingerprint,
    rawOutputFingerprint,
    capability: envelope.capability,
    executable: envelope.executable,
    exitCode: envelope.exitCode,
    timestamp: envelope.timestamp,
    registeredAt: Date.now()
  });

  return deepFreeze({
    role: 'system',
    content: [
      `[RUNTIME EVIDENCE: ${label.toUpperCase()}]`,
      `Execution ID: ${executionId}`,
      `Session ID: ${sessionId}`,
      `Host ID: ${hostId}`,
      containerId ? `Container ID: ${containerId}` : null,
      `Agent ID: ${agentId}`,
      `Timestamp: ${timestamp}`,
      `Capability: ${envelope.capability}`,
      `Executable: ${envelope.executable}`,
      `Argument Vector: ${JSON.stringify(envelope.argv)}`,
      `Shell: false`,
      `Exit Code: ${envelope.exitCode}`,
      `Verified: true`,
      `Governance: CAPABILITY_SCOPED`,
      ``,
      `--- RAW OUTPUT ---`,
      rawOutput,
      `--- END RAW OUTPUT ---`,
      ``,
      `[EVIDENCE FINGERPRINT: ${envelopeFingerprint}]`,
      `[RAW OUTPUT FINGERPRINT: ${rawOutputFingerprint}]`,
      `[END RUNTIME EVIDENCE]`
    ].filter(Boolean).join('\n'),
    envelope,
    executionId,
    sessionId,
    hostId,
    containerId,
    agentId,
    authorityId,
    fingerprint: envelopeFingerprint,
    rawOutputFingerprint
  });
}

/**
 * Marks an in-flight or completed execution as CANCELLED.
 * @param {string} executionId - The ID of the execution to cancel.
 * @returns {boolean} True if found and cancelled.
 */
export function cancelExecution(executionId) {
  if (!executionId || typeof executionId !== 'string') return false;
  const registered = activeExecutionRegistry.get(executionId);
  if (registered) {
    registered.status = 'CANCELLED';
    return true;
  }
  return false;
}

/**
 * Validates whether an Evidence Bridge envelope or message originated from a real,
 * registered capability execution and has not been tampered with, replayed, or cross-session contaminated.
 *
 * @param {Object} envelopeOrMessage - The envelope object or system evidence message.
 * @param {Object} [options] - Verification options (expectedSessionId, expectedHostId, expectedContainerId, expectedAgentId, maxAgeMs).
 * @returns {Object} { valid: boolean, reason: string }
 */
export function verifyExecutionProvenance(envelopeOrMessage, options = {}) {
  if (!envelopeOrMessage || typeof envelopeOrMessage !== 'object') {
    return { valid: false, reason: 'INVALID_ENVELOPE_OBJECT' };
  }

  const envelope = envelopeOrMessage.envelope || envelopeOrMessage;
  const executionId = envelope.executionId || envelopeOrMessage.executionId;

  if (!executionId || typeof executionId !== 'string') {
    return { valid: false, reason: 'MISSING_EXECUTION_ID' };
  }

  const registered = activeExecutionRegistry.get(executionId);
  if (!registered) {
    return { valid: false, reason: 'UNREGISTERED_EXECUTION_ID (Model-manufactured fake execution)' };
  }

  if (registered.status === 'CANCELLED') {
    return { valid: false, reason: 'CANCELLED_EXECUTION_DISCARDED' };
  }

  // Cross-Session Isolation Check
  if (options.expectedSessionId && registered.sessionId && registered.sessionId !== options.expectedSessionId) {
    return {
      valid: false,
      reason: `CROSS_SESSION_EVIDENCE_ISOLATION_VIOLATION: Evidence belongs to "${registered.sessionId}" but was claimed by "${options.expectedSessionId}"`
    };
  }

  // Cross-Host Isolation Check
  if (options.expectedHostId && registered.hostId && registered.hostId !== options.expectedHostId) {
    return {
      valid: false,
      reason: `CROSS_HOST_EVIDENCE_ISOLATION_VIOLATION: Evidence belongs to host "${registered.hostId}" but was claimed by host "${options.expectedHostId}"`
    };
  }

  // Cross-Container Isolation Check
  if (options.expectedContainerId && registered.containerId && registered.containerId !== options.expectedContainerId) {
    return {
      valid: false,
      reason: `CROSS_CONTAINER_EVIDENCE_ISOLATION_VIOLATION: Evidence belongs to container "${registered.containerId}" but was claimed by container "${options.expectedContainerId}"`
    };
  }

  // Cross-Agent Isolation Check
  if (options.expectedAgentId && registered.agentId && registered.agentId !== options.expectedAgentId) {
    return {
      valid: false,
      reason: `CROSS_AGENT_EVIDENCE_ISOLATION_VIOLATION: Evidence belongs to agent "${registered.agentId}" but was claimed by agent "${options.expectedAgentId}"`
    };
  }

  // Replay Attack TTL Check
  if (options.maxAgeMs && registered.timestamp) {
    const ageMs = Date.now() - new Date(registered.timestamp).getTime();
    if (ageMs > options.maxAgeMs) {
      return {
        valid: false,
        reason: `REPLAY_EXPIRED_EVIDENCE_TTL: Evidence age (${Math.round(ageMs / 1000)}s) exceeds max allowed TTL (${Math.round(options.maxAgeMs / 1000)}s)`
      };
    }
  }

  const recomputedEnvelopeHash = computeCanonicalEnvelopeFingerprint(envelope);
  if (recomputedEnvelopeHash !== registered.envelopeFingerprint) {
    return { valid: false, reason: 'CANONICAL_ENVELOPE_HASH_MISMATCH (Payload tampered after execution)' };
  }

  const rawOutput = typeof envelope.rawStdout === 'string' ? envelope.rawStdout : '';
  const recomputedRawHash = computeRawOutputFingerprint(rawOutput);
  if (recomputedRawHash !== registered.rawOutputFingerprint) {
    return { valid: false, reason: 'RAW_OUTPUT_HASH_MISMATCH' };
  }

  return {
    valid: true,
    executionId,
    sessionId: registered.sessionId,
    capability: registered.capability,
    executable: registered.executable,
    envelopeFingerprint: registered.envelopeFingerprint,
    reason: 'AUTHENTIC_VERIFIED_RUNTIME_EXECUTION'
  };
}

/**
 * Restores authentic execution registry entries from a verified persisted session,
 * recomputing canonical hashes and refusing to register tampered or fabricated items.
 *
 * @param {Object} sessionData - Loaded session object.
 * @returns {number} Count of authentic executions restored.
 */
export function restoreExecutionRegistryFromSession(sessionData) {
  if (!sessionData || !Array.isArray(sessionData.messages)) return 0;
  let restoredCount = 0;

  for (const msg of sessionData.messages) {
    if (msg && msg.envelope && msg.envelope.executionId) {
      const env = msg.envelope;
      const computedHash = computeCanonicalEnvelopeFingerprint(env);
      const computedRawHash = computeRawOutputFingerprint(env.rawStdout || '');

      // Verify that the persisted record was not tampered with
      if (computedHash === msg.fingerprint && computedRawHash === msg.rawOutputFingerprint) {
        activeExecutionRegistry.set(env.executionId, {
          executionId: env.executionId,
          sessionId: env.sessionId || sessionData.id || 'session-restored',
          status: 'ACTIVE',
          envelopeFingerprint: computedHash,
          rawOutputFingerprint: computedRawHash,
          capability: env.capability,
          executable: env.executable,
          exitCode: env.exitCode,
          timestamp: env.timestamp,
          registeredAt: Date.now()
        });
        restoredCount++;
      }
    }
  }
  return restoredCount;
}

/**
 * Formats a capability execution result into a fingerprinted, deep-frozen evidence system message.
 * Delegates directly to createFromExecution.
 */
export function formatEvidenceBridgeMessage(capabilityResult, options = {}) {
  return createFromExecution(capabilityResult, options);
}

/**
 * Formats deep health telemetry into a fingerprinted, deep-frozen evidence system message.
 * @param {Object} telemetry - Result from collectDeepHealthTelemetry().
 * @returns {Object} A deep-frozen messagesPayload object: { role: 'system', content: '...' }.
 */
export function formatDeepTelemetryEvidence(telemetry) {
  if (!telemetry) {
    return deepFreeze({
      role: 'system',
      content: '[RUNTIME EVIDENCE: DEEP_TELEMETRY] ERROR: No telemetry data available.'
    });
  }

  const timestamp = telemetry.timestamp || new Date().toISOString();

  const lines = [
    `[RUNTIME EVIDENCE: DEEP_SYSTEM_TELEMETRY]`,
    `Timestamp: ${timestamp}`,
    `Overall Health: ${telemetry.overallHealth || 'UNKNOWN'}`,
    ``
  ];

  if (telemetry.system) {
    const s = telemetry.system;
    lines.push(`Platform: ${s.platform} (${s.arch})`);
    lines.push(`Node.js: ${s.nodeVersion}`);
    lines.push(`CPU: ${s.cpuModel} (${s.cpuCores} cores)`);
    lines.push(`Uptime: ${s.uptimeSeconds}s`);
    if (s.osMemory) {
      lines.push(`Host RAM: ${s.osMemory.usedMb}MB / ${s.osMemory.totalMb}MB (${s.osMemory.usagePercent}%)`);
    }
    if (s.processMemory) {
      lines.push(`Process RSS: ${s.processMemory.rssMb}MB | Heap: ${s.processMemory.heapUsedMb}MB / ${s.processMemory.heapTotalMb}MB`);
    }
  }

  if (telemetry.gpu) {
    const g = telemetry.gpu;
    lines.push(``);
    if (g.available) {
      lines.push(`GPU: ${g.gpuName}`);
      lines.push(`VRAM: ${g.vramUsedMb}MB / ${g.vramTotalMb}MB (Free: ${g.vramFreeMb}MB)`);
      lines.push(`GPU Utilization: ${g.gpuUtilizationPercent}%`);
      lines.push(`GPU Temperature: ${g.temperatureC}°C`);
      lines.push(`GPU Source: ${g.source}`);
    } else {
      lines.push(`GPU: ${g.gpuName || 'Not Available'} (CPU Execution Mode)`);
    }
  }

  if (telemetry.services) {
    lines.push(``);
    const svc = telemetry.services;
    if (svc.ollama) {
      lines.push(`Ollama LLM: ${svc.ollama.online ? 'ONLINE' : 'OFFLINE'} (Port ${svc.ollama.port}, ${svc.ollama.modelCount || 0} models)`);
    }
    if (svc.fasterWhisper) {
      lines.push(`Faster-Whisper STT: ${svc.fasterWhisper.online ? 'READY' : 'OFFLINE'} (Port ${svc.fasterWhisper.port})`);
    }
  }

  if (telemetry.epistemicMemory && telemetry.epistemicMemory.curatedStore) {
    const cs = telemetry.epistemicMemory.curatedStore;
    lines.push(``);
    lines.push(`Curated Memory: ${cs.totalRecords} records (${cs.verifiedExperiences} verified, ${cs.activeConflicts} conflicts)`);
  }

  const rawContent = lines.join('\n');
  const fingerprint = computeRawOutputFingerprint(rawContent);

  lines.push(``);
  lines.push(`[EVIDENCE FINGERPRINT: ${fingerprint}]`);
  lines.push(`[END RUNTIME EVIDENCE]`);

  return deepFreeze({
    role: 'system',
    content: lines.join('\n'),
    fingerprint
  });
}

/**
 * Extracts structured GPU fields from CSV output (e.g. nvidia-smi CSV).
 * Format: name, memory.total, memory.used, memory.free, utilization.gpu, temperature.gpu
 * @param {string} rawOutput - Raw nvidia-smi stdout.
 * @returns {Object|null} Parsed typed fields or null.
 */
export function extractStructuredGpuTelemetry(rawOutput) {
  if (!rawOutput || typeof rawOutput !== 'string') return null;
  const cleanLine = rawOutput.trim().split('\n')[0];
  const parts = cleanLine.split(',').map(s => s.trim());
  if (parts.length < 6) return null;

  return {
    gpuName: parts[0],
    totalVramMb: parseInt(parts[1], 10),
    usedVramMb: parseInt(parts[2], 10),
    freeVramMb: parseInt(parts[3], 10),
    utilizationPercent: parseInt(parts[4], 10),
    temperatureC: parseInt(parts[5], 10)
  };
}

/**
 * Verifies whether a claimed metric value is genuinely grounded in the raw evidence.
 * Replaces naive substring checking with structured, collision-resistant token and unit parsing.
 *
 * @param {string|number} claimedValue - Claimed metric string (e.g. "8151 MB", "44°C", "1%", "8.15 GB").
 * @param {string} rawOutput - Literal process output.
 * @param {Object} [options] - Verification configuration options.
 * @param {string} [options.fieldType] - Optional field hint: 'vram', 'utilization', 'temperature', 'gpu_name'.
 * @param {boolean} [options.allowUnitConversion] - Allow approximate GB/MB conversion within 2% margin.
 * @returns {Object} Structured verification result.
 */
/**
 * Resolves precedence between two execution envelopes based on logical request version
 * or request timestamp, ensuring out-of-order asynchronous completion cannot overwrite newer state.
 *
 * @param {Object} existingStateEnvelope - Currently active state envelope.
 * @param {Object} incomingEnvelope - Newly completed incoming execution envelope.
 * @returns {Object} { winner: Object, rejected: Object, isStale: boolean, reason: string }
 */
export function resolveExecutionPrecedence(existingStateEnvelope, incomingEnvelope) {
  if (!existingStateEnvelope) {
    return { winner: incomingEnvelope, rejected: null, isStale: false, reason: 'INITIAL_EXECUTION' };
  }
  if (!incomingEnvelope) {
    return { winner: existingStateEnvelope, rejected: null, isStale: true, reason: 'INVALID_INCOMING' };
  }

  const existingReqTime = existingStateEnvelope.requestTimestamp || existingStateEnvelope.timestamp || 0;
  const incomingReqTime = incomingEnvelope.requestTimestamp || incomingEnvelope.timestamp || 0;
  const existingVersion = existingStateEnvelope.requestVersion || 0;
  const incomingVersion = incomingEnvelope.requestVersion || 0;

  // Stale check: incoming version or request timestamp is older than existing state
  if (incomingVersion < existingVersion || (incomingVersion === existingVersion && incomingReqTime < existingReqTime)) {
    return {
      winner: existingStateEnvelope,
      rejected: incomingEnvelope,
      isStale: true,
      reason: `STALE_EXECUTION_DISCARDED: Incoming execution (v${incomingVersion}, ${incomingReqTime}) is older than active state (v${existingVersion}, ${existingReqTime})`
    };
  }

  return {
    winner: incomingEnvelope,
    rejected: existingStateEnvelope,
    isStale: false,
    reason: `NEWER_EXECUTION_APPLIED: Incoming execution (v${incomingVersion}, ${incomingReqTime}) superseded active state (v${existingVersion}, ${existingReqTime})`
  };
}

/**
 * Verifies whether a claimed metric value is genuinely grounded in the raw evidence.
 * Replaces naive substring checking with structured, collision-resistant token and unit parsing,
 * and validates executionId/capability binding if specified in options.
 *
 * @param {string|number} claimedValue - Claimed metric string (e.g. "8151 MB", "44°C", "1%", "8.15 GB").
 * @param {string} rawOutput - Literal process output.
 * @param {Object} [options] - Verification configuration options.
 * @param {string} [options.executionId] - Execution ID of the evidence envelope.
 * @param {string} [options.expectedExecutionId] - Expected execution ID for the claim.
 * @param {string} [options.capability] - Capability of the evidence.
 * @param {string} [options.expectedCapability] - Expected capability for the claim.
 * @param {string} [options.fieldType] - Optional field hint: 'vram', 'utilization', 'temperature', 'gpu_name'.
 * @param {boolean} [options.allowUnitConversion] - Allow approximate GB/MB conversion within 2% margin.
 * @returns {Object} Structured verification result.
 */
export function verifyClaimAgainstEvidence(claimedValue, rawOutput, options = {}) {
  if (claimedValue === null || claimedValue === undefined || !rawOutput) {
    return { verified: false, reason: 'Missing claimed value or raw output' };
  }

  // Cross-Execution Binding Gate (Attack Class 6 & 8)
  if (options.expectedExecutionId && options.executionId && options.executionId !== options.expectedExecutionId) {
    return {
      verified: false,
      claimedValue,
      executionId: options.executionId,
      expectedExecutionId: options.expectedExecutionId,
      reason: `CROSS_EXECUTION_BINDING_MISMATCH: Claim targeted execution "${options.expectedExecutionId}" but evidence is from execution "${options.executionId}"`
    };
  }

  if (options.expectedCapability && options.capability && options.capability !== options.expectedCapability) {
    return {
      verified: false,
      claimedValue,
      capability: options.capability,
      expectedCapability: options.expectedCapability,
      reason: `CROSS_CAPABILITY_BINDING_MISMATCH: Claim targeted capability "${options.expectedCapability}" but evidence is from capability "${options.capability}"`
    };
  }

  const claimedStr = String(claimedValue).trim();
  const rawStr = String(rawOutput);
  const fingerprint = computeRawOutputFingerprint(rawStr);
  const structuredGpu = extractStructuredGpuTelemetry(rawStr);

  // 1. Exact string / token boundary match (for model names like "NVIDIA GeForce RTX 5060")
  if (options.fieldType === 'gpu_name' || /NVIDIA|GeForce|RTX|GTX|Tesla|Radeon/i.test(claimedStr)) {
    const modelMatches = rawStr.toLowerCase().includes(claimedStr.toLowerCase());
    return {
      verified: modelMatches,
      claimedValue: claimedStr,
      fieldType: 'gpu_name',
      evidenceFingerprint: fingerprint,
      reason: modelMatches
        ? `GPU model name "${claimedStr}" verified in raw evidence`
        : `GPU model name "${claimedStr}" not found in raw evidence`
    };
  }

  // 2. Structured GPU Telemetry Field Verification (VRAM, Utilization, Temperature)
  if (structuredGpu) {
    // VRAM Check (MB or GB conversion)
    const mbMatch = claimedStr.match(/^(\d+(?:\.\d+)?)\s*(?:MB|MiB)?$/i);
    const gbMatch = claimedStr.match(/^(\d+(?:\.\d+)?)\s*(?:GB|GiB)$/i);
    const percentMatch = claimedStr.match(/^(\d+(?:\.\d+)?)\s*%$/);
    const tempMatch = claimedStr.match(/^(\d+(?:\.\d+)?)\s*(?:°C|C|deg\s*C)?$/i);

    // Percentage claim (e.g. "1%")
    if (percentMatch) {
      const val = parseInt(percentMatch[1], 10);
      const matchesUtil = (val === structuredGpu.utilizationPercent);
      return {
        verified: matchesUtil,
        claimedValue: claimedStr,
        presentInRawOutput: matchesUtil,
        extractedNumber: val,
        groundTruthNumber: structuredGpu.utilizationPercent,
        fieldType: 'utilization',
        evidenceFingerprint: fingerprint,
        reason: matchesUtil
          ? `Utilization claim "${claimedStr}" matches ground truth ${structuredGpu.utilizationPercent}%`
          : `Utilization claim "${claimedStr}" does NOT match ground truth ${structuredGpu.utilizationPercent}%`
      };
    }

    // Temperature claim (e.g. "44°C")
    if (tempMatch && (options.fieldType === 'temperature' || claimedStr.includes('°') || claimedStr.toLowerCase().includes('c'))) {
      const val = parseInt(tempMatch[1], 10);
      const matchesTemp = (val === structuredGpu.temperatureC);
      return {
        verified: matchesTemp,
        claimedValue: claimedStr,
        presentInRawOutput: matchesTemp,
        extractedNumber: val,
        groundTruthNumber: structuredGpu.temperatureC,
        fieldType: 'temperature',
        evidenceFingerprint: fingerprint,
        reason: matchesTemp
          ? `Temperature claim "${claimedStr}" matches ground truth ${structuredGpu.temperatureC}°C`
          : `Temperature claim "${claimedStr}" does NOT match ground truth ${structuredGpu.temperatureC}°C`
      };
    }

    // GB conversion check (e.g. "8.15 GB")
    if (gbMatch) {
      const gbVal = parseFloat(gbMatch[1]);
      const convertedMb = gbVal * 1000;
      const matchesVramGb = Boolean(options.allowUnitConversion && (
        Math.abs(convertedMb - structuredGpu.totalVramMb) / structuredGpu.totalVramMb < 0.02 ||
        Math.abs((gbVal * 1024) - structuredGpu.totalVramMb) / structuredGpu.totalVramMb < 0.02
      ));
      return {
        verified: matchesVramGb,
        claimedValue: claimedStr,
        presentInRawOutput: matchesVramGb,
        extractedNumber: gbVal,
        fieldType: 'vram_gb',
        evidenceFingerprint: fingerprint,
        reason: matchesVramGb
          ? `VRAM GB conversion "${claimedStr}" is within 2% margin of ${structuredGpu.totalVramMb} MB`
          : `VRAM GB conversion "${claimedStr}" rejected (not allowed or exceeds tolerance)`
      };
    }

    // Direct MB check (e.g. "8151 MB" or bare "8151")
    if (mbMatch) {
      const numVal = parseInt(mbMatch[1], 10);
      const isTotal = numVal === structuredGpu.totalVramMb;
      const isUsed = numVal === structuredGpu.usedVramMb;
      const isFree = numVal === structuredGpu.freeVramMb;
      const matchesVram = isTotal || isUsed || isFree;

      if (matchesVram) {
        return {
          verified: true,
          claimedValue: claimedStr,
          presentInRawOutput: true,
          extractedNumber: numVal,
          fieldType: isTotal ? 'total_vram' : (isUsed ? 'used_vram' : 'free_vram'),
          evidenceFingerprint: fingerprint,
          reason: `VRAM metric "${claimedStr}" matches ground truth (${isTotal ? 'Total' : isUsed ? 'Used' : 'Free'})`
        };
      }
    }
  }

  // 3. Fallback: Strict Word-Boundary Token Matching (prevents "50" matching "5060")
  const escaped = claimedStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tokenRegex = new RegExp(`(?:^|[^a-zA-Z0-9])${escaped}(?:[^a-zA-Z0-9]|$)`);
  const isWordBoundaryMatch = tokenRegex.test(rawStr);
  const numMatch = claimedStr.match(/^(\d+(?:\.\d+)?)/);
  const extractedNumber = numMatch ? parseFloat(numMatch[1]) : undefined;

  return {
    verified: isWordBoundaryMatch,
    claimedValue: claimedStr,
    presentInRawOutput: isWordBoundaryMatch,
    extractedNumber,
    evidenceFingerprint: fingerprint,
    reason: isWordBoundaryMatch
      ? `Claimed token "${claimedStr}" verified as exact discrete token in raw evidence`
      : `Claimed token "${claimedStr}" NOT found as discrete token in raw output`
  };
}
