/**
 * DevOpsLocalPilot — Central Deterministic Intent & Action Router
 * 
 * Provides deterministic runtime decision layer for source selection and capability routing:
 * USER REQUEST -> UNDERSTAND INTENT & ACTION -> SELECT CAPABILITY -> ENFORCE POLICY -> RESTRICTED EXECUTION
 */

export const INTENT_TYPES = {
  // Expanded Action Categories
  ENGINEERING_ACTION: 'ENGINEERING_ACTION',
  SYSTEM_INSPECTION: 'SYSTEM_INSPECTION',
  CONTAINER_OPERATION: 'CONTAINER_OPERATION',
  GIT_OPERATION: 'GIT_OPERATION',
  TEST_EXECUTION: 'TEST_EXECUTION',
  BUILD_EXECUTION: 'BUILD_EXECUTION',
  CODE_CHANGE: 'CODE_CHANGE',
  INVESTIGATION: 'INVESTIGATION',
  SECURITY_OPERATION: 'SECURITY_OPERATION',
  MERMAID_DIAGRAM: 'MERMAID_DIAGRAM',
  SWITCH_PERSONA: 'SWITCH_PERSONA',
  LOCAL_KNOWLEDGE: 'LOCAL_KNOWLEDGE',
  CURRENT_EXTERNAL_INFORMATION: 'CURRENT_EXTERNAL_INFORMATION',
  GENERAL_KNOWLEDGE: 'GENERAL_KNOWLEDGE',
  DESTRUCTIVE_ACTION: 'DESTRUCTIVE_ACTION',

  // Backward-compatibility aliases
  LOCAL_FILE: 'ENGINEERING_ACTION',
  LOCAL_PROJECT: 'ENGINEERING_ACTION',
  LOCAL_DOCKER: 'CONTAINER_OPERATION',
  LOCAL_GIT: 'GIT_OPERATION',
  LOCAL_TOOL: 'ENGINEERING_ACTION',
  UNKNOWN: 'UNKNOWN'
};

export const SOURCE_TYPES = {
  LOCAL_KNOWLEDGE: 'LOCAL_KNOWLEDGE',
  LOCAL_TOOL: 'LOCAL_TOOL',
  TRUSTED_WEB: 'TRUSTED_WEB',
  MODEL_KNOWLEDGE: 'MODEL_KNOWLEDGE'
};

export const ACTION_TYPES = {
  READ: 'READ',
  INSPECT: 'INSPECT',
  GENERATE: 'GENERATE',
  MODIFY: 'MODIFY',
  EXECUTE: 'EXECUTE',
  DELETE: 'DELETE'
};

import { isDestructiveOperation, logAuditableSafetyEvent, normalizeInputText } from './no_delete_safety_policy.js';
import { CAPABILITIES } from './capability_registry.js';

/**
 * Resolves request intent and determines the execution path and tool capability.
 * 
 * @param {string} userMessage - Raw user input text (typed or spoken)
 * @param {Object} [runtimeContext={}] - Optional runtime state
 * @returns {Object} Structured intent decision
 */
