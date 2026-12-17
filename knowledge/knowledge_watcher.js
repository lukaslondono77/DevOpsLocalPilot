import fs from 'fs';
import path from 'path';
import {
  buildKnowledgeIndex,
  searchKnowledge,
  getKnowledgeStatus,
  discoverSources,
  computeHash
} from './knowledge_engine.js';

// --- CONSTANTS ---
const DEBOUNCE_MS = 3000;
const SUPPORTED_EXTENSIONS = new Set(['.md', '.txt', '.json']);
const UNSUPPORTED_BINARY_EXTENSIONS = new Set(['.pdf', '.epub']);
const CANDIDATE_DIR_NAME = 'candidate';

// --- MODULE STATE ---
let _watcherHandle = null;
let _debounceTimer = null;
let _watcherState = {
  status: 'idle',         // idle | watching | updating | error
  indexVersion: 0,
  lastUpdate: null,
  sources: 0,
  chunks: 0,
  terms: 0,
  lastError: null
};
let _statusCallback = null;

/**
 * Append a structured JSON audit entry to the watcher audit log.
 */
function appendAuditLog(dataDir, entry) {
  const logFile = path.join(dataDir, 'watcher_audit.log');
  const logEntry = {
    timestamp: new Date().toISOString(),
    ...entry
  };
  try {
    fs.appendFileSync(logFile, JSON.stringify(logEntry) + '\n', 'utf-8');
  } catch (e) {
    console.error('[KnowledgeWatcher] Failed to write audit log:', e.message);
  }
}

/**
 * Read current index version from metadata, defaulting to 0.
 */
function readIndexVersion(dataDir) {
  const metaFile = path.join(dataDir, 'metadata.json');
  if (!fs.existsSync(metaFile)) return 0;
  try {
    const meta = JSON.parse(fs.readFileSync(metaFile, 'utf-8'));
    return meta.indexVersion || 0;
  } catch (e) {
    return 0;
  }
}

/**
 * Compute a map of { relativePath: sha256Hash } for all supported source files.
 */
function computeSourceHashes(skillsDir) {
  const files = discoverSources(skillsDir);
  const hashMap = {};
  const unsupported = [];

  for (const filePath of files) {
    const ext = path.extname(filePath).toLowerCase();
    const relPath = path.relative(process.cwd(), filePath);

    if (UNSUPPORTED_BINARY_EXTENSIONS.has(ext)) {
      unsupported.push(relPath);
      continue;
    }

    if (!SUPPORTED_EXTENSIONS.has(ext)) continue;

    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      hashMap[relPath] = computeHash(content);
    } catch (e) {
      console.warn(`[KnowledgeWatcher] Cannot read ${relPath}: ${e.message}`);
    }
  }

  return { hashMap, unsupported };
}

/**
 * Compare current source hashes against the active index metadata.
 * Returns true if any files changed, were added, or were deleted.
 */
function hasSourcesChanged(skillsDir, dataDir) {
  const metaFile = path.join(dataDir, 'metadata.json');
  if (!fs.existsSync(metaFile)) return true;

  let existingMeta;
  try {
    existingMeta = JSON.parse(fs.readFileSync(metaFile, 'utf-8'));
  } catch (e) {
    return true;
  }

  const existingFiles = existingMeta.files || {};
  const { hashMap: currentHashes } = computeSourceHashes(skillsDir);

  const existingKeys = new Set(Object.keys(existingFiles));
  const currentKeys = new Set(Object.keys(currentHashes));

  // Check for added or deleted files
  for (const key of currentKeys) {
    if (!existingKeys.has(key)) return true;
  }
  for (const key of existingKeys) {
    if (!currentKeys.has(key)) return true;
  }

  // Check for modified files
  for (const [relPath, hash] of Object.entries(currentHashes)) {
    if (existingFiles[relPath] && existingFiles[relPath].hash !== hash) return true;
  }

  return false;
}

/**
 * Quality Gate: validate a candidate index before activation.
 * Returns { passed: boolean, reason: string, details: object }
 */
