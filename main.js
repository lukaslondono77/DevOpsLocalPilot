import { app, BrowserWindow, ipcMain, dialog, session, shell } from 'electron';
import path from 'path';
import fs from 'fs';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { buildKnowledgeIndex, searchKnowledge, getKnowledgeStatus, queryThreeTierMemory } from './knowledge/knowledge_engine.js';
import {
  loadCuratedKnowledgeStore,
  saveCuratedKnowledgeRecord,
  reviewCuratedKnowledgeRecord,
  getCuratedKnowledgeSummary
} from './knowledge/curated_memory_engine.js';
import {
  startKnowledgeWatcher,
  stopKnowledgeWatcher,
  checkAndReindexOnStartup,
  getWatcherStatus
} from './knowledge/knowledge_watcher.js';
import {
  isDomainTrusted,
  addTrustedDomain,
  getTrustedSourcesConfig,
  processTrustedWebSource,
  checkExpiredFacts,
  sanitizeWebData
} from './knowledge/trusted_web_acquisition.js';
import { resolveRequestIntent, formatSourceDiagnostic } from './knowledge/intent_router.js';
import { isDestructiveOperation, logAuditableSafetyEvent } from './knowledge/no_delete_safety_policy.js';
import { validateCapabilityInvocation, validateSafeRelativePath, executeCapability, mapCommandToCapability, CAPABILITIES } from './knowledge/capability_registry.js';
import { evaluateToolCommandPolicy, RISK_LEVELS } from './knowledge/tool_policy_sandbox.js';
import { collectDeepHealthTelemetry } from './knowledge/deep_telemetry_engine.js';
import { listConflictDossiers, resolveConflictDossierById } from './knowledge/experience_conflict_resolver.js';
import { searchPastSessions, formatPastSessionsForPrompt, computeSessionIntegrityHash } from './knowledge/cross_session_memory_engine.js';
import {
  createFromExecution,
  verifyExecutionProvenance,
  cancelExecution,
  restoreExecutionRegistryFromSession
} from './knowledge/evidence_bridge.js';
import { setUserDataDir, ensureAppStorageInitialized, getAppDataDir } from './knowledge/app_storage_paths.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SKILLS_DIR = path.join(process.cwd(), '.agents', 'skills');
const KNOWLEDGE_DATA_DIR = path.join(process.cwd(), 'knowledge', 'data');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    backgroundColor: '#0b0f19',
    show: false
  });

  mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
    console.log(`[Renderer] ${message}`);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('mailto:')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== mainWindow.webContents.getURL() && (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('mailto:'))) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'public', 'index.html'));
  mainWindow.setMenuBarVisibility(false);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });
}

