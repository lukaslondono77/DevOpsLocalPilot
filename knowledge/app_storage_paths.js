/**
 * DevOpsLocalPilot — Centralized Application Storage & Data Isolation
 * 
 * Commercial Invariants:
 * 1. Customer repositories remain 100% untouched & pristine (read-only for RAG/analysis).
 * 2. All indices, memories, audit logs, and configs are isolated in platform-native AppData:
 *    - Electron Desktop: app.getPath("userData")
 *    - Headless / Docker: DEVOPSLOCALPILOT_DATA_DIR || ~/.devopslocalpilot
 * 3. Workspace RAG indexes are keyed by deterministic SHA-256 / base64 path hashes.
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';

let customUserDataDir = null;

/**
 * Configure explicit user data directory (e.g. from Electron app.getPath("userData")).
 */
export function setUserDataDir(customPath) {
  if (customPath && typeof customPath === 'string') {
    customUserDataDir = path.resolve(customPath);
  }
}

/**
 * Resolve the active OS user data directory.
 */
export function getAppDataDir() {
  if (customUserDataDir) {
    return customUserDataDir;
  }

  if (process.env.DEVOPSLOCALPILOT_DATA_DIR) {
    return path.resolve(process.env.DEVOPSLOCALPILOT_DATA_DIR);
  }

  // Fallback platform-native locations for headless / CLI mode
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, 'DevOpsLocalPilot');
  } else if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'DevOpsLocalPilot');
  } else {
    // Linux / Unix / Docker
    const xdgConfig = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
    return path.join(xdgConfig, 'devopslocalpilot');
  }
}

/**
 * Initialize all required isolated application subdirectories.
 */
export function ensureAppStorageInitialized() {
  const root = getAppDataDir();
  const dirs = {
    root: root,
    indexes: path.join(root, 'indexes'),
    audit: path.join(root, 'audit'),
    snapshots: path.join(root, 'snapshots'),
    memory: path.join(root, 'memory'),
    config: path.join(root, 'config.json')
  };

  for (const [key, dirPath] of Object.entries(dirs)) {
    if (key !== 'config' && !fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  }

  return dirs;
}

/**
 * Generate a deterministic isolated index path for any customer workspace path.
 * Format: <USER_DATA>/indexes/<SAFE_NAME>_<HASH8>.index.json
 */
export function getWorkspaceIndexPath(workspacePath) {
  const dirs = ensureAppStorageInitialized();
  const normalized = path.resolve(workspacePath || process.cwd()).toLowerCase();
  const hash = crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 8);
  const safeName = path.basename(normalized).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24) || 'workspace';
  
  return path.join(dirs.indexes, `${safeName}_${hash}.index.json`);
}

/**
 * Get path to persistent audit log.
 */
export function getAuditLogPath(logName = 'capability_audit.jsonl') {
  const dirs = ensureAppStorageInitialized();
  return path.join(dirs.audit, logName);
}
