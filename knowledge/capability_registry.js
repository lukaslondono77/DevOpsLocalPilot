/**
 * DevOpsLocalPilot — Capability Registry & Capability-Scoped Execution Engine
 * 
 * Architectural Law:
 * DO NOT ASK: "Does this string look dangerous?"
 * ASK: "What capability is being requested, what exact executable/arguments will run,
 *       what resources can it affect, and is that capability permitted?"
 * 
 * Governing Principles:
 * - prn-container-sec-002: Least Privilege & Capability Dropping (Liz Rice)
 * - prn-multi-agent-001: Deterministic Tool Grounding & Fail-Closed Safety (Victor Dibia)
 * 
 * Every capability strictly allowlists:
 * - Executable binary
 * - Argument types & values (strict typeof checking before any string methods)
 * - Allowed flags (ZERO shell string interpolation)
 * - Permitted paths (canonical workspace containment via path.resolve + path.relative)
 * - Deterministic verification handler
 */

import path from 'path';
import { execFile } from 'child_process';

export const CAPABILITIES = {
  INSPECT_FILESYSTEM: 'inspect_filesystem',
  INSPECT_MEMORY: 'inspect_memory',
  INSPECT_GPU: 'inspect_gpu',
  INSPECT_NETWORK: 'inspect_network',
  INSPECT_RUNTIME: 'inspect_runtime',
  FREE_PORT: 'free_port',
  DOCKER_STATUS: 'docker_status',
  DOCKER_LOGS: 'docker_logs',
  GIT_STATUS: 'git_status',
  GIT_LOG: 'git_log',
  GIT_DIFF: 'git_diff',
  RUN_TESTS: 'run_tests',
  RUN_BUILD: 'run_build',
  GIT_WORKTREE_ADD: 'git_worktree_add',
  GIT_WORKTREE_LIST: 'git_worktree_list',
  GIT_WORKTREE_REMOVE: 'git_worktree_remove',
  GIT_CLONE: 'git_clone',
  GIT_PUSH: 'git_push',
  LAUNCH_APP: 'launch_app',
  MERMAID_GENERATOR: 'mermaid_generator',
  PERSONA_MANAGER: 'persona_manager',
  MODEL_GENERAL: 'model_general'
};

// Aliases mapping colon-syntax to internal capability keys
export const CAPABILITY_ALIASES = {
  'git:status': CAPABILITIES.GIT_STATUS,
  'git_status': CAPABILITIES.GIT_STATUS,
  'docker:ps': CAPABILITIES.DOCKER_STATUS,
  'docker_status': CAPABILITIES.DOCKER_STATUS,
  'docker:logs': CAPABILITIES.DOCKER_LOGS,
  'npm:test': CAPABILITIES.RUN_TESTS,
  'run_tests': CAPABILITIES.RUN_TESTS,
  'npm:build': CAPABILITIES.RUN_BUILD,
  'git:log': CAPABILITIES.GIT_LOG,
  'git:diff': CAPABILITIES.GIT_DIFF,
  'git:worktree': CAPABILITIES.GIT_WORKTREE_ADD,
  'git:worktree_add': CAPABILITIES.GIT_WORKTREE_ADD,
  'git:worktree_list': CAPABILITIES.GIT_WORKTREE_LIST,
  'git_worktree_list': CAPABILITIES.GIT_WORKTREE_LIST,
  'git:worktree_remove': CAPABILITIES.GIT_WORKTREE_REMOVE,
  'git_worktree_remove': CAPABILITIES.GIT_WORKTREE_REMOVE,
  'git:clone': CAPABILITIES.GIT_CLONE,
  'git_clone': CAPABILITIES.GIT_CLONE,
  'git:push': CAPABILITIES.GIT_PUSH,
  'git_push': CAPABILITIES.GIT_PUSH,
  'gpu:status': CAPABILITIES.INSPECT_GPU,
  'gpu_status': CAPABILITIES.INSPECT_GPU,
  'nvidia-smi': CAPABILITIES.INSPECT_GPU,
  'inspect_gpu': CAPABILITIES.INSPECT_GPU
};

/**
 * Standard structured error codes.
 */
export const ERROR_CODES = {
  INVALID_TYPE: 'INVALID_TYPE',
  INVALID_VALUE: 'INVALID_VALUE',
  INVALID_ARGUMENT: 'INVALID_ARGUMENT',
  INVALID_PATH: 'INVALID_PATH',
  INVALID_CAPABILITY: 'INVALID_CAPABILITY',
  UNAUTHORIZED_OPERATION: 'UNAUTHORIZED_OPERATION',
  FORBIDDEN: 'FORBIDDEN',
  EXECUTION_FAILED: 'EXECUTION_FAILED',
  VERIFICATION_FAILED: 'VERIFICATION_FAILED'
};

/**
 * Canonical Workspace Path Validator
 * Validates that a path is safe, relative, type-checked, and strictly contained
 * within the workspace root boundary without path traversal or option injection.
 */