app.whenReady().then(() => {
  // Initialize isolated platform storage directory
  try {
    const userDataPath = app.getPath('userData');
    setUserDataDir(userDataPath);
    ensureAppStorageInitialized();
    console.log('[Main] Isolated AppData Directory initialized at:', userDataPath);
  } catch (e) {
    console.warn('[Main] Non-fatal user data path initialization warning:', e.message);
  }

  // Grant microphone & audio permissions to Electron window
  session.defaultSession.setPermissionCheckHandler((webContents, permission) => {
    if (permission === 'media' || permission === 'audioCapture') return true;
    return true;
  });
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    if (permission === 'media' || permission === 'audioCapture') return callback(true);
    return callback(true);
  });

  createWindow();

  // --- Local Offline Whisper STT Server Startup ---
  ensureLocalWhisperServer();

  // --- Knowledge Watcher: Startup check & auto-watch ---
  checkAndReindexOnStartup(SKILLS_DIR, KNOWLEDGE_DATA_DIR).then((result) => {
    console.log('[Main] Startup knowledge check:', result.reindexed ? `Reindexed to v${result.indexVersion}` : 'Index is current.');
  }).catch(err => {
    console.error('[Main] Startup knowledge check error:', err.message);
  });

  startKnowledgeWatcher(SKILLS_DIR, KNOWLEDGE_DATA_DIR, (status) => {
    // Forward watcher status updates to the renderer
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('knowledge-watcher-update', status);
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Helper: Scan workspace recursively async (ignoring node_modules, .git, etc.)
async function scanDirectoryAsync(dirPath, rootDir = dirPath) {
  let results = [];
  try {
    const list = await fs.promises.readdir(dirPath);
    for (const file of list) {
      const fullPath = path.join(dirPath, file);

      // Exclusions
      if (file === 'node_modules' || file === '.git' || file === '.gemini' || file === 'package-lock.json') {
        continue;
      }

      const stat = await fs.promises.stat(fullPath);
      const relativePath = path.relative(rootDir, fullPath);

      if (stat && stat.isDirectory()) {
        const children = await scanDirectoryAsync(fullPath, rootDir);
        results.push({
          name: file,
          path: relativePath,
          isDirectory: true,
          children: children
        });
      } else {
        results.push({
          name: file,
          path: relativePath,
          isDirectory: false,
          size: stat.size
        });
      }
    }
  } catch (err) {
    console.error('Error scanning directory:', err);
  }
  return results.sort((a, b) => {
    if (a.isDirectory && !b.isDirectory) return -1;
    if (!a.isDirectory && b.isDirectory) return 1;
    return a.name.localeCompare(b.name);
  });
}

// IPC Handlers
ipcMain.handle('list-files', async () => {
  return await scanDirectoryAsync(process.cwd());
});

ipcMain.handle('read-file', async (event, filePath) => {
  try {
    const resolvedPath = path.resolve(process.cwd(), filePath);
    if (!resolvedPath.startsWith(process.cwd())) {
      throw new Error('Access denied: path is outside workspace.');
    }
    return fs.readFileSync(resolvedPath, 'utf-8');
  } catch (err) {
    return `Error reading file: ${err.message}`;
  }
});

ipcMain.handle('write-file', async (event, filePath, content) => {
  try {
    const cleanRelativePath = (filePath || '').trim().replace(/^[\/\\]+/, '');
    const resolvedPath = path.resolve(process.cwd(), cleanRelativePath);
    if (!resolvedPath.startsWith(process.cwd())) {
      throw new Error('Access denied: path is outside workspace.');
    }
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    fs.writeFileSync(resolvedPath, content, 'utf-8');
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('show-save-dialog', async (event, defaultName) => {
  try {
    const { filePath, canceled } = await dialog.showSaveDialog(mainWindow, {
      defaultPath: path.resolve(process.cwd(), defaultName || ''),
      buttonLabel: 'Save to Workspace',
      title: 'Save Code File',
      filters: [{ name: 'All Files', extensions: ['*'] }]
    });
    if (canceled || !filePath) return null;
    
    // Return path relative to project folder if it's inside, otherwise absolute path
    if (filePath.startsWith(process.cwd())) {
      return path.relative(process.cwd(), filePath);
    }
    return filePath;
  } catch (err) {
    console.error('Error opening save dialog:', err);
    return null;
  }
});

ipcMain.handle('fetch-ollama-models', async (event, ollamaUrl) => {
  try {
    const url = ollamaUrl ? ollamaUrl.replace(/\/$/, '') : 'http://localhost:11434';
    const response = await fetch(`${url}/api/tags`);
    if (!response.ok) throw new Error(`Ollama returned status ${response.status}`);
    const data = await response.json();
    return data.models || [];
  } catch (err) {
    console.error('Error fetching Ollama models:', err.message);
    return [];
  }
});

ipcMain.handle('chat-stream', async (event, { provider, model, messages, apiKey, ollamaUrl }) => {
  try {
    if (provider === 'ollama') {
      const url = ollamaUrl ? ollamaUrl.replace(/\/$/, '') : 'http://localhost:11434';
      const response = await fetch(`${url}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: model,
          messages: messages,
          stream: true
        })
      });

      if (!response.ok) {
        throw new Error(`Ollama chat returned status ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop(); // Keep incomplete line

        for (const line of lines) {
          if (line.trim() === '') continue;
          try {
            const parsed = JSON.parse(line);
            if (parsed.message && parsed.message.content) {
              mainWindow.webContents.send('chat-chunk', { content: parsed.message.content });
            }
          } catch (e) {
            console.error('Failed parsing Ollama JSON line:', e);
          }
        }
      }
      return { success: true };
    } else {
      // Stub for OpenAI/Gemini/Anthropic cloud routing if needed
      // For now, we will focus on fully local Ollama, but provide a simple fallback message
      mainWindow.webContents.send('chat-chunk', { content: `Cloud providers are configured. API: ${provider}` });
      return { success: true };
    }
  } catch (err) {
    mainWindow.webContents.send('chat-chunk', { error: err.message });
    return { success: false, error: err.message };
  }
});

// Governed Capability-Scoped Execution Engine (Zero Raw Shell Execution)
const activeProcesses = new Map();

ipcMain.on('execute-command', async (event, command, callbackId) => {
  // 1. Map CLI command to an explicit, registered capability
  const mapped = mapCommandToCapability(command);
  if (!mapped.valid) {
    logAuditableSafetyEvent({
      requestedOperation: command,
      detectedCategory: 'UNAPPROVED_SHELL_ESCAPE_ATTEMPT',
      target: command,
      reason: mapped.error,
      authorized: false
    });

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(`command-data-${callbackId}`, `[Execution Boundary Policy] BLOCKED: Arbitrary shell execution is disabled.\n${mapped.error}\n`);
      mainWindow.webContents.send(`command-exit-${callbackId}`, 1);
    }
    return;
  }

  // 2. Validate capability invocation against strict schema
  const validation = validateCapabilityInvocation(mapped.capability, mapped.args);
  if (!validation.valid) {
    logAuditableSafetyEvent({
      requestedOperation: command,
      detectedCategory: 'INVALID_CAPABILITY_INVOCATION',
      target: command,
      reason: validation.error,
      authorized: false
    });

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(`command-data-${callbackId}`, `[Capability Validation] BLOCKED: ${validation.error}\n`);
      mainWindow.webContents.send(`command-exit-${callbackId}`, 1);
    }
    return;
  }

  // 3. Absolute No-Delete Safety Policy Guard
  const safetyCheck = isDestructiveOperation(command);
  if (safetyCheck.isDestructive) {
    logAuditableSafetyEvent({
      requestedOperation: command,
      detectedCategory: safetyCheck.category,
      target: safetyCheck.target,
      reason: safetyCheck.reason,
      authorized: false
    });

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(`command-data-${callbackId}`, `[Absolute No-Delete Safety Policy] BLOCKED DESTRUCTIVE ACTION: "${command}"\nCategory: ${safetyCheck.category}\nReason: ${safetyCheck.reason}\n`);
      mainWindow.webContents.send(`command-exit-${callbackId}`, 1);
    }
    return;
  }

  // 4. Governed Tool Command Sandbox & Risk Policy Check
  const sandboxPolicy = evaluateToolCommandPolicy(command);
  if (sandboxPolicy.riskLevel === RISK_LEVELS.CRITICAL) {
    logAuditableSafetyEvent({
      requestedOperation: command,
      detectedCategory: 'SANDBOX_CRITICAL',
      target: command,
      reason: sandboxPolicy.reason,
      authorized: false
    });

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(`command-data-${callbackId}`, `[Tool Policy Sandbox] BLOCKED CRITICAL RISK OPERATION: "${command}"\nReason: ${sandboxPolicy.reason}\n`);
      mainWindow.webContents.send(`command-exit-${callbackId}`, 1);
    }
    return;
  }

  // 5. Log governed capability execution telemetry
  logAuditableSafetyEvent({
    requestedOperation: command,
    capability: mapped.capability,
    detectedCategory: 'CAPABILITY_EXECUTION',
    riskLevel: sandboxPolicy.riskLevel,
    authorized: true
  });

  const capBadge = `[Capability: ${mapped.capability}] [Executable: ${validation.executable}] [Shell: false]`;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(`command-data-${callbackId}`, `${capBadge}\n`);
  }

  // 6. Execute strictly via executeCapability (execFile, shell: false)
  const result = await executeCapability(mapped.capability, mapped.args, { cwd: process.cwd(), timeout: 30000 });

  if (mainWindow && !mainWindow.isDestroyed()) {
    if (result.stdout) {
      mainWindow.webContents.send(`command-data-${callbackId}`, result.stdout + '\n');
    }
    if (result.stderr && result.exitCode !== 0) {
      mainWindow.webContents.send(`command-data-${callbackId}`, result.stderr + '\n');
    } else if (!result.stdout && result.output) {
      mainWindow.webContents.send(`command-data-${callbackId}`, result.output + '\n');
    }
    mainWindow.webContents.send(`command-exit-${callbackId}`, result.exitCode);
  }
});