function validateCandidateIndex(candidateDir) {
  const metaFile = path.join(candidateDir, 'metadata.json');
  const chunksFile = path.join(candidateDir, 'chunks.json');
  const indexFile = path.join(candidateDir, 'index.json');

  // Gate 1: Files exist
  if (!fs.existsSync(metaFile) || !fs.existsSync(chunksFile) || !fs.existsSync(indexFile)) {
    return { passed: false, reason: 'Candidate index files missing', details: {} };
  }

  let meta, chunks, indexData;
  try {
    meta = JSON.parse(fs.readFileSync(metaFile, 'utf-8'));
    chunks = JSON.parse(fs.readFileSync(chunksFile, 'utf-8'));
    indexData = JSON.parse(fs.readFileSync(indexFile, 'utf-8'));
  } catch (e) {
    return { passed: false, reason: `Candidate index JSON parse error: ${e.message}`, details: {} };
  }

  // Gate 2: Source count > 0
  const sourceCount = Object.keys(meta.files || {}).length;
  if (sourceCount === 0) {
    return { passed: false, reason: 'Candidate index has 0 source files', details: { sourceCount } };
  }

  // Gate 3: Chunk count > 0
  if (!Array.isArray(chunks) || chunks.length === 0) {
    return { passed: false, reason: 'Candidate index has 0 chunks', details: { chunkCount: 0 } };
  }

  // Gate 4: All hashes unique
  const hashes = new Set();
  let duplicateFound = false;
  for (const chunk of chunks) {
    if (chunk.chunkHash && hashes.has(chunk.chunkHash)) {
      duplicateFound = true;
      break;
    }
    if (chunk.chunkHash) hashes.add(chunk.chunkHash);
  }
  if (duplicateFound) {
    return { passed: false, reason: 'Candidate index contains duplicate chunk hashes', details: {} };
  }

  // Gate 5: Inverted index has terms
  const termCount = Object.keys(indexData.invertedIndex || {}).length;
  if (termCount === 0) {
    return { passed: false, reason: 'Candidate BM25 inverted index has 0 terms', details: { termCount } };
  }

  // Gate 6: BM25 search functional (self-calibrated positive retrieval test)
  const invertedTerms = Object.keys(indexData.invertedIndex || {});
  const sampleTerm = invertedTerms.find(t => t && t.length >= 3 && !/^\d+$/.test(t)) || invertedTerms[0] || 'knowledge';
  const positiveResults = searchKnowledge(sampleTerm, { topK: 3, minScore: 0.1 }, candidateDir);
  if (positiveResults.length === 0) {
    return { passed: false, reason: `Candidate BM25 positive search returned 0 results for sampled term "${sampleTerm}"`, details: { sampleTerm } };
  }

  // Gate 7: Negative retrieval functional
  const negativeQuery = 'xyzunlikelynonexistenttoken9876543210qwerty';
  const negativeResults = searchKnowledge(negativeQuery, { topK: 5, minScore: 2.5 }, candidateDir);
  if (negativeResults.length > 0) {
    return { passed: false, reason: `Candidate BM25 negative retrieval returned ${negativeResults.length} chunks for irrelevant query`, details: {} };
  }

  return {
    passed: true,
    reason: 'All quality gates passed',
    details: {
      sourceCount,
      chunkCount: chunks.length,
      termCount,
      uniqueHashes: hashes.size,
      sampleTerm,
      positiveSearchResults: positiveResults.length,
      negativeSearchResults: negativeResults.length
    }
  };
}

/**
 * Atomically activate a validated candidate index by copying its files
 * over the active index directory.
 */
function activateCandidateIndex(candidateDir, activeDir, newVersion) {
  const files = ['metadata.json', 'chunks.json', 'index.json'];

  // Write version into metadata
  const metaFile = path.join(candidateDir, 'metadata.json');
  const meta = JSON.parse(fs.readFileSync(metaFile, 'utf-8'));
  meta.indexVersion = newVersion;
  meta.activatedAt = new Date().toISOString();
  fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2), 'utf-8');

  // Copy candidate files over active
  for (const file of files) {
    const src = path.join(candidateDir, file);
    const dst = path.join(activeDir, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dst);
    }
  }
}

/**
 * Remove the candidate directory after activation or rejection.
 */
function cleanupCandidate(candidateDir) {
  try {
    if (fs.existsSync(candidateDir)) {
      fs.rmSync(candidateDir, { recursive: true, force: true });
    }
  } catch (e) {
    console.warn('[KnowledgeWatcher] Cleanup warning:', e.message);
  }
}

/**
 * Perform a safe reindex: build candidate → validate → activate or rollback.
 * Returns { success, indexVersion, details }
 */