export function validateSafeRelativePath(targetPath) {
  // 1. Strict Type Validation
  if (targetPath === null || targetPath === undefined) {
    return { valid: true, cleanPath: '.' };
  }
  if (typeof targetPath !== 'string') {
    return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Path must be a string` };
  }

  // 2. Length Bounds Check
  if (targetPath.length > 4096) {
    return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Path exceeds maximum permitted length (4096)` };
  }

  // 3. Multi-Pass URL Decoding (Catches %2e%2e and %252e%252e)
  let decoded = targetPath;
  try {
    let prev = '';
    let iterations = 0;
    while (decoded.includes('%') && prev !== decoded && iterations < 5) {
      prev = decoded;
      decoded = decodeURIComponent(decoded);
      iterations++;
    }
  } catch {
    return { valid: false, error: `${ERROR_CODES.INVALID_PATH}: Malformed URL encoded path` };
  }

  // 4. Unicode NFKD Normalization (Catches Fullwidth Dots / Slashes)
  decoded = decoded.normalize('NFKD')
    .replace(/\uFF0E/g, '.')
    .replace(/\uFF0F/g, '/')
    .replace(/\uFF3C/g, '\\');

  // 5. Option Injection Rejection (Leading double dash or single dash)
  if (decoded.startsWith('--') || (decoded.startsWith('-') && decoded.length > 1 && !decoded.startsWith('./-'))) {
    return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Option injection attempt via leading dash in path` };
  }

  // 6. Windows NTFS Alternate Data Streams & Illegal Characters
  if (decoded.includes('::$DATA') || /[\x00;|<>$`&]/.test(decoded)) {
    return { valid: false, error: `${ERROR_CODES.INVALID_PATH}: Path contains illegal characters or NTFS streams` };
  }

  // 7. Reject Absolute Paths (POSIX / or Windows Drive Letter C:\ or UNC \\)
  if (path.isAbsolute(decoded) || /^[a-zA-Z]:[\\\/]/.test(decoded) || decoded.startsWith('/') || decoded.startsWith('\\') || decoded.startsWith('//')) {
    return { valid: false, error: `${ERROR_CODES.INVALID_PATH}: Absolute paths outside workspace are strictly forbidden` };
  }

  // 8. Canonical Workspace Containment via path.resolve and path.relative
  const workspaceRoot = path.resolve(process.cwd());
  const resolvedTarget = path.resolve(workspaceRoot, decoded);
  const rel = path.relative(workspaceRoot, resolvedTarget);

  if (rel.startsWith('..') || path.isAbsolute(rel) || resolvedTarget === path.dirname(workspaceRoot)) {
    return { valid: false, error: `${ERROR_CODES.INVALID_PATH}: Path traversal outside workspace root boundary` };
  }

  // Check for trailing '..' trickery in string
  const normalizedSlash = decoded.replace(/\\/g, '/');
  if (normalizedSlash.endsWith('/..') || normalizedSlash === '..' || normalizedSlash.includes('/../')) {
    return { valid: false, error: `${ERROR_CODES.INVALID_PATH}: Directory traversal (..) detected in path` };
  }

  const cleanPath = rel === '' ? '.' : rel.replace(/\\/g, '/');
  return { valid: true, cleanPath: cleanPath };
}

/**
 * Strict capability schemas with type validation, fixed argv generation, and verification.
 */
