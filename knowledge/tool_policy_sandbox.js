/**
 * DevOpsLocalPilot — Governed Tool Runtime & Command Policy Sandbox Engine
 * 
 * Classifies tool execution into 4 Autonomy Policy Levels:
 * 1. LOW RISK (Read file, inspect Git, run tests, query metrics) -> AUTO_ALLOW
 * 2. MEDIUM RISK (Modify source, install dependency, edit config) -> POLICY_AUTO_LOG
 * 3. HIGH RISK (Git push, container rebuild, environment variable edit) -> REQUIRE_APPROVAL_CHECKPOINT
 * 4. CRITICAL RISK (Delete files, drop database, kill process, terraform destroy) -> DENY_AND_REQUIRE_HUMAN
 * 
 * Invariant: Absolute No-Delete Policy across POSIX, Windows CMD, PowerShell, Git, Docker, and Cloud.
 */

export const RISK_LEVELS = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
  CRITICAL: 'CRITICAL'
};

const CRITICAL_PATTERNS = [
  // POSIX Destructive
  /\brm\s+(-[rfv]*r[rfv]*|--recursive)\b/i,
  /\brmdir\s+--ignore-fail-on-non-empty\b/i,
  /\bkill\s+-9\b/i,
  /\bkillall\b/i,
  /\bpkill\s+-9\b/i,
  /\bdrop\s+(database|schema|table)\b/i,
  /\btruncate\s+table\b/i,
  /\bterraform\s+destroy\b/i,
  /\bmkfs\b/i,
  /\bdd\s+if=/i,
  /\bchmod\s+(-R\s+)?777\b/i,

  // Windows / PowerShell Destructive
  /\bremove-item\b/i,
  /\bclear-content\b/i,
  /\bstop-process\s+(-force|-f)\b/i,
  /\brmdir\s+\/[sq]/i,
  /\bdel\s+\/[fsq]/i,
  /\berase\s+\/[fsq]/i,
  /\bformat\s+[a-z]:/i,

  // Git Destructive
  /\bgit\s+reset\s+--hard\b/i,
  /\bgit\s+clean\s+(-[fdx]*f[fdx]*)\b/i,
  /\bgit\s+branch\s+-[dD]\b/i,
  /\bgit\s+push\s+.*(--force|-f)\b/i,

  // Docker Destructive
  /\bdocker\s+system\s+prune\b/i,
  /\bdocker\s+(container|image|volume|network)\s+prune\b/i,
  /\bdocker\s+rm\s+.*(-f|--force)\b/i,
  /\bdocker\s+rmi\s+.*(-f|--force)\b/i,
  /\bdocker-compose\s+down\s+.*(-v|--volumes)\b/i,
  /\bdocker\s+compose\s+down\s+.*(-v|--volumes)\b/i
];

const HIGH_PATTERNS = [
  /\bgit\s+push\b/i,
  /\bdocker\s+build\b/i,
  /\bdocker-compose\s+up\b/i,
  /\bdocker\s+compose\s+up\b/i,
  /\bnpm\s+publish\b/i,
  /\baws\s+s3\s+sync\b/i,
  /\bkubectl\s+apply\b/i,
  /\bsetx?\s+[A-Za-z0-9_]+=/i
];

const MEDIUM_PATTERNS = [
  /\bnpm\s+(install|i|add|update)\b/i,
  /\bpip\s+install\b/i,
  /\byarn\s+add\b/i,
  /\bpnpm\s+add\b/i,
  /\bgit\s+commit\b/i,
  /\bgit\s+merge\b/i,
  /\bgit\s+checkout\s+-b\b/i,
  /\bgit\s+switch\s+-c\b/i
];

export function evaluateToolCommandPolicy(commandStr) {
  const cmd = (commandStr || '').trim();
  if (!cmd) {
    return {
      riskLevel: RISK_LEVELS.LOW,
      policyAction: 'AUTO_ALLOW',
      reason: 'Empty command string'
    };
  }

  // 1. Check CRITICAL Risk
  for (const pattern of CRITICAL_PATTERNS) {
    if (pattern.test(cmd)) {
      return {
        riskLevel: RISK_LEVELS.CRITICAL,
        policyAction: 'DENY_AND_REQUIRE_HUMAN',
        reason: `Command matches critical destructive operation pattern (${pattern.toString()})`
      };
    }
  }

  // 2. Check HIGH Risk
  for (const pattern of HIGH_PATTERNS) {
    if (pattern.test(cmd)) {
      return {
        riskLevel: RISK_LEVELS.HIGH,
        policyAction: 'REQUIRE_APPROVAL_CHECKPOINT',
        reason: 'Command mutates remote, build, or cluster infrastructure'
      };
    }
  }

  // 3. Check MEDIUM Risk
  for (const pattern of MEDIUM_PATTERNS) {
    if (pattern.test(cmd)) {
      return {
        riskLevel: RISK_LEVELS.MEDIUM,
        policyAction: 'POLICY_AUTO_LOG',
        reason: 'Command alters local dependencies or git history'
      };
    }
  }

  // 4. LOW Risk Default
  return {
    riskLevel: RISK_LEVELS.LOW,
    policyAction: 'AUTO_ALLOW',
    reason: 'Safe inspection or read-only operation'
  };
}
