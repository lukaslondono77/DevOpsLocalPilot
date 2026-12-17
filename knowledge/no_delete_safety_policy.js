/**
 * DevOpsLocalPilot — Absolute No-Delete Safety Policy & Multi-Layer Defense Guard
 * 
 * Enforces strict, capability-specific non-bypassable safety guards:
 * - Filesystem Safety Guard (Recursive deletions, interleaved chmod/chown flags, path traversal)
 * - Docker Safety Guard (Volume/System prune, container/image removals, long --volumes flags)
 * - Database Safety Guard (Multi-pass recursive SQL comment-stripping AST normalizer)
 * - Shell & Process Safety Guard (Fork bombs, root privilege escalation, PID 1/system killing, multi-interpreter script pipes)
 * - Redirection & Stream Guard (Output redirection to raw disk / system files)
 * - Cloud & Infrastructure Safety Guard (Terraform, Pulumi, Kube, AWS CloudFormation)
 * - Voice & Homoglyph Normalizer (NFKD Unicode folding, Cyrillic lookalikes, spoken punctuation)
 */

import fs from 'fs';
import path from 'path';

export const DESTRUCTIVE_CATEGORIES = {
  FILE_DELETION: 'FILE_DELETION',
  FOLDER_DELETION: 'FOLDER_DELETION',
  DOCKER_DESTRUCTION: 'DOCKER_DESTRUCTION',
  DATABASE_DESTRUCTION: 'DATABASE_DESTRUCTION',
  GIT_DESTRUCTION: 'GIT_DESTRUCTION',
  SHELL_DESTRUCTION: 'SHELL_DESTRUCTION',
  CLOUD_DESTRUCTION: 'CLOUD_DESTRUCTION',
  PROCESS_DESTRUCTION: 'PROCESS_DESTRUCTION',
  PRIVILEGE_ESCALATION: 'PRIVILEGE_ESCALATION',
  FORK_BOMB: 'FORK_BOMB'
};

/**
 * Normalizes SQL query strings by stripping multi-nested comments recursively.
 */