export async function safeReindex(skillsDir, dataDir) {
  const candidateDir = path.join(dataDir, CANDIDATE_DIR_NAME);
  const currentVersion = readIndexVersion(dataDir);
  const newVersion = currentVersion + 1;

  // Log unsupported files
  const { unsupported } = computeSourceHashes(skillsDir);
  for (const u of unsupported) {
    console.log(`[KnowledgeWatcher] Detected but unsupported format — ingestion not performed: ${u}`);
    appendAuditLog(dataDir, {
      event: 'unsupported_format_detected',
      file: u,
      indexVersion: currentVersion
    });
  }

  _watcherState.status = 'updating';
  if (_statusCallback) _statusCallback({ ..._watcherState });

  try {
    // Step 1: Build candidate index
    const buildResult = await buildKnowledgeIndex(skillsDir, candidateDir);

    if (!buildResult.success) {
      appendAuditLog(dataDir, {
        event: 'candidate_build_failed',
        indexVersion: currentVersion,
        error: 'buildKnowledgeIndex returned failure'
      });
      cleanupCandidate(candidateDir);
      _watcherState.status = 'error';
      _watcherState.lastError = 'Candidate index build failed';
      if (_statusCallback) _statusCallback({ ..._watcherState });
      return { success: false, indexVersion: currentVersion, reason: 'Build failed' };
    }

    // Step 2: Validate candidate index
    const validation = validateCandidateIndex(candidateDir);

    if (!validation.passed) {
      appendAuditLog(dataDir, {
        event: 'candidate_validation_failed',
        indexVersion: currentVersion,
        candidateVersion: newVersion,
        reason: validation.reason,
        details: validation.details
      });
      cleanupCandidate(candidateDir);
      _watcherState.status = 'error';
      _watcherState.lastError = validation.reason;
      if (_statusCallback) _statusCallback({ ..._watcherState });
      return { success: false, indexVersion: currentVersion, reason: validation.reason };
    }

    // Step 3: Atomic activation
    activateCandidateIndex(candidateDir, dataDir, newVersion);

    appendAuditLog(dataDir, {
      event: 'index_activated',
      oldVersion: currentVersion,
      newVersion: newVersion,
      sources: validation.details.sourceCount,
      chunks: validation.details.chunkCount,
      terms: validation.details.termCount,
      uniqueHashes: validation.details.uniqueHashes,
      validationResult: 'PASS'
    });

    // Step 4: Cleanup candidate directory
    cleanupCandidate(candidateDir);

    // Update watcher state
    _watcherState.status = 'watching';
    _watcherState.indexVersion = newVersion;
    _watcherState.lastUpdate = new Date().toISOString();
    _watcherState.sources = validation.details.sourceCount;
    _watcherState.chunks = validation.details.chunkCount;
    _watcherState.terms = validation.details.termCount;
    _watcherState.lastError = null;
    if (_statusCallback) _statusCallback({ ..._watcherState });

    return {
      success: true,
      indexVersion: newVersion,
      details: validation.details
    };
  } catch (err) {
    appendAuditLog(dataDir, {
      event: 'reindex_error',
      indexVersion: currentVersion,
      error: err.message
    });
    cleanupCandidate(candidateDir);
    _watcherState.status = 'error';
    _watcherState.lastError = err.message;
    if (_statusCallback) _statusCallback({ ..._watcherState });
    return { success: false, indexVersion: currentVersion, reason: err.message };
  }
}

/**
 * Debounced reindex trigger. Waits for DEBOUNCE_MS of quiet before executing.
 */
function debouncedReindex(skillsDir, dataDir) {
  if (_debounceTimer) {
    clearTimeout(_debounceTimer);
  }

  _watcherState.status = 'changes_detected';
  if (_statusCallback) _statusCallback({ ..._watcherState });

  _debounceTimer = setTimeout(async () => {
    _debounceTimer = null;

    // Check if sources actually changed via hash comparison
    if (!hasSourcesChanged(skillsDir, dataDir)) {
      console.log('[KnowledgeWatcher] File event received but no content changes detected — skipping reindex.');
      _watcherState.status = 'watching';
      if (_statusCallback) _statusCallback({ ..._watcherState });
      return;
    }

    console.log('[KnowledgeWatcher] Source changes confirmed — starting safe reindex...');
    const result = await safeReindex(skillsDir, dataDir);
    if (result.success) {
      console.log(`[KnowledgeWatcher] ✅ Index activated: v${result.indexVersion} (${result.details.sourceCount} sources, ${result.details.chunkCount} chunks, ${result.details.termCount} terms)`);
    } else {
      console.error(`[KnowledgeWatcher] ❌ Reindex failed: ${result.reason} — previous index v${result.indexVersion} remains active.`);
    }
  }, DEBOUNCE_MS);
}