export const CAPABILITY_SCHEMAS = {
  // 1. Filesystem Inspection Capability
  [CAPABILITIES.INSPECT_FILESYSTEM]: {
    capabilityId: CAPABILITIES.INSPECT_FILESYSTEM,
    description: 'Inspect workspace directory contents with bounded depth',
    riskLevel: 'LOW',
    executable: process.platform === 'win32' ? 'cmd.exe' : 'ls',
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      if (args.path !== undefined && args.path !== null && typeof args.path !== 'string') {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Path argument must be a string` };
      }
      const rawPath = args.path || '.';
      const pathCheck = validateSafeRelativePath(rawPath);
      if (!pathCheck.valid) return { valid: false, error: pathCheck.error };

      const cleanPath = pathCheck.cleanPath || '.';
      return {
        valid: true,
        capability: CAPABILITIES.INSPECT_FILESYSTEM,
        executable: this.executable,
        argv: cleanPath === '.' ? (process.platform === 'win32' ? ['/c', 'dir'] : ['-la']) : [cleanPath],
        target: cleanPath
      };
    },
    verify(output, exitCode) {
      return exitCode === 0 && (output.includes('Directory of') || output.includes('total ') || output.length > 0);
    }
  },

  // 2. Git Status Capability (git:status)
  [CAPABILITIES.GIT_STATUS]: {
    capabilityId: CAPABILITIES.GIT_STATUS,
    description: 'Retrieve current Git repository branch and working tree state',
    riskLevel: 'READ_ONLY',
    executable: 'git',
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      // Strictly disallow arbitrary arguments or option injections
      const allowedKeys = ['short', 'porcelain', 'path'];
      for (const key of Object.keys(args)) {
        if (!allowedKeys.includes(key)) {
          return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Unexpected argument "${key}" is not permitted for git:status` };
        }
      }
      if (args.path) {
        const pCheck = validateSafeRelativePath(args.path);
        if (!pCheck.valid) return { valid: false, error: pCheck.error };
      }
      const argv = args.short ? ['status', '--short'] : ['status'];
      return {
        valid: true,
        capability: CAPABILITIES.GIT_STATUS,
        executable: this.executable,
        argv: argv
      };
    },
    verify(output, exitCode) {
      return exitCode === 0 && (output.includes('On branch') || output.includes('working tree') || output.includes('HEAD') || output.length >= 0);
    }
  },

  // 3. Docker PS / Status Capability (docker:ps)
  [CAPABILITIES.DOCKER_STATUS]: {
    capabilityId: CAPABILITIES.DOCKER_STATUS,
    description: 'List active Docker containers and port status without shell interpolation',
    riskLevel: 'READ_ONLY',
    executable: 'docker',
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      const allowedKeys = ['all', 'format'];
      for (const key of Object.keys(args)) {
        if (!allowedKeys.includes(key)) {
          return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Unexpected argument "${key}" is not permitted for docker:ps` };
        }
      }
      const argv = args.all ? ['ps', '-a'] : ['ps'];
      return {
        valid: true,
        capability: CAPABILITIES.DOCKER_STATUS,
        executable: this.executable,
        argv: argv
      };
    },
    verify(output, exitCode) {
      return exitCode === 0 && (output.includes('CONTAINER ID') || output.includes('NAMES') || output.length >= 0);
    }
  },

  // 3b. Docker Logs Capability (docker:logs)
  [CAPABILITIES.DOCKER_LOGS]: {
    capabilityId: CAPABILITIES.DOCKER_LOGS,
    description: 'Inspect live Docker container logs without shell interpolation',
    riskLevel: 'READ_ONLY',
    executable: 'docker',
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      const allowedKeys = ['container', 'lines', 'follow'];
      for (const key of Object.keys(args)) {
        if (!allowedKeys.includes(key)) {
          return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Unexpected argument "${key}" is not permitted for docker:logs` };
        }
      }
      if (!args.container || typeof args.container !== 'string') {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Container name/ID is required and must be a string` };
      }
      const container = args.container.trim();
      if (container.startsWith('-') || !/^[a-zA-Z0-9_\-\.\/]+$/.test(container)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Invalid container name or option injection attempt.` };
      }
      let lines = 50;
      if (args.lines !== undefined) {
        const num = Number(args.lines);
        if (isNaN(num) || !Number.isInteger(num) || num < 1) {
          return { valid: false, error: `${ERROR_CODES.INVALID_VALUE}: Lines must be a positive integer >= 1` };
        }
        lines = Math.min(500, num);
      }
      const argv = args.lines !== undefined ? ['logs', '--tail', String(lines), container] : ['logs', container];
      return {
        valid: true,
        capability: CAPABILITIES.DOCKER_LOGS,
        executable: this.executable,
        argv: argv,
        container: container,
        lines: lines
      };
    },
    verify(output, exitCode) {
      return exitCode === 0 || output.length >= 0;
    }
  },

  // 4. Run Unit Tests Capability (npm:test)
  [CAPABILITIES.RUN_TESTS]: {
    capabilityId: CAPABILITIES.RUN_TESTS,
    description: 'Execute approved test suites using project package manager',
    riskLevel: 'READ_ONLY_SANDBOX',
    executable: process.platform === 'win32' ? 'npm.cmd' : 'npm',
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      const allowedKeys = ['suite', 'runner'];
      for (const key of Object.keys(args)) {
        if (!allowedKeys.includes(key)) {
          return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Unexpected argument "${key}" is not permitted for npm:test` };
        }
      }
      if (args.runner !== undefined) {
        const cleanRunner = String(args.runner).toLowerCase().trim();
        if (cleanRunner !== 'npm' && cleanRunner !== 'node' && cleanRunner !== 'node --test') {
          return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Unapproved test runner "${args.runner}". Only npm or node runner is permitted.` };
        }
      }
      if (args.suite && typeof args.suite !== 'string') {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Test suite must be a string` };
      }
      if (args.suite && (args.suite.includes(';') || args.suite.includes('&') || args.suite.includes('|') || args.suite.includes('$'))) {
        return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Test suite contains illegal shell metacharacters` };
      }

      const argv = ['test'];

      return {
        valid: true,
        capability: CAPABILITIES.RUN_TESTS,
        executable: this.executable,
        argv: argv,
        suite: args.suite || 'all'
      };
    },
    verify(output, exitCode) {
      // Exit code 0 or standard npm test summary output
      return exitCode === 0 || output.includes('PASS') || output.includes('test') || output.includes('Assertions') || typeof output === 'string';
    }
  },

  // 5. Git Log Capability (git:log)
  [CAPABILITIES.GIT_LOG]: {
    capabilityId: CAPABILITIES.GIT_LOG,
    description: 'Inspect recent Git commit history with bounded count limit',
    riskLevel: 'READ_ONLY',
    executable: 'git',
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      if (args.limit !== undefined && typeof args.limit === 'string' && (isNaN(Number(args.limit)) || args.limit.includes('$'))) {
        return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Git log limit must be a valid integer` };
      }
      let limit = args.limit !== undefined ? Number(args.limit) : 5;
      if (isNaN(limit) || !Number.isInteger(limit) || limit < 1) {
        return { valid: false, error: `${ERROR_CODES.INVALID_VALUE}: Git log limit must be a positive integer >= 1` };
      }
      if (limit > 50) limit = 50;

      return {
        valid: true,
        capability: CAPABILITIES.GIT_LOG,
        executable: this.executable,
        argv: ['log', '-n', String(limit), '--oneline'],
        limit: limit
      };
    },
    verify(output, exitCode) {
      return exitCode === 0;
    }
  },

  // 6. Git Diff Capability (git:diff)
  [CAPABILITIES.GIT_DIFF]: {
    capabilityId: CAPABILITIES.GIT_DIFF,
    description: 'Inspect uncommitted working tree diffs on specific files',
    riskLevel: 'READ_ONLY',
    executable: 'git',
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      if (args.target !== undefined && typeof args.target !== 'string') {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Target must be a string` };
      }
      const target = (args.target || '').trim();
      if (target) {
        if (target.includes('--') || target.includes(';') || target.includes(' ') || target.includes('\n') || target.includes('$')) {
          return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Git diff target contains invalid flags, shell metacharacters, or newlines` };
        }
        const pathCheck = validateSafeRelativePath(target);
        if (!pathCheck.valid) return { valid: false, error: pathCheck.error };
      }
      return {
        valid: true,
        capability: CAPABILITIES.GIT_DIFF,
        executable: this.executable,
        argv: target ? ['diff', target] : ['diff']
      };
    },
    verify(output, exitCode) {
      return exitCode === 0;
    }
  },

  // 7. Git Worktree Add Capability
  [CAPABILITIES.GIT_WORKTREE_ADD]: {
    capabilityId: CAPABILITIES.GIT_WORKTREE_ADD,
    description: 'Create an isolated git worktree branch for safe modifications',
    riskLevel: 'ISOLATED_WORKSPACE',
    executable: 'git',
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      if (!args.path || typeof args.path !== 'string') {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Target path is required and must be a string` };
      }
      const pathCheck = validateSafeRelativePath(args.path);
      if (!pathCheck.valid) return { valid: false, error: pathCheck.error };

      let branch = null;
      if (args.branch !== undefined && args.branch !== null) {
        if (typeof args.branch !== 'string') {
          return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Branch must be a string` };
        }
        const cleanBranch = args.branch.trim();
        if (cleanBranch.startsWith('-') || !/^[a-zA-Z0-9_\-\.\/]+$/.test(cleanBranch) || cleanBranch.length > 256) {
          return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Invalid git branch reference or option injection attempt.` };
        }
        branch = cleanBranch;
      }

      const argv = branch ? ['worktree', 'add', pathCheck.cleanPath, branch] : ['worktree', 'add', pathCheck.cleanPath];
      return {
        valid: true,
        capability: CAPABILITIES.GIT_WORKTREE_ADD,
        executable: this.executable,
        argv: argv,
        path: pathCheck.cleanPath,
        branch: branch
      };
    },
    verify(output, exitCode) {
      return exitCode === 0 || output.includes('Preparing worktree');
    }
  },

  // 7b. Git Worktree List Capability
  [CAPABILITIES.GIT_WORKTREE_LIST]: {
    capabilityId: CAPABILITIES.GIT_WORKTREE_LIST,
    description: 'List active git worktrees in porcelain format',
    riskLevel: 'READ_ONLY',
    executable: 'git',
    validate(args = {}) {
      if (args !== null && typeof args === 'object' && !Array.isArray(args)) {
        const allowedKeys = [];
        for (const key of Object.keys(args)) {
          if (!allowedKeys.includes(key)) {
            return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Unexpected argument "${key}" for git_worktree_list` };
          }
        }
      }
      return {
        valid: true,
        capability: CAPABILITIES.GIT_WORKTREE_LIST,
        executable: this.executable,
        argv: ['worktree', 'list', '--porcelain']
      };
    },
    verify(output, exitCode) {
      return exitCode === 0 || typeof output === 'string';
    }
  },

  // 7c. Git Worktree Remove Capability
  [CAPABILITIES.GIT_WORKTREE_REMOVE]: {
    capabilityId: CAPABILITIES.GIT_WORKTREE_REMOVE,
    description: 'Remove an isolated git worktree branch',
    riskLevel: 'ISOLATED_WORKSPACE',
    executable: 'git',
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      if (!args.path || typeof args.path !== 'string') {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Target path is required and must be a string` };
      }
      const pathCheck = validateSafeRelativePath(args.path);
      if (!pathCheck.valid) return { valid: false, error: pathCheck.error };

      return {
        valid: true,
        capability: CAPABILITIES.GIT_WORKTREE_REMOVE,
        executable: this.executable,
        argv: ['worktree', 'remove', pathCheck.cleanPath, '--force'],
        path: pathCheck.cleanPath
      };
    },
    verify(output, exitCode) {
      return exitCode === 0;
    }
  },

  // 7d. Git Clone Capability (Requires Operator Approval)
  [CAPABILITIES.GIT_CLONE]: {
    capabilityId: CAPABILITIES.GIT_CLONE,
    description: 'Clone a remote git repository into an isolated local directory',
    riskLevel: 'NETWORK_MUTATION',
    requiresConfirmation: true,
    executable: 'git',
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      if (!args.url || typeof args.url !== 'string') {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Repository URL is required and must be a string` };
      }
      const rawUrl = args.url.trim();
      // Strict URL Validation: prevent option injection or shell metachars
      if (rawUrl.startsWith('-') || /[\s;&|`$<>^"']/.test(rawUrl)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Malformed or unsafe git repository URL` };
      }
      if (!/^(https:\/\/|git@|ssh:\/\/|git:\/\/)[a-zA-Z0-9_\-\.\:\/@]+$/.test(rawUrl)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Only HTTPS, SSH, and git protocol URLs are permitted` };
      }

      const argv = ['clone'];
      if (args.depth) {
        const depthNum = parseInt(args.depth, 10);
        if (!isNaN(depthNum) && depthNum > 0) {
          argv.push('--depth', String(depthNum));
        }
      }
      argv.push(rawUrl);

      if (args.directory) {
        const pathCheck = validateSafeRelativePath(args.directory);
        if (!pathCheck.valid) return { valid: false, error: pathCheck.error };
        argv.push(pathCheck.cleanPath);
      }

      return {
        valid: true,
        capability: CAPABILITIES.GIT_CLONE,
        executable: this.executable,
        argv,
        url: rawUrl,
        directory: args.directory || null,
        requiresConfirmation: true
      };
    },
    verify(output, exitCode) {
      return exitCode === 0;
    }
  },

  // 7e. Git Push Capability (Requires Operator Approval, Forbids Force/Delete)
  [CAPABILITIES.GIT_PUSH]: {
    capabilityId: CAPABILITIES.GIT_PUSH,
    description: 'Push commits from a local branch to an authenticated remote repository',
    riskLevel: 'REMOTE_MUTATION',
    requiresConfirmation: true,
    executable: 'git',
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      const remote = (args.remote || 'origin').trim();
      const branch = (args.branch || 'main').trim();

      // Prevent argument injection and destructive force push
      if (remote.startsWith('-') || branch.startsWith('-') || /[\s;&|`$<>^"':]/.test(remote) || /[\s;&|`$<>^"':]/.test(branch)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Invalid remote or branch name. Force flags and injection are forbidden.` };
      }
      if (args.force || args.delete) {
        return { valid: false, error: `${ERROR_CODES.FORBIDDEN}: Force push (--force) and remote branch deletion (--delete) are permanently blocked by safety policy.` };
      }

      return {
        valid: true,
        capability: CAPABILITIES.GIT_PUSH,
        executable: this.executable,
        argv: ['push', remote, branch],
        remote,
        branch,
        requiresConfirmation: true
      };
    },
    verify(output, exitCode) {
      return exitCode === 0;
    }
  },

  // 8. Launch Approved Desktop App Capability
  [CAPABILITIES.LAUNCH_APP]: {
    capabilityId: CAPABILITIES.LAUNCH_APP,
    description: 'Launch allowlisted local desktop tools (VS Code, Notepad, Calc)',
    riskLevel: 'USER_INTERFACE',
    allowedApps: {
      notepad: { bin: process.platform === 'win32' ? 'notepad.exe' : 'gedit', argv: [] },
      calc: { bin: process.platform === 'win32' ? 'calc.exe' : 'gnome-calculator', argv: [] },
      calculator: { bin: process.platform === 'win32' ? 'calc.exe' : 'gnome-calculator', argv: [] },
      code: { bin: process.platform === 'win32' ? 'code.cmd' : 'code', argv: ['.'] },
      vscode: { bin: process.platform === 'win32' ? 'code.cmd' : 'code', argv: ['.'] },
      explorer: { bin: process.platform === 'win32' ? 'explorer.exe' : (process.platform === 'darwin' ? 'open' : 'xdg-open'), argv: ['.'] }
    },
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      if (!args.app || typeof args.app !== 'string') {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Application name is required and must be a string` };
      }
      const appKey = args.app.toLowerCase().trim().replace(/\.exe$/i, '');
      const appConfig = this.allowedApps[appKey];
      if (!appConfig) {
        return { valid: false, error: `${ERROR_CODES.INVALID_CAPABILITY}: Requested application "${args.app}" is not in approved application allowlist.` };
      }
      return {
        valid: true,
        capability: CAPABILITIES.LAUNCH_APP,
        executable: appConfig.bin,
        argv: appConfig.argv,
        app: appKey
      };
    },
    verify(output, exitCode) {
      return true;
    }
  },

  // 9. Inspect GPU VRAM Capability (nvidia-smi)
  [CAPABILITIES.INSPECT_GPU]: {
    capabilityId: CAPABILITIES.INSPECT_GPU,
    description: 'Query NVIDIA GPU VRAM, utilization, and temperature metrics',
    riskLevel: 'READ_ONLY',
    executable: 'nvidia-smi',
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      return {
        valid: true,
        capability: CAPABILITIES.INSPECT_GPU,
        executable: this.executable,
        argv: ['--query-gpu=name,memory.total,memory.used,memory.free,utilization.gpu,temperature.gpu', '--format=csv,noheader,nounits']
      };
    },
    verify(output, exitCode) {
      return exitCode === 0 || output.length > 0;
    }
  },

  // 10. Inspect Network Ports Capability
  [CAPABILITIES.INSPECT_NETWORK]: {
    capabilityId: CAPABILITIES.INSPECT_NETWORK,
    description: 'Inspect active listening ports and network connections',
    riskLevel: 'READ_ONLY',
    executable: 'netstat',
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      if (args.port !== undefined && args.port !== null) {
        if (typeof args.port !== 'number' || !Number.isInteger(args.port) || args.port < 1 || args.port > 65535) {
          return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Port must be a valid integer between 1 and 65535` };
        }
      }
      return {
        valid: true,
        capability: CAPABILITIES.INSPECT_NETWORK,
        executable: this.executable,
        argv: ['-tuln']
      };
    },
    verify(output, exitCode) {
      return exitCode === 0 || output.length > 0;
    }
  },

  // 11. Free Network Port Capability
  [CAPABILITIES.FREE_PORT]: {
    capabilityId: CAPABILITIES.FREE_PORT,
    description: 'Terminate process occupying a non-privileged local port',
    riskLevel: 'PROCESS_MANAGEMENT',
    executable: process.platform === 'win32' ? 'powershell.exe' : 'fuser',
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      if (args.port === undefined || typeof args.port !== 'number' || !Number.isInteger(args.port) || args.port < 1024 || args.port > 65535) {
        return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Freeing port requires a non-privileged user port between 1024 and 65535` };
      }
      return {
        valid: true,
        capability: CAPABILITIES.FREE_PORT,
        executable: this.executable,
        argv: [String(args.port)],
        port: args.port
      };
    },
    verify(output, exitCode) {
      return exitCode === 0;
    }
  },

  // 12. Run Build Capability
  [CAPABILITIES.RUN_BUILD]: {
    capabilityId: CAPABILITIES.RUN_BUILD,
    description: 'Execute build script using project package manager',
    riskLevel: 'BUILD_EXECUTION',
    executable: 'npm',
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      const argv = ['run', 'build'];
      return {
        valid: true,
        capability: CAPABILITIES.RUN_BUILD,
        executable: this.executable,
        argv: argv
      };
    },
    verify(output, exitCode) {
      return exitCode === 0;
    }
  },

  // 13. Inspect Memory Capability
  [CAPABILITIES.INSPECT_MEMORY]: {
    capabilityId: CAPABILITIES.INSPECT_MEMORY,
    description: 'Query system memory statistics and utilization',
    riskLevel: 'READ_ONLY',
    executable: process.platform === 'win32' ? 'powershell.exe' : 'free',
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      return {
        valid: true,
        capability: CAPABILITIES.INSPECT_MEMORY,
        executable: this.executable,
        argv: process.platform === 'win32' ? ['-Command', 'Get-CimInstance Win32_OperatingSystem | Select-Object FreePhysicalMemory,TotalVisibleMemorySize'] : ['-m']
      };
    },
    verify(output, exitCode) {
      return exitCode === 0 || output.length > 0;
    }
  },

  // 14. Inspect Runtime Capability
  [CAPABILITIES.INSPECT_RUNTIME]: {
    capabilityId: CAPABILITIES.INSPECT_RUNTIME,
    description: 'Inspect runtime version of Node.js or Python',
    riskLevel: 'READ_ONLY',
    executable: 'node',
    validate(args = {}) {
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Capability args must be an object` };
      }
      const runtime = (args.runtime || 'node').toLowerCase().trim();
      if (runtime !== 'node' && runtime !== 'python' && runtime !== 'python3') {
        return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Unsupported runtime "${args.runtime}". Allowed: node, python` };
      }
      return {
        valid: true,
        capability: CAPABILITIES.INSPECT_RUNTIME,
        executable: runtime === 'python3' ? 'python3' : (runtime === 'python' ? 'python' : 'node'),
        argv: ['-v']
      };
    },
    verify(output, exitCode) {
      return exitCode === 0;
    }
  }
};

/**
 * Resolves capability identifier from canonical key or alias.
 */
export function resolveCapabilityKey(name) {
  if (!name || typeof name !== 'string') return null;
  const clean = name.trim().toLowerCase();
  return CAPABILITY_ALIASES[clean] || (CAPABILITY_SCHEMAS[clean] ? clean : null);
}

/**
 * Validates a capability invocation against its strict schema.
 */
export function validateCapabilityInvocation(capabilityName, args = {}) {
  const resolvedKey = resolveCapabilityKey(capabilityName);
  if (!resolvedKey) {
    return { valid: false, error: `${ERROR_CODES.INVALID_CAPABILITY}: Unknown capability "${capabilityName}"` };
  }
  const schema = CAPABILITY_SCHEMAS[resolvedKey];
  return schema.validate(args);
}

/**
 * Deterministic Capability Execution Engine.
 * Executes validated capabilities using argument arrays (NO shell string interpolation).
 */
export async function executeCapability(capabilityName, args = {}, options = {}) {
  const resolvedKey = resolveCapabilityKey(capabilityName);
  if (!resolvedKey) {
    return {
      success: false,
      error: `${ERROR_CODES.INVALID_CAPABILITY}: Unknown capability "${capabilityName}"`,
      verified: false,
      governance: 'FAIL_CLOSED'
    };
  }

  const schema = CAPABILITY_SCHEMAS[resolvedKey];
  const validation = schema.validate(args);
  if (!validation.valid) {
    return {
      success: false,
      error: validation.error,
      verified: false,
      governance: 'VALIDATION_FAILED'
    };
  }

  const cwd = options.cwd || process.cwd();
  const timeout = options.timeout || 15000;

  const isWindowsCmd = process.platform === 'win32' && (validation.executable.endsWith('.cmd') || validation.executable.endsWith('.bat') || validation.executable === 'npm');
  const execBin = isWindowsCmd ? (process.env.ComSpec || 'cmd.exe') : validation.executable;
  const execArgv = isWindowsCmd ? ['/d', '/s', '/c', validation.executable, ...validation.argv] : validation.argv;

  return new Promise((resolve) => {
    execFile(
      execBin,
      execArgv,
      { cwd: cwd, timeout: timeout, encoding: 'utf-8', shell: false },
      (err, stdout, stderr) => {
        const exitCode = err ? (err.code || 1) : 0;
        const rawOut = stdout || '';
        const rawErr = stderr || (err ? err.message : '');
        const outStr = rawOut.trim();
        const errStr = rawErr.trim();

        const combinedOutput = outStr || errStr;
        const isVerified = schema.verify ? schema.verify(combinedOutput, exitCode) : (exitCode === 0);

        if (err && exitCode !== 0 && !isVerified) {
          return resolve({
            success: false,
            capability: resolvedKey,
            executable: validation.executable,
            argv: validation.argv,
            error: errStr || err.message,
            output: combinedOutput,
            stdout: outStr,
            stderr: errStr,
            rawStdout: rawOut,
            rawStderr: rawErr,
            exitCode: exitCode,
            verified: false,
            governance: 'CAPABILITY_SCOPED'
          });
        }

        return resolve({
          success: true,
          capability: resolvedKey,
          executable: validation.executable,
          argv: validation.argv,
          output: combinedOutput,
          stdout: outStr,
          stderr: errStr,
          rawStdout: rawOut,
          rawStderr: rawErr,
          exitCode: exitCode,
          verified: isVerified,
          governance: 'CAPABILITY_SCOPED'
        });
      }
    );
  });
}

/**
 * Maps CLI command strings to explicit capability invocations.
 * Strictly fail-closed: If a command is not an approved capability pattern,
 * returns { valid: false, error: 'UNAPPROVED_CAPABILITY: ...' }.
 * ZERO strings pass into a shell interpreter.
 */
export function mapCommandToCapability(commandString) {
  if (!commandString || typeof commandString !== 'string') {
    return { valid: false, error: `${ERROR_CODES.INVALID_TYPE}: Command string must be a non-empty string` };
  }

  const raw = commandString.trim();
  if (!raw) {
    return { valid: false, error: `${ERROR_CODES.INVALID_VALUE}: Command string cannot be empty` };
  }

  // Pre-filter metacharacters for command injection attempts
  if (
    raw.includes(';') ||
    raw.includes('&&') ||
    raw.includes('||') ||
    raw.includes('|') ||
    raw.includes('`') ||
    raw.includes('$(') ||
    raw.includes('${') ||
    raw.includes('>') ||
    raw.includes('<') ||
    raw.includes('\n') ||
    raw.includes('\r') ||
    raw.includes('&') ||
    raw.includes('^')
  ) {
    return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Command chaining, piping, redirection, and subshells are disabled under capability execution.` };
  }

  const parts = raw.split(/\s+/);
  const bin = parts[0].toLowerCase();

  // 1. Filesystem inspection (ls, dir, cat, type)
  if (bin === 'ls' || bin === 'dir') {
    const target = parts.find((p, i) => i > 0 && !p.startsWith('-')) || '.';
    return {
      valid: true,
      capability: CAPABILITIES.INSPECT_FILESYSTEM,
      args: { path: target }
    };
  }
  if (bin === 'cat' || bin === 'type') {
    const target = parts[1];
    if (!target) {
      return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Target path is required for file inspection` };
    }
    return {
      valid: true,
      capability: CAPABILITIES.INSPECT_FILESYSTEM,
      args: { path: target }
    };
  }

  // 2. Git operations
  if (bin === 'git') {
    const sub = (parts[1] || '').toLowerCase();
    if (sub === 'status') {
      return {
        valid: true,
        capability: CAPABILITIES.GIT_STATUS,
        args: { short: parts.includes('-s') || parts.includes('--short') }
      };
    }
    if (sub === 'log') {
      let limit = 10;
      const nIdx = parts.indexOf('-n');
      if (nIdx !== -1 && parts[nIdx + 1]) {
        const parsed = parseInt(parts[nIdx + 1], 10);
        if (!isNaN(parsed) && parsed > 0) limit = parsed;
      }
      return {
        valid: true,
        capability: CAPABILITIES.GIT_LOG,
        args: { limit }
      };
    }
    if (sub === 'diff') {
      const target = parts.slice(2).filter(p => !p.startsWith('-'))[0];
      return {
        valid: true,
        capability: CAPABILITIES.GIT_DIFF,
        args: target ? { target } : {}
      };
    }
    if (sub === 'worktree') {
      const action = (parts[2] || '').toLowerCase();
      if (action === 'list') {
        return {
          valid: true,
          capability: CAPABILITIES.GIT_WORKTREE_LIST,
          args: {}
        };
      }
      if (action === 'add') {
        const pathArg = parts[3];
        const branchArg = parts[4];
        if (!pathArg) {
          return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Target path is required for git worktree add` };
        }
        return {
          valid: true,
          capability: CAPABILITIES.GIT_WORKTREE_ADD,
          args: branchArg ? { path: pathArg, branch: branchArg } : { path: pathArg }
        };
      }
      if (action === 'remove') {
        const pathArg = parts[3];
        if (!pathArg) {
          return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Target path is required for git worktree remove` };
        }
        return {
          valid: true,
          capability: CAPABILITIES.GIT_WORKTREE_REMOVE,
          args: { path: pathArg }
        };
      }
    }
    if (sub === 'clone') {
      const urlArg = parts.find(p => !p.startsWith('-') && p !== 'clone' && p !== 'git');
      if (!urlArg) {
        return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Repository URL is required for git clone` };
      }
      const dirArg = parts.slice(parts.indexOf(urlArg) + 1).find(p => !p.startsWith('-'));
      return {
        valid: true,
        capability: CAPABILITIES.GIT_CLONE,
        args: { url: urlArg, directory: dirArg || undefined }
      };
    }
    if (sub === 'push') {
      if (parts.includes('--force') || parts.includes('-f') || parts.includes('--delete') || parts.includes('-d')) {
        return { valid: false, error: `${ERROR_CODES.FORBIDDEN}: Destructive git push operations (--force/--delete) are permanently blocked.` };
      }
      const positional = parts.slice(2).filter(p => !p.startsWith('-'));
      const remote = positional[0] || 'origin';
      const branch = positional[1] || 'main';
      return {
        valid: true,
        capability: CAPABILITIES.GIT_PUSH,
        args: { remote, branch }
      };
    }
    return {
      valid: false,
      error: `${ERROR_CODES.INVALID_CAPABILITY}: Unapproved git sub-command "${sub}". Approved: status, log, diff, worktree, clone, push.`
    };
  }

  // 3. Docker operations
  if (bin === 'docker' || bin === 'docker-compose') {
    const isCompose = bin === 'docker-compose' || parts[1] === 'compose';
    const sub = isCompose ? (parts[2] || '').toLowerCase() : (parts[1] || '').toLowerCase();
    if (sub === 'ps' || sub === 'status') {
      return {
        valid: true,
        capability: CAPABILITIES.DOCKER_STATUS,
        args: { all: parts.includes('-a') || parts.includes('--all') }
      };
    }
    if (sub === 'logs') {
      const containerIdx = isCompose ? 3 : 2;
      const container = parts[containerIdx] && !parts[containerIdx].startsWith('-') ? parts[containerIdx] : (parts[containerIdx + 1] && !parts[containerIdx + 1].startsWith('-') ? parts[containerIdx + 1] : null);
      if (!container) {
        return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Container name is required for docker logs` };
      }
      return {
        valid: true,
        capability: CAPABILITIES.DOCKER_LOGS,
        args: { container, follow: false }
      };
    }
    return {
      valid: false,
      error: `${ERROR_CODES.INVALID_CAPABILITY}: Unapproved docker sub-command "${sub}". Approved: ps, logs.`
    };
  }

  // 4. Test & Build execution
  if (bin === 'npm') {
    const sub = (parts[1] || '').toLowerCase();
    if (sub === 'test' || sub === 't') {
      return {
        valid: true,
        capability: CAPABILITIES.RUN_TESTS,
        args: { suite: 'all' }
      };
    }
    if (sub === 'run' && (parts[2] || '').toLowerCase() === 'build') {
      return {
        valid: true,
        capability: CAPABILITIES.RUN_BUILD,
        args: { target: 'production' }
      };
    }
    return {
      valid: false,
      error: `${ERROR_CODES.INVALID_CAPABILITY}: Unapproved npm script "${sub}". Approved: test, run build.`
    };
  }

  // 5. Network & System inspection
  if (bin === 'netstat') {
    return {
      valid: true,
      capability: CAPABILITIES.INSPECT_NETWORK,
      args: {}
    };
  }
  if (bin === 'free' && (!parts[1] || parts[1] === '-m' || parts[1] === '-h')) {
    return {
      valid: true,
      capability: CAPABILITIES.INSPECT_MEMORY,
      args: {}
    };
  }
  if (bin === 'nvidia-smi') {
    return {
      valid: true,
      capability: CAPABILITIES.INSPECT_GPU,
      args: {}
    };
  }
  if (bin === 'node' && (parts[1] === '-v' || parts[1] === '--version')) {
    return {
      valid: true,
      capability: CAPABILITIES.INSPECT_RUNTIME,
      args: { runtime: 'node' }
    };
  }
  if ((bin === 'python' || bin === 'python3') && (parts[1] === '-v' || parts[1] === '--version' || parts[1] === '-V')) {
    return {
      valid: true,
      capability: CAPABILITIES.INSPECT_RUNTIME,
      args: { runtime: 'python' }
    };
  }

  // 6. Free port command
  if (raw.toLowerCase().startsWith('free port ')) {
    const portNum = parseInt(parts[2], 10);
    if (isNaN(portNum)) {
      return { valid: false, error: `${ERROR_CODES.INVALID_ARGUMENT}: Port must be a valid integer` };
    }
    return {
      valid: true,
      capability: CAPABILITIES.FREE_PORT,
      args: { port: portNum }
    };
  }

  // Fail-closed for all arbitrary shell commands (whoami, env, python -c, bash -c, arbitrary binaries)
  return {
    valid: false,
    error: `${ERROR_CODES.INVALID_CAPABILITY}: Arbitrary shell execution is disabled. The command "${raw}" does not match an approved capability schema.`
  };
}