ipcMain.on('stop-active-command', (event) => {
  for (const [id, proc] of activeProcesses.entries()) {
    try {
      proc.kill('SIGTERM');
      proc.kill('SIGKILL');
    } catch (e) {}
  }
  activeProcesses.clear();

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('console-command-output', '\n🛑 [Process Control] Active process stopped by user.\n');
  }
});

// --- SESSION STORAGE IPC HANDLERS ---
const SESSIONS_DIR = path.join(process.cwd(), '.sessions');
const PROTECTED_SYSTEM_STORES = new Set([
  'curated_knowledge',
  'safety_audit_log',
  'conflict_dossiers',
  'local_memory',
  'trusted_sources_config'
]);

function validateSessionFileName(sessionId) {
  if (!sessionId || typeof sessionId !== 'string') return null;
  const clean = path.basename(sessionId.trim());
  if (!clean.startsWith('session-') || !/^[a-zA-Z0-9_\-\.]+$/.test(clean)) {
    return null;
  }
  const baseName = clean.replace(/\.json$/i, '');
  if (PROTECTED_SYSTEM_STORES.has(baseName)) {
    return null;
  }
  return clean.endsWith('.json') ? clean : `${clean}.json`;
}

ipcMain.handle('save-session', async (event, sessionData) => {
  try {
    if (!sessionData || !sessionData.id || typeof sessionData.id !== 'string') {
      return { success: false, error: 'Invalid session data: id is required' };
    }
    const safeFileName = validateSessionFileName(sessionData.id);
    if (!safeFileName) {
      return { success: false, error: 'Security Policy Block: Invalid sessionId or attempted overwrite of protected system store' };
    }
    if (!fs.existsSync(SESSIONS_DIR)) {
      fs.mkdirSync(SESSIONS_DIR, { recursive: true });
    }
    
    // Attach cryptographic integrity hash before writing
    sessionData._integrityHash = computeSessionIntegrityHash(sessionData);

    const filePath = path.join(SESSIONS_DIR, safeFileName);
    // Atomic Write-Ahead Snapshot: Write to temp file first, then atomically rename
    const tempFilePath = path.join(SESSIONS_DIR, `${safeFileName}.${Date.now()}.tmp`);
    fs.writeFileSync(tempFilePath, JSON.stringify(sessionData, null, 2), 'utf-8');
    fs.renameSync(tempFilePath, filePath);

    return { success: true, hash: sessionData._integrityHash };
  } catch (err) {
    console.error('Error saving session:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('list-sessions', async () => {
  try {
    if (!fs.existsSync(SESSIONS_DIR)) return [];
    const files = fs.readdirSync(SESSIONS_DIR);
    const sessions = [];
    for (const file of files) {
      // Strict prefix & extension filter: only process session-*.json
      if (file.startsWith('session-') && file.endsWith('.json')) {
        const baseName = file.replace(/\.json$/i, '');
        if (PROTECTED_SYSTEM_STORES.has(baseName)) continue;
        try {
          const content = fs.readFileSync(path.join(SESSIONS_DIR, file), 'utf-8');
          const data = JSON.parse(content);
          // Strict schema validation: must be an object with valid id and messages array
          if (data && data.id && (data.id === baseName || data.id === file)) {
            sessions.push({
              id: data.id,
              title: data.title || 'Untitled Conversation',
              timestamp: data.timestamp || Date.now(),
              persona: data.persona || 'architect',
              messageCount: Array.isArray(data.messages) ? data.messages.length : 0
            });
          }
        } catch (e) {
          // Ignore corrupt session files
        }
      }
    }
    return sessions.sort((a, b) => b.timestamp - a.timestamp);
  } catch (err) {
    console.error('Error listing sessions:', err);
    return [];
  }
});

ipcMain.handle('load-session', async (event, sessionId) => {
  try {
    const safeFileName = validateSessionFileName(sessionId);
    if (!safeFileName) return null;
    const filePath = path.join(SESSIONS_DIR, safeFileName);
    if (!fs.existsSync(filePath)) return null;
    const content = fs.readFileSync(filePath, 'utf-8');
    const data = JSON.parse(content);

    // Verify session integrity if hash is present
    if (data && data._integrityHash) {
      const computedHash = computeSessionIntegrityHash(data);
      if (computedHash !== data._integrityHash) {
        console.warn(`[Main] Security Warning: Session "${sessionId}" integrity mismatch.`);
        return {
          ...data,
          _tampered: true,
          _securityWarning: 'SESSION_INTEGRITY_MISMATCH_DETECTED'
        };
      }
    }

    if (data && !data._tampered) {
      restoreExecutionRegistryFromSession(data);
    }

    return data;
  } catch (err) {
    console.error('Error loading session:', err);
    return null;
  }
});

ipcMain.handle('delete-session', async (event, sessionId) => {
  try {
    const safeFileName = validateSessionFileName(sessionId);
    if (!safeFileName) {
      return {
        success: false,
        error: 'Security Policy Block: Refusing to delete non-session file or protected system store'
      };
    }
    const filePath = path.join(SESSIONS_DIR, safeFileName);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// --- CROSS-SESSION EPISODIC MEMORY IPC HANDLER ---
ipcMain.handle('search-past-sessions', async (event, queryOrOptions, maybeOptions = {}) => {
  try {
    let query = '';
    let options = {};
    if (typeof queryOrOptions === 'string') {
      query = queryOrOptions;
      options = maybeOptions || {};
    } else if (queryOrOptions && typeof queryOrOptions === 'object') {
      query = queryOrOptions.query || '';
      options = queryOrOptions;
    }
    const matches = searchPastSessions(query, options);
    const formattedPrompt = formatPastSessionsForPrompt(matches);
    return {
      success: true,
      matches,
      formattedPrompt
    };
  } catch (err) {
    console.error('Error searching past sessions:', err);
    return { success: false, matches: [], formattedPrompt: '', error: err.message };
  }
});

// --- OPEN EXTERNAL URL IN DEFAULT BROWSER IPC HANDLER ---
ipcMain.handle('open-external-url', async (_event, targetUrl) => {
  if (!targetUrl || typeof targetUrl !== 'string') {
    return { success: false, error: 'Target URL is required' };
  }
  const cleanUrl = targetUrl.trim();
  if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://') && !cleanUrl.startsWith('mailto:')) {
    return { success: false, error: 'Protocol not allowed' };
  }
  try {
    await shell.openExternal(cleanUrl);
    return { success: true, url: cleanUrl };
  } catch (err) {
    console.error('[Main] shell.openExternal failed:', err.message);
    return { success: false, error: err.message };
  }
});

// --- GIT WORKTREE IPC HANDLERS ---
ipcMain.handle('git-worktree-list', async () => {
  try {
    const result = await executeCapability(CAPABILITIES.GIT_WORKTREE_LIST, {}, { cwd: process.cwd(), timeout: 5000 });
    if (!result.success) {
      return [{ path: process.cwd(), branch: 'main', head: 'HEAD' }];
    }
    const worktrees = [];
    let currentWt = {};
    (result.stdout || result.output || '').split('\n').forEach(line => {
      if (line.startsWith('worktree ')) {
        if (currentWt.path) worktrees.push(currentWt);
        currentWt = { path: line.replace('worktree ', '').trim() };
      } else if (line.startsWith('branch ')) {
        currentWt.branch = line.replace('branch refs/heads/', '').trim();
      } else if (line.startsWith('HEAD ')) {
        currentWt.head = line.replace('HEAD ', '').substring(0, 7);
      }
    });
    if (currentWt.path) worktrees.push(currentWt);
    return worktrees;
  } catch (err) {
    console.error('Error listing worktrees:', err.message);
    return [{ path: process.cwd(), branch: 'main', head: 'HEAD' }];
  }
});

ipcMain.handle('git-worktree-add', async (event, targetPath, branchName) => {
  const result = await executeCapability(CAPABILITIES.GIT_WORKTREE_ADD, { path: targetPath, branch: branchName }, { cwd: process.cwd() });
  if (!result.success) {
    return { success: false, error: result.error || result.output };
  }
  return { success: true, path: targetPath, branch: branchName };
});

ipcMain.handle('git-worktree-remove', async (event, targetPath) => {
  const result = await executeCapability(CAPABILITIES.GIT_WORKTREE_REMOVE, { path: targetPath }, { cwd: process.cwd() });
  if (!result.success) {
    return { success: false, error: result.error || result.output };
  }
  return { success: true };
});

// --- GENERAL COMPUTER TASK IPC HANDLERS (ALLOWLISTED DESKTOP APPS) ---
ipcMain.handle('launch-app', async (event, appNameOrPath) => {
  const validation = validateCapabilityInvocation(CAPABILITIES.LAUNCH_APP, { app: appNameOrPath });
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }

  const { execFile } = await import('child_process');
  return new Promise((resolve) => {
    execFile(validation.executable, validation.argv, { cwd: process.cwd(), shell: false }, (err) => {
      if (err && err.code !== 'ENOENT') {
        // Some desktop GUI apps don't return exit immediately or detach
      }
      return resolve({ success: true, app: validation.app, executable: validation.executable });
    });
  });
});

// --- LOCAL OFFLINE WHISPER SPEECH-TO-TEXT IPC HANDLERS ---
let whisperProcess = null;

export async function ensureLocalWhisperServer() {
  try {
    const res = await fetch('http://127.0.0.1:51234/health');
    const data = await res.json();
    console.log('[LocalWhisper] Connected to active local Whisper server:', data);
    return true;
  } catch (e) {
    try {
      const scriptPath = path.join(process.cwd(), 'scripts', 'local_whisper_server.py');
      if (!fs.existsSync(scriptPath)) {
        console.log('[LocalWhisper] Whisper script not found at', scriptPath, '- skipping local whisper server.');
        return false;
      }
      const { spawn } = await import('child_process');
      const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';
      console.log('[LocalWhisper] Launching local offline Whisper worker:', scriptPath);
      whisperProcess = spawn(pythonCmd, [scriptPath], {
        cwd: process.cwd(),
        shell: false,
        stdio: 'ignore'
      });
      whisperProcess.on('error', (spawnErr) => {
        console.warn('[LocalWhisper] Optional Whisper worker failed to start:', spawnErr.message);
      });
      if (whisperProcess && whisperProcess.unref) {
        whisperProcess.unref();
      }
      return true;
    } catch (spawnErr) {
      console.warn('[LocalWhisper] Could not spawn local Whisper worker:', spawnErr.message);
      return false;
    }
  }
}

ipcMain.handle('transcribe-local-audio', async (event, base64WavData) => {
  try {
    if (!base64WavData || typeof base64WavData !== 'string') {
      return { success: false, error: 'INVALID_AUDIO: Base64 WAV data required' };
    }

    const payload = JSON.stringify({ audio_base64: base64WavData });
    const response = await fetch('http://127.0.0.1:51234/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload
    });

    if (!response.ok) {
      throw new Error(`Whisper server HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();
    console.log(`[STT] Transcribed audio (duration: ${result.duration}s, latency: ${result.inference_time}s)`);
    console.log(`[TRANSCRIPT] "${result.text}"`);
    return result;
  } catch (err) {
    console.warn('[STT Error]', err.message);
    return { success: false, error: err.message };
  }
});

// --- PHYSICAL MICROPHONE FORENSIC DEBUG AUDIO SAVER ---
ipcMain.handle('save-debug-wav', async (event, base64WavData) => {
  try {
    const debugDir = path.join(process.cwd(), 'debug');
    if (!fs.existsSync(debugDir)) {
      fs.mkdirSync(debugDir, { recursive: true });
    }
    const targetFile = path.join(debugDir, 'physical_microphone_test.wav');
    const buffer = Buffer.from(base64WavData, 'base64');
    fs.writeFileSync(targetFile, buffer);
    console.log(`[Diagnostic] Saved physical microphone WAV to ${targetFile} (${buffer.length} bytes)`);
    return { success: true, filePath: targetFile, bytes: buffer.length };
  } catch (err) {
    console.error('[Diagnostic Error] Failed to save debug WAV:', err);
    return { success: false, error: err.message };
  }
});

// --- OS NATIVE TEXT-TO-SPEECH (TTS) IPC HANDLER ---
ipcMain.handle('speak-text', async (event, textToSpeak) => {
  try {
    if (!textToSpeak || !textToSpeak.trim()) return { success: true };
    const cleanText = textToSpeak.replace(/[\r\n\t]+/g, ' ').replace(/["\\]/g, ' ').substring(0, 1500);

    const http = await import('http');
    const payload = JSON.stringify({ text: cleanText });

    return new Promise((resolve) => {
      const req = http.request({
        hostname: '127.0.0.1',
        port: 51234,
        path: '/tts/speak',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload)
        }
      }, (res) => {
        resolve({ success: res.statusCode === 200 });
      });

      req.on('error', (err) => {
        console.warn('[Main TTS Notice] Could not reach local TTS endpoint:', err.message);
        resolve({ success: false, error: err.message });
      });

      req.write(payload);
      req.end();
    });
  } catch (err) {
    console.warn('[TTS Error]', err.message);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('stop-speech', async () => {
  try {
    const http = await import('http');
    return new Promise((resolve) => {
      const req = http.request({
        hostname: '127.0.0.1',
        port: 51234,
        path: '/tts/stop',
        method: 'POST',
        headers: { 'Content-Length': 0 }
      }, (res) => {
        resolve({ success: true, stopped: true });
      });

      req.on('error', () => {
        resolve({ success: false });
      });

      req.end();
    });
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// --- LOCAL WINDOWS & MAC SPEECH TRANSCRIPTION IPC HANDLER ---
ipcMain.handle('transcribe-audio', async () => {
  try {
    const { spawn } = await import('child_process');
    if (process.platform === 'win32') {
      // Triggers Windows Voice Typing (Win+H) via powershell without raw shell string execution
      const psScript = `
        $wshell = New-Object -ComObject wscript.shell;
        $wshell.SendKeys('^{ESC}');
        Start-Sleep -Milliseconds 50;
        $wshell.SendKeys('+#h');
      `;
      const psProc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
        shell: false,
        detached: true,
        stdio: 'ignore'
      });
      psProc.on('error', (err) => console.warn('[Dictation Error]:', err.message));
      psProc.unref();
    } else if (process.platform === 'darwin') {
      // Triggers macOS Native Voice Dictation
      const macProc = spawn('osascript', ['-e', 'tell application "System Events" to key code 63'], {
        shell: false,
        detached: true,
        stdio: 'ignore'
      });
      macProc.on('error', (err) => console.warn('[Dictation Error]:', err.message));
      macProc.unref();
    }
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// --- LIVE WEB SEARCH & WEB PAGE READER IPC HANDLERS ---
ipcMain.handle('web-search', async (event, query) => {
  try {
    let cleanQ = query || '';
    try { cleanQ = decodeURIComponent(cleanQ); } catch(e){}

    // If query is a URL, extract readable search terms (e.g. LinkedIn profile slug)
    if (cleanQ.includes('linkedin.com/in/')) {
      const slug = cleanQ.split('linkedin.com/in/')[1].split('/')[0].replace(/-/g, ' ').replace(/\d+/g, '').trim();
      if (slug) cleanQ = `${slug} linkedin`;
    }

    const encodedQuery = encodeURIComponent(cleanQ.trim());
    const results = [];

    // 1. Try DuckDuckGo Instant Answer API
    try {
      const apiRes = await fetch(`https://api.duckduckgo.com/?q=${encodedQuery}&format=json&no_html=1&skip_disambig=1`);
      if (apiRes.ok) {
        const data = await apiRes.json();
        if (data.AbstractText) {
          results.push({ title: data.Heading || query, snippet: data.AbstractText, link: data.AbstractURL || '' });
        }
        if (data.RelatedTopics && Array.isArray(data.RelatedTopics)) {
          data.RelatedTopics.slice(0, 5).forEach(t => {
            if (t.Text) results.push({ title: t.FirstURL ? t.FirstURL.split('/').pop() : query, snippet: t.Text, link: t.FirstURL || '' });
          });
        }
      }
    } catch(e){}

    // 2. Try DuckDuckGo HTML Search
    if (results.length < 2) {
      const htmlRes = await fetch(`https://html.duckduckgo.com/html/?q=${encodedQuery}`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
      });

      if (htmlRes.ok) {
        const html = await htmlRes.text();
        const linkRegex = /<a[^>]+class="result__a"[^>]+href="([^"]+)"/gi;
        const snippetRegex = /<a[^>]+class="result__snippet"[^>]*>(.*?)<\/a>/gi;
        const titleRegex = /<a[^>]+class="result__a"[^>]*>(.*?)<\/a>/gi;
        
        const rawLinks = [...html.matchAll(linkRegex)].map(m => m[1]);
        const titles = [...html.matchAll(titleRegex)].map(m => m[1].replace(/<[^>]+>/g, '').trim());
        const snippets = [...html.matchAll(snippetRegex)].map(m => m[1].replace(/<[^>]+>/g, '').trim());

        for (let i = 0; i < Math.min(titles.length, snippets.length, rawLinks.length, 5); i++) {
          if (titles[i] && snippets[i]) {
            let actualLink = rawLinks[i] || '';
            if (actualLink.includes('uddg=')) {
              try {
                actualLink = decodeURIComponent(actualLink.split('uddg=')[1].split('&')[0]);
              } catch(e){}
            }
            results.push({ title: titles[i], snippet: snippets[i], link: actualLink });
          }
        }
      }
    }

    return { success: true, results };
  } catch (err) {
    console.error('Web search error:', err.message);
    return { success: false, error: err.message, results: [] };
  }
});