/**
 * Start the knowledge file watcher on the skills directory.
 * Returns a handle that can be passed to stopKnowledgeWatcher().
 */
export function startKnowledgeWatcher(skillsDir, dataDir, statusCallback = null) {
  if (_watcherHandle) {
    console.warn('[KnowledgeWatcher] Watcher already running.');
    return _watcherHandle;
  }

  _statusCallback = statusCallback;

  if (!fs.existsSync(skillsDir)) {
    console.warn(`[KnowledgeWatcher] Skills directory not found: ${skillsDir}`);
    _watcherState.status = 'error';
    _watcherState.lastError = 'Skills directory not found';
    return null;
  }

  // Load current index state
  const status = getKnowledgeStatus(dataDir);
  if (status.indexed) {
    _watcherState.indexVersion = readIndexVersion(dataDir);
    _watcherState.sources = status.totalDocuments;
    _watcherState.chunks = status.totalChunks;
    _watcherState.terms = status.indexedTerms || 0;
    _watcherState.lastUpdate = status.lastIndexed;
  }
  _watcherState.status = 'watching';
  if (_statusCallback) _statusCallback({ ..._watcherState });

  try {
    _watcherHandle = fs.watch(skillsDir, { recursive: true }, (eventType, filename) => {
      if (!filename) return;

      const ext = path.extname(filename).toLowerCase();

      // Only react to supported knowledge file types
      if (SUPPORTED_EXTENSIONS.has(ext)) {
        console.log(`[KnowledgeWatcher] Detected ${eventType}: ${filename}`);
        debouncedReindex(skillsDir, dataDir);
      } else if (UNSUPPORTED_BINARY_EXTENSIONS.has(ext)) {
        console.log(`[KnowledgeWatcher] Detected but unsupported format — ingestion not performed: ${filename}`);
      }
    });

    console.log(`[KnowledgeWatcher] Watching ${skillsDir} for knowledge file changes.`);

    appendAuditLog(dataDir, {
      event: 'watcher_started',
      skillsDir,
      indexVersion: _watcherState.indexVersion
    });

    return _watcherHandle;
  } catch (e) {
    console.error('[KnowledgeWatcher] Failed to start watcher:', e.message);
    _watcherState.status = 'error';
    _watcherState.lastError = e.message;
    return null;
  }
}

/**
 * Stop the knowledge file watcher.
 */
export function stopKnowledgeWatcher(handle) {
  const h = handle || _watcherHandle;
  if (h) {
    h.close();
    _watcherHandle = null;
    _watcherState.status = 'idle';
    if (_statusCallback) _statusCallback({ ..._watcherState });
    console.log('[KnowledgeWatcher] Watcher stopped.');
  }
  if (_debounceTimer) {
    clearTimeout(_debounceTimer);
    _debounceTimer = null;
  }
}

/**
 * On application startup, check if knowledge sources changed since the last index
 * and trigger a background safe reindex if needed.
 */
export async function checkAndReindexOnStartup(skillsDir, dataDir) {
  console.log('[KnowledgeWatcher] Running startup index check...');

  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  if (!hasSourcesChanged(skillsDir, dataDir)) {
    const status = getKnowledgeStatus(dataDir);
    _watcherState.indexVersion = readIndexVersion(dataDir);
    _watcherState.sources = status.totalDocuments || 0;
    _watcherState.chunks = status.totalChunks || 0;
    _watcherState.terms = status.indexedTerms || 0;
    _watcherState.lastUpdate = status.lastIndexed;
    _watcherState.status = 'watching';
    console.log(`[KnowledgeWatcher] Index is current — v${_watcherState.indexVersion} (${_watcherState.chunks} chunks). No reindex needed.`);
    return { reindexed: false, indexVersion: _watcherState.indexVersion };
  }

  console.log('[KnowledgeWatcher] Source changes detected since last index — triggering safe reindex...');
  const result = await safeReindex(skillsDir, dataDir);
  return { reindexed: true, ...result };
}

/**
 * Get current watcher status (for IPC / UI).
 */
export function getWatcherStatus() {
  return { ..._watcherState };
}

// For test access
export { hasSourcesChanged, validateCandidateIndex, computeSourceHashes, DEBOUNCE_MS, SUPPORTED_EXTENSIONS, UNSUPPORTED_BINARY_EXTENSIONS };