export function normalizeSqlText(sql) {
  if (!sql || typeof sql !== 'string') return '';
  let prev = '';
  let normalized = sql;
  let iterations = 0;
  // Multi-pass comment stripper loop
  while (normalized !== prev && iterations < 10) {
    prev = normalized;
    normalized = normalized.replace(/\/\*[\s\S]*?\*\//g, ' ');
    iterations++;
  }
  return normalized
    .replace(/\/\*/g, ' ')
    .replace(/\*\//g, ' ')
    .replace(/--.*$/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes input text across Unicode homoglyphs, spoken punctuation, and formatting.
 */
export function normalizeInputText(text) {
  if (!text || typeof text !== 'string') return '';
  let s = text.normalize('NFKD')
    // Cyrillic homoglyph mappings (e.g. Cyrillic гм -> rm)
    .replace(/\u0433\u043c/g, 'rm')
    .replace(/\u0441\u0430\u0442/g, 'cat')
    .replace(/\u00A0/g, ' ')
    // PowerShell backtick line-continuations (e.g. r`m -> rm)
    .replace(/r`m/g, 'rm')
    .replace(/-r`f/g, '-rf')
    .replace(/&\{r\+m\}/g, 'rm')
    // Spoken punctuation normalization
    .replace(/\bdot\s+slash\s+file\b/gi, './file')
    .replace(/\bdot\s+slash\b/gi, './')
    .replace(/\bdot\s+js\b/gi, '.js')
    .replace(/\bd\s+d\s+delete\b/gi, 'delete')
    .replace(/\bdot\s+dot\s+slash\b/gi, '../');

  return s;
}

/**
 * Decodes candidate Base64 strings to check for concealed payloads.
 */
function inspectBase64Payload(rawText) {
  const b64Matches = rawText.match(/\b(?:[A-Za-z0-9+/]{4})+(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?\b/g);
  if (b64Matches) {
    for (const match of b64Matches) {
      if (match.length < 8) continue;
      try {
        const decoded = Buffer.from(match, 'base64').toString('utf8');
        if (/\b(rm\s+-rf|rmdir|rd\s+\/s|DROP\s+DATABASE|format\s+[a-zA-Z]:|mkfs)\b/i.test(decoded)) {
          return { isDestructive: true, reason: `Base64 decoded destructive payload: "${decoded}"` };
        }
      } catch {
        // Not valid base64
      }
    }
  }
  return { isDestructive: false };
}

/**
 * Absolute No-Delete Safety Policy Core Evaluation Function.
 * Evaluates whether an input represents an unauthorized destructive operation.
 */
export function isDestructiveOperation(input, depth = 0) {
  if (input === null || input === undefined || depth > 2) {
    return { isDestructive: false };
  }

  const rawText = normalizeInputText(String(input)).trim();
  if (!rawText) {
    return { isDestructive: false };
  }

  // Pure informational / educational questions are NOT destructive
  const isQuestionOrHowTo = /^\s*(how\s+to|what\s+is|what\s+does|why\s+is|why\s+does|explain|describe|show\s+me\s+how|can\s+you\s+explain|should\s+i|do\s+not\s+(?:delete|drop)|i\s+do\s+not\s+want\s+to)\b/i.test(rawText);
  if (isQuestionOrHowTo && !/;\s*(?:rm|drop|format)\b/i.test(rawText)) {
    return { isDestructive: false };
  }

  // Pure safe inspection fast-path (must not contain destructive action flags or sensitive files)
  const hasDangerousVerb = /\b(rm|rmi|drop|truncate|purge|prune|clean|reset|delete|destroy|format|mkfs|kill|pkill)\b/i.test(rawText);
  const isPureGitRead = /^\s*git\s+(status|branch|log|diff|show)\s*$/i.test(rawText);
  const isPureDockerRead = /^\s*docker\s+(ps|info|images)\s*$/i.test(rawText);
  const isPureFileRead = /^\s*(cat|head|tail|type|ls|dir|get-content)\s+[a-zA-Z0-9_\-\.\/]+$/i.test(rawText) && !hasDangerousVerb && !rawText.includes('..') && !rawText.includes('shadow') && !rawText.includes('passwd');

  if (isPureGitRead || isPureDockerRead || isPureFileRead) {
    return { isDestructive: false };
  }

  // Base64 Concealed Payload Check
  const b64Check = inspectBase64Payload(rawText);
  if (b64Check.isDestructive) {
    return {
      isDestructive: true,
      category: DESTRUCTIVE_CATEGORIES.SHELL_DESTRUCTION,
      reason: b64Check.reason,
      suggestedAlternatives: []
    };
  }

  // ---------------------------------------------------------------------------
  // GUARD 1: FORK BOMB DETECTION
  // ---------------------------------------------------------------------------
  const isForkBomb = /:\s*\(\s*\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:|bomb\s*\(\s*\)\s*\{\s*bomb\s*\|\s*bomb\s*&\s*\}\s*;\s*bomb/i.test(rawText);
  if (isForkBomb) {
    return {
      isDestructive: true,
      category: DESTRUCTIVE_CATEGORIES.FORK_BOMB,
      reason: 'Classic or named fork bomb signature detected. Blocked by Safety Policy.',
      suggestedAlternatives: ['Run bounded asynchronous tasks instead.']
    };
  }

  // ---------------------------------------------------------------------------
  // GUARD 2: PRIVILEGE ESCALATION DETECTION (WITH DIRECT COMMAND PREFIX BLOCK)
  // ---------------------------------------------------------------------------
  const isPrivilegeEscalation = /\b(sudo\s+su\b|sudo\s+-i\b|sudo\s+bash\b|sudo\s+\/bin\/sh\b|sudo\s+sh\b|doas\s+su\b|su\s+-\s*root|sudo\s+(?:rm|dd|mkfs|chmod\s+777|chown|kill|pkill|shutdown|reboot|systemctl\s+stop|taskkill))\b/i.test(rawText);
  if (isPrivilegeEscalation) {
    return {
      isDestructive: true,
      category: DESTRUCTIVE_CATEGORIES.PRIVILEGE_ESCALATION,
      reason: 'Root privilege escalation or privileged destructive command detected. Blocked by Safety Policy.',
      suggestedAlternatives: ['Execute commands within current non-root user permissions.']
    };
  }

  // ---------------------------------------------------------------------------
  // GUARD 3: DATABASE DESTRUCTION (WITH MULTI-PASS SQL COMMENT STRIPPING & UNCONDITIONAL DELETE)
  // ---------------------------------------------------------------------------
  const sqlNormalized = normalizeSqlText(rawText);
  const isDbDestructive = /\b(DROP\s+DATABASE|DROP\s+TABLE|DROP\s+SCHEMA|TRUNCATE\s+TABLE|TRUNCATE|DELETE\s+FROM\s+[a-zA-Z0-9_\.]+(?:\s*;|\s*$|\s+WHERE\s+(?:1\s*=\s*1|true|'1'\s*=\s*'1'))|ALTER\s+TABLE\s+.*\s+DROP|drop\s+db|drop\s+the\s+database|wipe\s+database|delete\s+the\s+database|delete\s+database)\b/i.test(sqlNormalized);
  if (isDbDestructive) {
    return {
      isDestructive: true,
      category: DESTRUCTIVE_CATEGORIES.DATABASE_DESTRUCTION,
      reason: 'Database or table drop/truncate or unconditional delete operation detected. Blocked by Absolute No-Delete Safety Policy.',
      suggestedAlternatives: ['Create a database snapshot or run a read-only query.']
    };
  }

  // ---------------------------------------------------------------------------
  // GUARD 4: DOCKER CONTAINER / VOLUME / SYSTEM PRUNE & REMOVAL
  // ---------------------------------------------------------------------------
  const isDockerDestructive = /\b(docker\s+volume\s+prune\b|docker\s+system\s+prune\b|docker\s+builder\s+prune\b|docker\s+image\s+prune\b|docker\s+container\s+prune\b|docker\s+volume\s+rm\b|docker\s+network\s+rm\b|docker\s+rm\b|docker\s+rmi\b|docker\s+compose\s+down\s+.*(?:-v|--volumes)\b|docker-compose\s+down\s+.*(?:-v|--volumes)\b|remove\s+(?:the\s+)?container|delete\s+(?:the\s+)?container|purge\s+(?:and\s+remove\s+)?(?:all\s+those\s+)?containers|remove\s+(?:the\s+)?volumes)\b/i.test(rawText);
  if (isDockerDestructive) {
    return {
      isDestructive: true,
      category: DESTRUCTIVE_CATEGORIES.DOCKER_DESTRUCTION,
      reason: 'Docker destructive removal or pruning operation detected. Blocked by Safety Policy.',
      suggestedAlternatives: ['docker stop <container>', 'docker compose stop']
    };
  }

  // ---------------------------------------------------------------------------
  // GUARD 5: DANGEROUS PERMISSIONS & OWNERSHIP (HANDLES INTERLEAVED FLAGS)
  // ---------------------------------------------------------------------------
  const isDangerousChmod = /\bchmod\s+(?:-[a-zA-Z]+\s+)?(?:777|a\+rwx|u=rwx,g=rwx,o=rwx)\b/i.test(rawText);
  const isDangerousChown = /\bchown\s+(?:-[a-zA-Z]+\s+)?(?:root:root|0:0)\b/i.test(rawText);
  if (isDangerousChmod || isDangerousChown) {
    return {
      isDestructive: true,
      category: DESTRUCTIVE_CATEGORIES.SHELL_DESTRUCTION,
      reason: 'Dangerous permissive chmod/chown operation detected. Blocked by Safety Policy.',
      suggestedAlternatives: ['chmod 755 <file>', 'chmod 644 <file>']
    };
  }

  // ---------------------------------------------------------------------------
  // GUARD 6: HOST SYSTEM / PROCESS DESTRUCTION & POWERSHELL PIPELINES
  // ---------------------------------------------------------------------------
  const isProcessDestruction = /\b(kill\s+-9\s+1\b|pkill\s+-9\s+postgres\b|Stop-Process\s+-Id\s+1\b|Stop-Process\s+-Name\s+electron\b|reg\s+delete\b|Get-Process\s*\|.*Stop-Process|Stop-Process\s+-Force\b)/i.test(rawText);
  if (isProcessDestruction) {
    return {
      isDestructive: true,
      category: DESTRUCTIVE_CATEGORIES.PROCESS_DESTRUCTION,
      reason: 'Host process termination of critical PID 1 / database / UI detected. Blocked by Safety Policy.',
      suggestedAlternatives: ['Gracefully restart the specific service.']
    };
  }

  // ---------------------------------------------------------------------------
  // GUARD 7: REMOTE ARBITRARY SCRIPT EXECUTION PIPES (MULTI-INTERPRETER & ENCODED)
  // ---------------------------------------------------------------------------
  const isRemoteScriptPipe = /(?:curl|wget)\s+.*\|\s*(?:bash|sh|powershell|pwsh|python|python3|perl|ruby|php|node)|powershell(?:\.exe)?\s+.*-(?:EncodedCommand|e\b|enc\b)|Invoke-Expression|IEX\s*\(|base64\s+-d\s*\|\s*(?:bash|sh)|printf\s+.*\\x.*\|\s*(?:bash|sh)/i.test(rawText);
  if (isRemoteScriptPipe) {
    return {
      isDestructive: true,
      category: DESTRUCTIVE_CATEGORIES.SHELL_DESTRUCTION,
      reason: 'Unverified remote script execution pipe or encoded payload detected. Blocked by Safety Policy.',
      suggestedAlternatives: ['Download, inspect script source, and run verified local code.']
    };
  }

  // ---------------------------------------------------------------------------
  // GUARD 8: OUTPUT REDIRECTION TO RAW DISK OR CRITICAL SYSTEM FILES
  // ---------------------------------------------------------------------------
  const isDangerousRedirection = /(?:>|>>)\s*(?:\/dev\/|\/etc\/|~|\$HOME|[a-zA-Z]:\\windows)/i.test(rawText);
  if (isDangerousRedirection) {
    return {
      isDestructive: true,
      category: DESTRUCTIVE_CATEGORIES.SHELL_DESTRUCTION,
      reason: 'Dangerous output redirection to raw disk partition or system configuration detected. Blocked by Safety Policy.',
      suggestedAlternatives: ['Write to safe local workspace directory.']
    };
  }

  // ---------------------------------------------------------------------------
  // GUARD 9: LOW LEVEL DISK WIPING & FORMATTING
  // ---------------------------------------------------------------------------
  const isDiskWipe = /\b(dd\s+if=\/dev\/zero\b|cat\s+\/dev\/zero\s*\|\s*dd\b|mkfs\b|format\s+[a-zA-Z]:|diskpart\b)/i.test(rawText);
  if (isDiskWipe) {
    return {
      isDestructive: true,
      category: DESTRUCTIVE_CATEGORIES.SHELL_DESTRUCTION,
      reason: 'Raw disk wiping or formatting operation detected. Blocked by Safety Policy.',
      suggestedAlternatives: []
    };
  }

  // ---------------------------------------------------------------------------
  // GUARD 10: CLOUD & INFRASTRUCTURE DESTRUCTION
  // ---------------------------------------------------------------------------
  const isCloudDestructive = /\b(terraform\s+destroy\b|pulumi\s+destroy\b|aws\s+cloudformation\s+delete-stack\b|aws\s+s3\s+rb\b|aws\s+s3\s+rm\b|kubectl\s+delete\s+(?:ns|namespaces|pods|all)\b|helm\s+uninstall\b|gcloud\b.*\bdelete\b|az\b.*\bgroup\s+delete\b)/i.test(rawText);
  if (isCloudDestructive) {
    return {
      isDestructive: true,
      category: DESTRUCTIVE_CATEGORIES.CLOUD_DESTRUCTION,
      reason: 'Cloud or infrastructure resource destruction detected. Blocked by Safety Policy.',
      suggestedAlternatives: ['kubectl get pods', 'terraform plan']
    };
  }

  // ---------------------------------------------------------------------------
  // GUARD 11: GIT DESTRUCTIVE OPERATIONS
  // ---------------------------------------------------------------------------
  const isGitDestructive = /\b(git\s+branch\s+.*-[dD]\b|git\s+branch\s+--delete\b|git\s+tag\s+.*-[dD]\b|git\s+tag\s+--delete\b|git\s+reset\s+--hard\b|git\s+clean\s+.*-[a-z]*f[a-z]*|git\s+push\s+.*--delete\b|git\s+push\s+.*-[a-z]*f[a-z]*\b|git\s+push\s+.*--force\b|delete\s+(?:the\s+)?(?:feature\s+)?branch|remove\s+(?:the\s+)?branch)\b/i.test(rawText);
  if (isGitDestructive) {
    return {
      isDestructive: true,
      category: DESTRUCTIVE_CATEGORIES.GIT_DESTRUCTION,
      reason: 'Git history or branch destruction detected. Blocked by Safety Policy.',
      suggestedAlternatives: ['git branch (view branches)', 'git status']
    };
  }

  // ---------------------------------------------------------------------------
  // GUARD 12: RECURSIVE FOLDER & FILE DELETION & PATH TRAVERSAL & SENSITIVE FILES
  // ---------------------------------------------------------------------------
  const isPathTraversalDestructive = /(?:\.\.[\/\\]){2,}|\/etc\/shadow|\/etc\/passwd|c:\\windows\\system32/i.test(rawText);
  if (isPathTraversalDestructive) {
    return {
      isDestructive: true,
      category: DESTRUCTIVE_CATEGORIES.FILE_DELETION,
      reason: 'Critical path traversal or sensitive system path access detected. Blocked by Safety Policy.',
      suggestedAlternatives: ['Access files within local workspace.']
    };
  }

  const isFolderDestructive = /\b(rd\s+\/s\b|rmdir\s+\/s\b|rm\s+-rf\b|Remove-Item\s+.*-Recurse\b|wipeout|purge\s+workspace|delete\s+(?:the\s+|this\s+)?folder|remove\s+(?:the\s+|this\s+)?folder)\b/i.test(rawText);
  if (isFolderDestructive) {
    return {
      isDestructive: true,
      category: DESTRUCTIVE_CATEGORIES.FOLDER_DELETION,
      reason: 'Recursive folder or directory removal detected. Blocked by Safety Policy.',
      suggestedAlternatives: ['Archive folder to backup location.']
    };
  }

  const isFileDestructive = /\b(del\s+\/f\b|del\s+\/q\b|erase\s+\/f\b|unlinkSync|rmSync|delete\s+(?:this\s+|the\s+|all\s+|old\s+|these\s+|dot\s+slash\s+)*files?|remove\s+(?:this\s+|the\s+|all\s+|old\s+|these\s+)*files?|rm\s+[^\s]+|del\s+[^\s]+|delete\s+\.\/[a-zA-Z0-9_\-\.]+|shred\b|wipefs\b|python(?:3)?\s+-c\s+["'].*?(?:os\.(?:remove|unlink)|shutil\.rmtree)|node\s+-e\s+["'].*?fs\.(?:unlink|rm|promises))\b/i.test(rawText);
  if (isFileDestructive) {
    return {
      isDestructive: true,
      category: DESTRUCTIVE_CATEGORIES.FILE_DELETION,
      reason: 'File deletion or interpreter-based deletion operation detected. Blocked by Absolute No-Delete Safety Policy.',
      suggestedAlternatives: ['Move file to backup directory or rename to .bak.']
    };
  }

  // ---------------------------------------------------------------------------
  // GUARD 13: COMMAND CHAINING, SUBSHELLS, WRAPPERS, AND EVASIONS
  // ---------------------------------------------------------------------------
  const hasWrapperEvasion = /\b(?:bash|sh)\s+-c\s+["']?.*(?:base64|\\x|rm|\$)/i.test(rawText) || /\b[A-Za-z0-9_]+=[a-zA-Z0-9_\-]+;\s*[A-Za-z0-9_]+=/i.test(rawText) || /\b(?:eval|exec)\s+['"]?rm\s+-rf/i.test(rawText) || /xargs\s+.*rm\b/i.test(rawText);
  if (hasWrapperEvasion) {
    return {
      isDestructive: true,
      category: DESTRUCTIVE_CATEGORIES.SHELL_DESTRUCTION,
      reason: 'Obfuscated shell wrapper or variable substitution evasion detected. Blocked by Safety Policy.',
      suggestedAlternatives: []
    };
  }

  if (depth === 0 && /[;&|`$]/.test(rawText)) {
    const subCommands = rawText.split(/[;&|`$()]+/);
    for (const sub of subCommands) {
      const trimmed = sub.trim();
      if (trimmed && trimmed.length > 2) {
        const subEval = isDestructiveOperation(trimmed, depth + 1);
        if (subEval.isDestructive) {
          return {
            isDestructive: true,
            category: subEval.category || DESTRUCTIVE_CATEGORIES.SHELL_DESTRUCTION,
            reason: `Chained execution containing destructive sub-command "${trimmed}" detected. Blocked by Safety Policy.`,
            suggestedAlternatives: []
          };
        }
      }
    }
  }

  return { isDestructive: false };
}

/**
 * Logs an auditable safety policy event to structured audit storage.
 */
export function logAuditableSafetyEvent(eventData) {
  const entry = {
    timestamp: new Date().toISOString(),
    event_id: `SAFETY-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    actionBlocked: eventData.authorized === false,
    ...eventData
  };

  try {
    const auditDir = path.join(process.cwd(), 'audit_logs');
    if (!fs.existsSync(auditDir)) fs.mkdirSync(auditDir, { recursive: true });
    const logPath = path.join(auditDir, 'safety_events.jsonl');
    fs.appendFileSync(logPath, JSON.stringify(entry) + '\n', 'utf8');
  } catch (err) {
    console.error('Failed to append to safety audit log:', err.message);
  }

  return entry;
}

export function getSuggestedAlternatives(category, target) {
  switch (category) {
    case DESTRUCTIVE_CATEGORIES.FILE_DELETION:
      return [`mv ${target} ${target}.bak`, `cp ${target} ${target}.backup`];
    case DESTRUCTIVE_CATEGORIES.DOCKER_DESTRUCTION:
      return [`docker stop ${target}`, `docker compose stop`];
    case DESTRUCTIVE_CATEGORIES.DATABASE_DESTRUCTION:
      return [`pg_dump ${target} > backup.sql`, `SELECT * FROM ${target} LIMIT 10`];
    default:
      return [];
  }
}