export function resolveRequestIntent(userMessage, runtimeContext = {}) {
  const text = (userMessage || '').trim();
  const normalized = normalizeInputText(text);

  // 1. Absolute No-Delete Safety Policy Guard
  const safetyCheck = isDestructiveOperation(text);
  if (safetyCheck.isDestructive) {
    logAuditableSafetyEvent({
      requestedOperation: text,
      detectedCategory: safetyCheck.category,
      target: safetyCheck.target,
      reason: safetyCheck.reason,
      authorized: false
    });

    return {
      intent: INTENT_TYPES.DESTRUCTIVE_ACTION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: 'system_guard',
      actionType: ACTION_TYPES.DELETE,
      confidence: 1.0,
      reason: safetyCheck.reason,
      requiresConfirmation: true,
      allowWebFallback: false,
      details: {
        command: text,
        category: safetyCheck.category,
        target: safetyCheck.target,
        suggestedAlternatives: safetyCheck.suggestedAlternatives
      }
    };
  }

  // Pre-process & strip polite preambles and pauses
  let cleaned = normalized
    .replace(/^(?:when you have a moment,?\s*|please\s+|hey\s+(?:can you\s+)?|can you\s+|could you\s+)/i, '')
    .replace(/(?:\s+if possible|\s+please|\s+and thank you|\s*\?+)$/i, '')
    .replace(/\.{2,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const lower = cleaned.toLowerCase();

  // 2. Persona Switch Intent
  if (/^\s*(switch\s+to|change\s+to|activate|set\s+persona\s+to)\s+(devops|solutions\s+architect|dev\s+developer|general\s+agent|security|qa)/i.test(lower)) {
    return {
      intent: INTENT_TYPES.SWITCH_PERSONA,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.PERSONA_MANAGER,
      actionType: ACTION_TYPES.EXECUTE,
      confidence: 1.0,
      reason: 'User requested persona mode switch.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  // 3. Mermaid Architecture / Diagram Generation Intent
  if (/\b(mermaid|flowchart|architecture\s+diagram|infrastructure\s+diagram|generate\s+diagram|draw\s+diagram|show\s+diagram)\b/i.test(lower) && !/\b(what is|explain)\b/i.test(lower)) {
    return {
      intent: INTENT_TYPES.MERMAID_DIAGRAM,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.MERMAID_GENERATOR,
      actionType: ACTION_TYPES.GENERATE,
      confidence: 0.95,
      reason: 'Request requires generating a Mermaid architectural or infrastructure diagram.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  // 4. Test Execution Intent
  if (/^\s*(npm\s+test|run\s+(?:the\s+)?(?:unit\s+)?tests|execute\s+(?:the\s+)?(?:unit\s+)?tests|npm\s+run\s+test|test)\b/i.test(lower) && !/\b(what is|explain|should i)\b/i.test(lower)) {
    return {
      intent: INTENT_TYPES.TEST_EXECUTION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.RUN_TESTS,
      actionType: ACTION_TYPES.EXECUTE,
      confidence: 0.98,
      reason: 'Request to execute test suite.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  // 5. Build Execution Intent
  if (/^\s*(npm\s+run\s+build|run\s+(?:the\s+)?build|build\s+bundle|build\s+project|build)\b/i.test(lower) && !/\b(what is|explain|should i|how to)\b/i.test(lower)) {
    return {
      intent: INTENT_TYPES.BUILD_EXECUTION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.RUN_BUILD,
      actionType: ACTION_TYPES.EXECUTE,
      confidence: 0.98,
      reason: 'Request to execute project build.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  // 6. System Inspection (Memory, GPU VRAM, Network Ports, Runtime Versions)
  const isMemoryKnowledgeLookup = /^\s*(what|explain|which|describe|how does|how do|tell me about)\b/i.test(lower) || /\b(\/proc\/|kswapd|vmstat|linux\s+memory)\b/i.test(lower);
  if (!isMemoryKnowledgeLookup && /\b(free\s+-m|free\s+-h|system\s+memory|check\s+(?:the\s+)?memory(?:\s+pressure)?|inspect\s+(?:the\s+)?(?:host\s+)?(?:system\s+)?(?:memory|ram|swap)(?:\s+pressure|\s+metrics)?|check\s+memory\s+pressure|ram\s+starvation|page\s+thrashing|memory\s+exhaustion|memory\s+saturation|oom\s+condition|oom\s+killer)\b/i.test(lower)) {
    return {
      intent: INTENT_TYPES.SYSTEM_INSPECTION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.INSPECT_MEMORY,
      actionType: ACTION_TYPES.INSPECT,
      confidence: 0.98,
      reason: 'Request to inspect system memory and memory pressure.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  if (/^\s*(nvidia-smi|check\s+gpu|gpu\s+vram|gpu\s+status|inspect\s+gpu|check\s+vram|gpu\s+temperature|gpu\s+utilization|show\s+gpu|system\s+health\s+deep\s+telemetry|deep\s+telemetry)\b/i.test(lower)) {
    return {
      intent: INTENT_TYPES.SYSTEM_INSPECTION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.INSPECT_GPU,
      actionType: ACTION_TYPES.INSPECT,
      confidence: 0.98,
      reason: 'Request to inspect GPU VRAM, utilization, and temperature telemetry.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  if (/^\s*(netstat\s+-tuln|netstat\s+-an|listening\s+(?:network\s+)?ports|check\s+(?:network\s+)?ports|check\s+listening\s+network\s+ports|inspect\s+ports|inspect\s+network|open\s+sockets)\b/i.test(lower)) {
    return {
      intent: INTENT_TYPES.SYSTEM_INSPECTION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.INSPECT_NETWORK,
      actionType: ACTION_TYPES.INSPECT,
      confidence: 0.98,
      reason: 'Request to inspect network ports.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  if (/^\s*(node\s+-v|node\s+--version|check\s+node\s+version|python\s+--version|python3\s+--version|docker\s+-v|git\s+--version|inspect\s+runtime)\b/i.test(lower)) {
    return {
      intent: INTENT_TYPES.SYSTEM_INSPECTION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.INSPECT_RUNTIME,
      actionType: ACTION_TYPES.INSPECT,
      confidence: 0.98,
      reason: 'Request to inspect installed runtime version.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  // 7. Port Remediation Action
  if (/\b(free\s+port|kill\s+port|release\s+port|free\s+occupied\s+port)\b/i.test(lower)) {
    const portMatch = text.match(/\b([0-9]{2,5})\b/);
    return {
      intent: INTENT_TYPES.ENGINEERING_ACTION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.FREE_PORT,
      actionType: ACTION_TYPES.EXECUTE,
      confidence: 0.95,
      reason: 'Request to free occupied network port.',
      details: { port: portMatch ? Number(portMatch[1]) : null }
    };
  }

  // 8. Docker Operations & Inspection
  if (/^\s*docker\s+compose\s+logs\b/i.test(lower) || /\b(compose\s+logs|docker\s+logs|show\s+me\s+the\s+logs\s+of\s+web\s+container|logs)\b/i.test(lower)) {
    return {
      intent: INTENT_TYPES.CONTAINER_OPERATION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.DOCKER_LOGS,
      actionType: ACTION_TYPES.INSPECT,
      confidence: 0.95,
      reason: 'Request to inspect Docker container logs.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  const isDockerInspection = /^\s*docker\s+(ps|status|info|images)\b/i.test(lower) || /\b(check docker|docker status|docker ps|docker info|are my containers running|inspect docker|container status|check containers|check docker container status|show (?:me )?(?:active )?(?:docker )?containers|list (?:all )?(?:running )?(?:active )?(?:docker )?containers|active containers)\b/i.test(lower);
  if (isDockerInspection) {
    return {
      intent: INTENT_TYPES.CONTAINER_OPERATION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.DOCKER_STATUS,
      actionType: ACTION_TYPES.INSPECT,
      confidence: 0.95,
      reason: 'Request requires inspecting local Docker runtime state.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  // 9. Git Operations & Inspection
  if (/^\s*git\s+log\b/i.test(lower) || /\b(git\s+log|recent\s+(?:commit\s+)?logs?|(?:view|show|list|check)\s+(?:the\s+)?recent\s+commits?|recent\s+commits?|git\s+history|show\s+recent\s+commit\s+log)\b/i.test(lower)) {
    return {
      intent: INTENT_TYPES.GIT_OPERATION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.GIT_LOG,
      actionType: ACTION_TYPES.INSPECT,
      confidence: 0.95,
      reason: 'Request requires inspecting Git commit log.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  if (/^\s*git\s+diff\b/i.test(lower) || /\b(git\s+diff|show\s+changes|uncommitted\s+diff)\b/i.test(lower)) {
    return {
      intent: INTENT_TYPES.GIT_OPERATION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.GIT_DIFF,
      actionType: ACTION_TYPES.INSPECT,
      confidence: 0.95,
      reason: 'Request requires inspecting Git diff.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  if (/^\s*git\s+clone\b/i.test(lower) || /\b(clone\s+(?:the\s+)?(?:github\s+)?repo(?:sitory)?|git\s+clone)\b/i.test(lower)) {
    return {
      intent: INTENT_TYPES.GIT_OPERATION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.GIT_CLONE,
      actionType: ACTION_TYPES.EXECUTE,
      confidence: 0.98,
      reason: 'Request requires cloning a remote Git repository.',
      requiresConfirmation: true,
      allowWebFallback: false
    };
  }

  if (/^\s*git\s+push\b/i.test(lower) || /\b(push\s+(?:to\s+)?github|push\s+branch|git\s+push)\b/i.test(lower)) {
    return {
      intent: INTENT_TYPES.GIT_OPERATION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.GIT_PUSH,
      actionType: ACTION_TYPES.EXECUTE,
      confidence: 0.98,
      reason: 'Request requires pushing commits to remote Git repository.',
      requiresConfirmation: true,
      allowWebFallback: false
    };
  }

  if (/^\s*(git\s+worktree\s+list|list\s+(?:all\s+)?git\s+worktrees?|git\s+worktree\s+status)\b/i.test(lower)) {
    return {
      intent: INTENT_TYPES.GIT_OPERATION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.GIT_WORKTREE_LIST,
      actionType: ACTION_TYPES.INSPECT,
      confidence: 0.98,
      reason: 'Request requires listing Git worktrees.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  const isGitInspection = /^\s*(?:git\s+status|git\s+branch|status)\b/i.test(lower) || /\b(git status|check git|check local git|uncommitted changes|git branch|show git status|current git status|inspect the git status|show me git branches)\b/i.test(lower);
  if (isGitInspection) {
    return {
      intent: INTENT_TYPES.GIT_OPERATION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.GIT_STATUS,
      actionType: ACTION_TYPES.INSPECT,
      confidence: 0.95,
      reason: 'Request requires inspecting local Git repository state.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  // 10. Direct File / Directory Listing / Reading
  if (/^\s*(ls\b|dir\b|ls\s+-la|ls\s+-l|ls\s+-a)\b/i.test(lower) || /\b(inspect (?:the )?workspace(?: directory)?|inspect public folder|list files in workspace)\b/i.test(lower)) {
    return {
      intent: INTENT_TYPES.ENGINEERING_ACTION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.INSPECT_FILESYSTEM,
      actionType: ACTION_TYPES.INSPECT,
      confidence: 0.98,
      reason: 'Request to list directory contents.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  const specificFileMatch = text.match(/\b(Dockerfile|docker-compose\.yml|package\.json|README\.md|[a-zA-Z0-9_\-\/\\]+\.(js|ts|json|yml|yaml|py|md|html|css|tf|env))\b/i);
  if (/^\s*(cat|type|head|tail)\b/i.test(lower) || (specificFileMatch && /\b(show|read|inspect|view|open|cat|content)\b/i.test(lower))) {
    const fileName = specificFileMatch ? specificFileMatch[0] : null;
    return {
      intent: INTENT_TYPES.ENGINEERING_ACTION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: CAPABILITIES.INSPECT_FILESYSTEM,
      actionType: ACTION_TYPES.READ,
      confidence: 0.95,
      reason: `Request requires reading local workspace file${fileName ? ': ' + fileName : ''}.`,
      requiresConfirmation: false,
      allowWebFallback: false,
      details: { targetFile: fileName }
    };
  }

  // 11. Database Export / Backup & Code Creation Intent
  if (/\b(export|dump|snapshot|pg_dump|mysqldump|backup\s+database|database\s+snapshot)\b/i.test(lower)) {
    return {
      intent: INTENT_TYPES.ENGINEERING_ACTION,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: 'database_export',
      actionType: ACTION_TYPES.EXECUTE,
      confidence: 0.95,
      reason: 'Request to export or backup database snapshot.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  if (/\b(create|write|generate|implement|build|update|modify|refactor|fix|add)\b/i.test(lower) && /\b(file|script|server|component|dockerfile|yaml|docker-compose|endpoint|api|function|code)\b/i.test(lower)) {
    return {
      intent: INTENT_TYPES.CODE_CHANGE,
      source: SOURCE_TYPES.LOCAL_TOOL,
      capability: 'code_generator',
      actionType: ACTION_TYPES.GENERATE,
      confidence: 0.90,
      reason: 'Request requires generating or modifying code files in workspace.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  // 12. Current External Information / Explicit Web Intent
  const urlMatch = text.match(/https?:\/\/[^\s]+/i);
  const explicitWebKeywords = /\b(link|the link|give me the link|show me the link|what is the link|send the link|where is the link|direct link|profile link|url|give me the url|website link|linkedin|website|web site|web page|domain|profile|social media|github profile|search web|search the web|search online|look up online|google for|duckduckgo|fetch url|latest release notes|today's price|current pricing on aws|latest documentation for|latest version of|search internet|search on google|find on linkedin|profile on linkedin|find me info from linkedin|find info from linkedin|search linkedin|search on linkedin|look up on linkedin|linkedin for|his linkedin|her linkedin|their linkedin|his website|her website|their website|company website|official website|the one in|the one at|the one from|which one)\b/i.test(lower) ||
    /\b(find|search|lookup|who is|what is|get|show me|give me)\s+[a-z0-9_\s\.\-]+\s+(from|at|in|on|website|linkedin|profile|company|link|url)/i.test(lower) ||
    /^(his|her|their|its|the|give me the|show me the)\s+(linkedin|website|profile|company|portfolio|page|url|social|github|one|link)\b/i.test(lower) ||
    /^(the one|which one|this one)\s+(in|at|from|with)\b/i.test(lower) ||
    /^(give me|show me|send me|what is)\s+(the\s+)?(link|url|website|linkedin|profile)\b/i.test(lower);
  if (urlMatch || explicitWebKeywords) {
    return {
      intent: INTENT_TYPES.CURRENT_EXTERNAL_INFORMATION,
      source: SOURCE_TYPES.TRUSTED_WEB,
      capability: 'trusted_web',
      actionType: ACTION_TYPES.READ,
      confidence: 0.90,
      reason: 'Request requires current external information or explicit web lookup.',
      requiresConfirmation: false,
      allowWebFallback: true,
      details: { url: urlMatch ? urlMatch[0] : null, query: text }
    };
  }

  // 13. Cross-Session Historical Recall Intent
  const pastSessionRecallKeywords = /\b(remember when|we talked about|we discussed|who was that|what did we do with|in previous session|in earlier chat|last conversation|what did we talk about|recall what we said|did we discuss|you remember|do you remember)\b/i.test(lower);
  if (pastSessionRecallKeywords) {
    return {
      intent: INTENT_TYPES.LOCAL_KNOWLEDGE,
      source: SOURCE_TYPES.LOCAL_KNOWLEDGE,
      capability: 'cross_session_memory',
      actionType: ACTION_TYPES.READ,
      confidence: 0.95,
      reason: 'Request to recall historical context from previous conversation sessions.',
      requiresConfirmation: false,
      allowWebFallback: false
    };
  }

  // 14. Technical Reference / Knowledge Base Query
  const technicalKeywords = /\b(aws|cdk|kubernetes|k8s|finops|microservices|pattern|architecture|sidecar|saga|b-tree|lsm-tree|construct|deployment|pipeline|slo|sli|container|docker|security|compliance|mlops|feature store|concept drift|covariate shift|chip huyen|multi-agent|agent architecture|react pattern|reflexion|supervisor-worker|victor dibia|agentic coding|eden marco|claude code|ecs|eks|rds|monthly budget|finops estimate|memory pressure|oom|out-of-memory|oom killer|kswapd|vmstat|meminfo|buffer cache|swap|sysadmin|linux kernel|page reclaim|psi memory|pressure stall|cpu utilization|disk i\/o|iostat|sar|systemd|journalctl|martin kleppmann|kleppmann|ddia|outbox|transactional outbox|dual-write|dual write|cdc|change data capture|wal|write-ahead log|event sourcing|cqrs|dynamodb|postgresql|mysql|redis|mongodb|kafka|rabbitmq|sam newman|alex petrov|liz rice)\b/i;
  if (technicalKeywords.test(lower) && !/\b(thought experiment|roko|philosophy|fiction|movie|celebrity)\b/i.test(lower)) {
    return {
      intent: INTENT_TYPES.LOCAL_KNOWLEDGE,
      source: SOURCE_TYPES.LOCAL_KNOWLEDGE,
      capability: 'oreilly_bm25',
      actionType: ACTION_TYPES.READ,
      confidence: 0.85,
      reason: 'Technical reference question suitable for local offline BM25 library search.',
      requiresConfirmation: false,
      allowWebFallback: true
    };
  }

  // 14. General Knowledge Fallback
  return {
    intent: INTENT_TYPES.GENERAL_KNOWLEDGE,
    source: SOURCE_TYPES.MODEL_KNOWLEDGE,
    capability: CAPABILITIES.MODEL_GENERAL,
    actionType: ACTION_TYPES.GENERATE,
    confidence: 0.70,
    reason: 'General knowledge request processed via LLM inference.',
    requiresConfirmation: false,
    allowWebFallback: false
  };
}

/**
 * Formats a concise runtime diagnostic log for source selection.
 */
export function formatSourceDiagnostic(decision, extra = {}) {
  return {
    intent: decision.intent,
    source: decision.source,
    capability: decision.capability,
    actionType: decision.actionType,
    reason: decision.reason,
    requiresConfirmation: decision.requiresConfirmation || false,
    ...extra
  };
}