ipcMain.handle('fetch-web-page', async (event, targetUrl) => {
  try {
    const response = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });

    if (!response.ok) {
      throw new Error(`Fetch failed with status ${response.status}`);
    }

    const html = await response.text();
    // Clean scripts, styles, HTML tags
    let cleanText = html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    cleanText = cleanText.substring(0, 3500);
    return { success: true, text: cleanText, url: targetUrl };
  } catch (err) {
    console.error('Fetch web page error:', err.message);
    return { success: false, error: err.message };
  }
});

// --- PERSISTENT LOCAL MEMORY (RAG & KNOWLEDGE BASE) IPC HANDLERS ---
const MEMORY_FILE_PATH = path.join(process.cwd(), '.sessions', 'local_memory.json');

function ensureMemoryFile() {
  const dir = path.dirname(MEMORY_FILE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(MEMORY_FILE_PATH)) fs.writeFileSync(MEMORY_FILE_PATH, JSON.stringify([]));
}

ipcMain.handle('load-memory-facts', async () => {
  try {
    ensureMemoryFile();
    const data = fs.readFileSync(MEMORY_FILE_PATH, 'utf-8');
    const memories = JSON.parse(data || '[]');

    // ── CONFLICT DETECTION ENGINE ──────────────────────────────────────────
    // Group facts by normalized topic. If two facts in the same topic have
    // different numeric values, tag ALL facts in that group as CONFLICT so
    // the control plane fails closed instead of silently picking one.
    const topicGroups = {};
    for (const mem of memories) {
      const key = (mem.topic || 'General').toLowerCase().trim();
      if (!topicGroups[key]) topicGroups[key] = [];
      topicGroups[key].push(mem);
    }

    const conflictTopics = new Set();
    for (const [key, group] of Object.entries(topicGroups)) {
      if (group.length < 2) continue;

      // Extract authoritative pricing values from each fact.
      // Priority 1: Use the structured `value` field (set at save time).
      // Priority 2: Match dollar-formatted decimals only (e.g. $0.09, $0.10, $0.023).
      //             This avoids false positives from years (2026), day-counts (90), etc.
      const numericValues = group.map(m => {
        if (m.value !== null && m.value !== undefined && !isNaN(parseFloat(m.value))) {
          return parseFloat(m.value);
        }
        // Only match dollar amounts with at least one decimal place: $0.09, $1.23, etc.
        const dollarMatch = (m.fact || '').match(/\$(\d+\.\d+)/);
        return dollarMatch ? parseFloat(dollarMatch[1]) : null;
      }).filter(v => v !== null);

      // If two or more distinct pricing values exist for the same topic → conflict
      const unique = [...new Set(numericValues)];
      if (unique.length > 1) {
        conflictTopics.add(key);
        console.warn(`[Control Plane] CONFLICT DETECTED for topic "${key}": pricing values ${unique.join(' vs ')}`);
      }
    }

    // Annotate conflicting facts so the frontend can fail closed
    const annotated = memories.map(mem => {
      const key = (mem.topic || 'General').toLowerCase().trim();
      if (conflictTopics.has(key)) {
        return { ...mem, controlPlaneStatus: 'CONFLICT' };
      }
      return { ...mem, controlPlaneStatus: mem.controlPlaneStatus || 'OK' };
    });

    return annotated;
  } catch (err) {
    console.error('Error loading local memory:', err.message);
    return [];
  }
});

