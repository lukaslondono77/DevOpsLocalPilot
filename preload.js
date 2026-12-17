const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  listFiles: () => ipcRenderer.invoke('list-files'),
  readFile: (filePath) => ipcRenderer.invoke('read-file', filePath),
  writeFile: (filePath, content) => ipcRenderer.invoke('write-file', filePath, content),
  showSaveDialog: (defaultName) => ipcRenderer.invoke('show-save-dialog', defaultName),
  fetchOllamaModels: (ollamaUrl) => ipcRenderer.invoke('fetch-ollama-models', ollamaUrl),
  chatStream: (params) => ipcRenderer.invoke('chat-stream', params),
  executeCommand: (command, callbackId) => ipcRenderer.send('execute-command', command, callbackId),
  stopActiveCommand: () => ipcRenderer.send('stop-active-command'),
  
  onCommandData: (callbackId, callback) => {
    const listener = (event, data) => callback(data);
    ipcRenderer.on(`command-data-${callbackId}`, listener);
    return () => ipcRenderer.removeListener(`command-data-${callbackId}`, listener);
  },
  
  onCommandExit: (callbackId, callback) => {
    const listener = (event, code) => callback(code);
    ipcRenderer.on(`command-exit-${callbackId}`, listener);
    return () => ipcRenderer.removeListener(`command-exit-${callbackId}`, listener);
  },
  
  onChatChunk: (callback) => {
    const listener = (event, chunk) => callback(chunk);
    ipcRenderer.on('chat-chunk', listener);
    return () => ipcRenderer.removeListener('chat-chunk', listener);
  },

  // Sessions API
  saveSession: (sessionData) => ipcRenderer.invoke('save-session', sessionData),
  listSessions: () => ipcRenderer.invoke('list-sessions'),
  loadSession: (sessionId) => ipcRenderer.invoke('load-session', sessionId),
  deleteSession: (sessionId) => ipcRenderer.invoke('delete-session', sessionId),
  searchPastSessions: (query, options) => ipcRenderer.invoke('search-past-sessions', query, options),

  // Git Worktree API
  listWorktrees: () => ipcRenderer.invoke('git-worktree-list'),
  addWorktree: (targetPath, branchName) => ipcRenderer.invoke('git-worktree-add', targetPath, branchName),
  removeWorktree: (targetPath) => ipcRenderer.invoke('git-worktree-remove', targetPath),

  // Computer Automation Launch API
  launchApp: (appNameOrPath) => ipcRenderer.invoke('launch-app', appNameOrPath),

  // Audio Speech Transcription & TTS API
  transcribeAudio: (base64Data) => ipcRenderer.invoke('transcribe-audio', base64Data),
  transcribeLocalAudio: (base64WavData) => ipcRenderer.invoke('transcribe-local-audio', base64WavData),
  saveDebugWav: (base64WavData) => ipcRenderer.invoke('save-debug-wav', base64WavData),
  speakText: (text) => ipcRenderer.invoke('speak-text', text),
  stopSpeech: () => ipcRenderer.invoke('stop-speech'),

  // Live Web Search & Web Reader & Browser Launch API
  webSearch: (query) => ipcRenderer.invoke('web-search', query),
  fetchWebPage: (url) => ipcRenderer.invoke('fetch-web-page', url),
  openExternal: (url) => ipcRenderer.invoke('open-external-url', url),

  // Persistent Local Memory (RAG & Knowledge Base) API
  loadMemoryFacts: () => ipcRenderer.invoke('load-memory-facts'),
  saveMemoryFact: (topic, fact, source, status, structuredData) => ipcRenderer.invoke('save-memory-fact', topic, fact, source, status, structuredData),
  deleteMemoryFact: (memoryId) => ipcRenderer.invoke('delete-memory-fact', memoryId),

  // Local O'Reilly Knowledge Base API
  searchKnowledge: (query, options) => ipcRenderer.invoke('knowledge-search', query, options),
  queryThreeTierMemory: (query, options) => ipcRenderer.invoke('three-tier-memory-query', query, options),
  ingestKnowledge: () => ipcRenderer.invoke('knowledge-ingest'),
  getKnowledgeStatus: () => ipcRenderer.invoke('knowledge-status'),

  // Local Curated Knowledge Memory API
  listCuratedKnowledge: () => ipcRenderer.invoke('curated-knowledge-list'),
  saveCuratedKnowledge: (options) => ipcRenderer.invoke('curated-knowledge-save', options),
  reviewCuratedKnowledge: (recordId, newStatus, reviewer, note) => ipcRenderer.invoke('curated-knowledge-review', recordId, newStatus, reviewer, note),

  // Capability-Scoped Deterministic Tool Execution & Evidence Bridge API (prop-tool-001)
  executeCapability: (capabilityName, args, options) => ipcRenderer.invoke('execute-capability', capabilityName, args, options),
  verifyExecutionProvenance: (envelope, options) => ipcRenderer.invoke('verify-execution-provenance', envelope, options),
  cancelExecution: (executionId) => ipcRenderer.invoke('cancel-execution', executionId),

  // Knowledge Watcher API
  getKnowledgeWatcherStatus: () => ipcRenderer.invoke('knowledge-watcher-status'),
  onKnowledgeWatcherUpdate: (callback) => {
    const listener = (event, status) => callback(status);
    ipcRenderer.on('knowledge-watcher-update', listener);
    return () => ipcRenderer.removeListener('knowledge-watcher-update', listener);
  },

  // Controlled Trusted Web Knowledge Acquisition API
  isDomainTrusted: (url) => ipcRenderer.invoke('trusted-domain-check', url),
  addTrustedDomain: (domain) => ipcRenderer.invoke('trusted-domain-add', domain),
  getTrustedSourcesConfig: () => ipcRenderer.invoke('trusted-sources-get'),
  processTrustedWebSource: (url, html, query) => ipcRenderer.invoke('trusted-web-acquire', url, html, query),
  checkExpiredFacts: () => ipcRenderer.invoke('expired-facts-check'),

  // Intent Router & Local Tool Inspection API
  resolveRequestIntent: (text, context) => ipcRenderer.invoke('resolve-request-intent', text, context),
  inspectDockerState: () => ipcRenderer.invoke('inspect-docker-state'),
  inspectGitState: () => ipcRenderer.invoke('inspect-git-state'),
  inspectProjectConfig: () => ipcRenderer.invoke('inspect-project-config'),

  // Deep Telemetry, Container Log Streamer, and Conflict Governance (Task #2)
  getDeepHealth: () => ipcRenderer.invoke('health-deep'),
  streamDockerLogs: (container, lines) => ipcRenderer.invoke('stream-docker-logs', container, lines),
  listConflictDossiers: () => ipcRenderer.invoke('conflict-dossiers-list'),
  resolveConflictDossier: (dossierId, action, reviewer, rationale) => ipcRenderer.invoke('conflict-dossier-resolve', dossierId, action, reviewer, rationale)
});