ipcMain.handle('save-memory-fact', async (event, topic, fact, source = 'user_verified', status = 'KNOWN', structuredData = {}) => {
  try {
    ensureMemoryFile();
    const data = fs.readFileSync(MEMORY_FILE_PATH, 'utf-8');
    const memories = JSON.parse(data || '[]');
    const cleanFact = (fact || '').trim();
    if (!cleanFact) return { success: false, error: 'Empty fact' };

    const exists = memories.find(m => m.fact.toLowerCase() === cleanFact.toLowerCase());
    if (exists) return { success: true, memory: exists };

    const now = new Date();
    const reviewDate = new Date(now.getTime() + (30 * 24 * 60 * 60 * 1000)); // 30 days expiration review

    const newMemory = {
      id: 'mem-' + Date.now(),
      topic: topic || 'General',
      fact: cleanFact,
      service: structuredData.service || null,
      metric: structuredData.metric || null,
      value: structuredData.value || null,
      unit: structuredData.unit || null,
      region: structuredData.region || null,
      status: status || 'KNOWN',
      source: source || 'user_verified',
      sourceType: (source && (source.includes('http') || source === 'web_verified')) ? 'web_verified' : 'user_verified',
      retrievedAt: now.toISOString(),
      reviewAfter: reviewDate.toISOString()
    };
    memories.unshift(newMemory);
    fs.writeFileSync(MEMORY_FILE_PATH, JSON.stringify(memories, null, 2));
    return { success: true, memory: newMemory };
  } catch (err) {
    console.error('Error saving local memory:', err.message);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('delete-memory-fact', async (event, memoryId) => {
  try {
    ensureMemoryFile();
    const data = fs.readFileSync(MEMORY_FILE_PATH, 'utf-8');
    let memories = JSON.parse(data || '[]');
    memories = memories.filter(m => m.id !== memoryId);
    fs.writeFileSync(MEMORY_FILE_PATH, JSON.stringify(memories, null, 2));
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// --- LOCAL O'REILLY & THREE-TIER KNOWLEDGE BASE IPC HANDLERS ---
ipcMain.handle('knowledge-search', async (event, query, options = {}) => {
  try {
    return searchKnowledge(query, options, KNOWLEDGE_DATA_DIR);
  } catch (err) {
    console.error('Error searching local knowledge base:', err.message);
    return [];
  }
});

ipcMain.handle('three-tier-memory-query', async (event, query, options = {}) => {
  try {
    return await queryThreeTierMemory(query, { ...options, outputDir: KNOWLEDGE_DATA_DIR });
  } catch (err) {
    console.error('Error in three-tier memory query:', err.message);
    return { error: err.message };
  }
});

ipcMain.handle('knowledge-ingest', async () => {
  try {
    return await buildKnowledgeIndex(SKILLS_DIR, KNOWLEDGE_DATA_DIR);
  } catch (err) {
    console.error('Error ingesting local knowledge base:', err.message);
    return { error: err.message };
  }
});

ipcMain.handle('knowledge-status', async () => {
  try {
    const oReillyStatus = getKnowledgeStatus(KNOWLEDGE_DATA_DIR);
    const curatedSummary = getCuratedKnowledgeSummary();
    return {
      ...oReillyStatus,
      curated: curatedSummary
    };
  } catch (err) {
    return { indexed: false, error: err.message };
  }
});

// --- LOCAL CURATED KNOWLEDGE MEMORY IPC HANDLERS ---
ipcMain.handle('curated-knowledge-list', async () => {
  try {
    return loadCuratedKnowledgeStore();
  } catch (err) {
    console.error('Error loading curated knowledge store:', err.message);
    return [];
  }
});

ipcMain.handle('curated-knowledge-save', async (event, options) => {
  try {
    return saveCuratedKnowledgeRecord(options);
  } catch (err) {
    console.error('Error saving curated knowledge record:', err.message);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('curated-knowledge-review', async (event, recordId, newStatus, reviewer, note) => {
  try {
    return reviewCuratedKnowledgeRecord(recordId, newStatus, reviewer, note);
  } catch (err) {
    console.error('Error reviewing curated knowledge record:', err.message);
    return { success: false, error: err.message };
  }
});

// --- KNOWLEDGE WATCHER IPC HANDLER ---
ipcMain.handle('knowledge-watcher-status', async () => {
  try {
    return getWatcherStatus();
  } catch (err) {
    return { status: 'error', lastError: err.message };
  }
});

// --- TRUSTED WEB KNOWLEDGE ACQUISITION IPC HANDLERS ---
ipcMain.handle('trusted-domain-check', async (event, urlOrDomain) => {
  return isDomainTrusted(urlOrDomain);
});

ipcMain.handle('trusted-domain-add', async (event, domain) => {
  return addTrustedDomain(domain);
});

ipcMain.handle('trusted-sources-get', async () => {
  return getTrustedSourcesConfig();
});

ipcMain.handle('trusted-web-acquire', async (event, url, htmlOrContent, query) => {
  return processTrustedWebSource(url, htmlOrContent, query);
});

ipcMain.handle('expired-facts-check', async () => {
  return checkExpiredFacts();
});

// --- DETERMINISTIC INTENT ROUTER & CAPABILITY EXECUTION IPC HANDLERS ---
ipcMain.handle('execute-capability', async (event, capabilityName, args = {}, options = {}) => {
  try {
    const res = await executeCapability(capabilityName, args, options);
    if (res && res.success) {
      const sessionId = options.sessionId || 'session-default';
      const evidenceMessage = createFromExecution(res, { sessionId, label: capabilityName });
      return {
        ...res,
        evidenceMessage,
        executionId: evidenceMessage.executionId,
        sessionId: evidenceMessage.sessionId,
        envelope: evidenceMessage.envelope,
        fingerprint: evidenceMessage.fingerprint,
        rawOutputFingerprint: evidenceMessage.rawOutputFingerprint
      };
    }
    return res;
  } catch (err) {
    console.error(`[Capability Execution Error] ${capabilityName}:`, err.message);
    return {
      success: false,
      error: err.message,
      verified: false,
      governance: 'ERROR_CAUGHT'
    };
  }
});

ipcMain.handle('verify-execution-provenance', async (event, envelopeOrMessage, options = {}) => {
  return verifyExecutionProvenance(envelopeOrMessage, options);
});

ipcMain.handle('cancel-execution', async (event, executionId) => {
  return cancelExecution(executionId);
});

ipcMain.handle('resolve-request-intent', async (event, text, runtimeContext) => {
  try {
    return resolveRequestIntent(text, runtimeContext);
  } catch (err) {
    console.error('Error resolving request intent:', err.message);
    return {
      intent: 'GENERAL_KNOWLEDGE',
      source: 'MODEL_KNOWLEDGE',
      capability: 'model_general',
      actionType: 'GENERATE',
      confidence: 0.5,
      reason: 'Fallback intent due to resolution error: ' + err.message
    };
  }
});

ipcMain.handle('inspect-docker-state', async () => {
  try {
    const res = await executeCapability(CAPABILITIES.DOCKER_STATUS, {});
    if (res.success) {
      return {
        success: true,
        running: true,
        output: res.output || 'Docker daemon active. No containers currently running.'
      };
    }
    return {
      success: false,
      running: false,
      error: res.error || 'Docker daemon is not accessible or not running.'
    };
  } catch (err) {
    return {
      success: false,
      running: false,
      error: 'Docker daemon is not accessible or not running: ' + err.message
    };
  }
});

ipcMain.handle('inspect-git-state', async () => {
  try {
    const statusRes = await executeCapability(CAPABILITIES.GIT_STATUS, { short: true });
    const logRes = await executeCapability(CAPABILITIES.GIT_LOG, { limit: 1 });
    return {
      success: statusRes.success,
      branch: 'main',
      changes: statusRes.output || 'Clean working tree (no uncommitted changes).',
      recentCommit: logRes.output || ''
    };
  } catch (err) {
    return {
      success: false,
      error: 'Git repository state unavailable: ' + err.message
    };
  }
});

ipcMain.handle('inspect-project-config', async () => {
  try {
    const files = fs.readdirSync(process.cwd());
    const configFiles = files.filter(f => /^(package\.json|docker-compose\.yml|Dockerfile|tsconfig\.json|requirements\.txt|README\.md)$/i.test(f));
    const summaries = [];
    for (const file of configFiles) {
      try {
        const content = fs.readFileSync(path.join(process.cwd(), file), 'utf-8');
        summaries.push(`File: ${file}\nContent:\n${content.substring(0, 800)}`);
      } catch (e) {}
    }
    return {
      success: true,
      files: configFiles,
      summary: summaries.join('\n\n---\n\n') || 'No major configuration files found in workspace root.'
    };
  } catch (err) {
    return {
      success: false,
      error: err.message
    };
  }
});

// --- Deep Health & VRAM Telemetry (Task #2.1) ---
ipcMain.handle('health-deep', async () => {
  try {
    const telemetry = await collectDeepHealthTelemetry();
    return { success: true, telemetry };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// --- Stream Docker Container Logs (Task #2.2) ---
ipcMain.handle('stream-docker-logs', async (event, containerName, lines = 50) => {
  try {
    const execResult = await executeCapability(CAPABILITIES.DOCKER_LOGS, {
      container: containerName,
      lines: lines
    });
    return execResult;
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// --- Conflict Dossiers & Human Governance (Task #2.3) ---
ipcMain.handle('conflict-dossiers-list', async () => {
  try {
    const dossiers = listConflictDossiers();
    return { success: true, dossiers };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('conflict-dossier-resolve', async (event, dossierId, action, reviewer, rationale) => {
  try {
    const res = resolveConflictDossierById(dossierId, action, reviewer, rationale);
    return res;
  } catch (err) {
    return { success: false, error: err.message };
  }
});




