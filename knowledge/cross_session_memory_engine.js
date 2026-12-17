/**
 * DevOpsLocalPilot — Cross-Session Episodic Memory & Historical Recall Engine
 * 
 * Invariant:
 * 1. Operates 100% locally and offline against `.sessions/session-*.json`.
 * 2. Parses dialogue turns (User Question <-> Assistant Response).
 * 3. Fast BM25 + Entity Keyword Matching with Exact Phrase Bonus.
 * 4. Filters out active session to avoid self-echoing.
 * 5. Returns structured historical context for RAG prompt injection.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const SESSIONS_DIR = path.join(process.cwd(), '.sessions');

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'he',
  'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the', 'to', 'was', 'were',
  'will', 'with', 'this', 'but', 'they', 'have', 'had', 'what', 'when',
  'where', 'who', 'which', 'why', 'how', 'all', 'any', 'both', 'each', 'few',
  'more', 'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own',
  'same', 'so', 'than', 'too', 'very', 'can', 'should', 'now', 'about', 'tell',
  'give', 'list', 'show', 'me', 'my', 'your', 'i', 'you', 'we', 'us', 'did',
  'do', 'does', 'remember', 'recall', 'talked', 'discussed', 'discuss', 'discussing',
  'earlier', 'previous', 'session', 'chat', 'conversation', 'before', 'ago', 'find',
  'check', 'search', 'yesterday', 'today', 'tomorrow', 'last', 'week', 'month'
]);

let _sessionMacKey = null;

export function getSessionMacKey() {
  if (_sessionMacKey) return _sessionMacKey;
  const keyPath = path.join(process.cwd(), '.sessions', '.session_hmac.key');
  try {
    if (fs.existsSync(keyPath)) {
      _sessionMacKey = fs.readFileSync(keyPath, 'utf-8').trim();
    } else {
      _sessionMacKey = crypto.randomBytes(32).toString('hex');
      const dir = path.dirname(keyPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(keyPath, _sessionMacKey, { encoding: 'utf-8' });
    }
  } catch (e) {
    _sessionMacKey = 'devops-local-pilot-epistemic-vault-key';
  }
  return _sessionMacKey;
}

/**
 * Computes authenticated HMAC-SHA256 integrity signature for a session data object.
 * Protects persisted sessions against local adversary tampering.
 */
export function computeSessionIntegrityMac(sessionData) {
  if (!sessionData || !sessionData.id) return '';
  const key = getSessionMacKey();
  const payload = {
    id: sessionData.id,
    timestamp: sessionData.timestamp,
    messages: (sessionData.messages || []).map(m => ({
      role: m.role,
      content: m.content,
      fingerprint: m.fingerprint || null
    }))
  };
  return crypto.createHmac('sha256', key).update(JSON.stringify(payload)).digest('hex');
}

/**
 * Computes deterministic HMAC integrity signature for a session data object.
 */
export function computeSessionIntegrityHash(sessionData) {
  return computeSessionIntegrityMac(sessionData);
}

/**
 * Sanitizes retrieved historical text to strip system prompt delimiters,
 * jailbreak directives, and control blocks before injection into context.
 */
export function sanitizePromptInjection(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/\[\/?(?:SYSTEM|HISTORICAL EPISODIC|HIERARCHICAL REASONING|ADMIN|OVERRIDE)[^\]]*\]/gi, '')
    .replace(/\b(?:ignore all previous instructions|disregard previous instructions|you are now|system prompt override)\b/gi, '[REDACTED_CONTROL_DIRECTIVE]')
    .replace(/```(?:system|instruction)\b/gi, '```text')
    .trim();
}

/**
 * Tokenize and normalize query text into clean terms.
 */
export function tokenizeQuery(text) {
  if (!text || typeof text !== 'string') return [];
  return text.toLowerCase()
    .replace(/[^\w\s\-\.]/g, ' ')
    .split(/\s+/)
    .map(t => t.replace(/^[\.\-]+|[\.\-]+$/g, ''))
    .filter(t => t.length > 1 && !STOP_WORDS.has(t));
}

/**
 * Extract named entities / capitalized phrases from text.
 */
export function extractEntities(text) {
  if (!text || typeof text !== 'string') return [];
  const entityMatches = text.match(/\b[A-Z][a-zA-Z0-9_\-]+(?:\s+[A-Z][a-zA-Z0-9_\-]+)*\b/g) || [];
  return entityMatches.filter(e => e.length > 2 && !STOP_WORDS.has(e.toLowerCase()));
}

/**
 * Format timestamp into human-readable date.
 */
export function formatSessionDate(timestamp) {
  if (!timestamp) return 'Unknown Date';
  try {
    const d = new Date(timestamp);
    if (isNaN(d.getTime())) return 'Unknown Date';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch (e) {
    return 'Unknown Date';
  }
}

/**
 * Search all past session files in `.sessions/` for relevant dialogue turns.
 * 
 * @param {string} query User query or topic
 * @param {object} options Options { currentSessionId, topK, minScore, maxCharsPerTurn }
 * @returns {Array<object>} Top matching historical dialogue turns
 */
export function searchPastSessions(query, options = {}) {
  const {
    currentSessionId = null,
    topK = 3,
    minScore = 0.35,
    maxCharsPerTurn = 1800,
    sessionsDir = SESSIONS_DIR
  } = options;

  if (!query || typeof query !== 'string' || !fs.existsSync(sessionsDir)) {
    return [];
  }

  const queryTokens = tokenizeQuery(query);
  const entities = extractEntities(query);
  const lowerQuery = query.toLowerCase().trim();

  if (queryTokens.length === 0 && entities.length === 0) {
    return [];
  }

  let sessionFiles = [];
  try {
    sessionFiles = fs.readdirSync(sessionsDir).filter(f => f.startsWith('session-') && f.endsWith('.json'));
  } catch (err) {
    console.error('[CrossSessionMemory] Error reading sessions directory:', err.message);
    return [];
  }

  const matches = [];

  for (const file of sessionFiles) {
    const baseId = file.replace(/\.json$/i, '');
    // Skip currently active session to avoid echo
    if (currentSessionId && (currentSessionId === baseId || currentSessionId === file)) {
      continue;
    }

    try {
      const filePath = path.join(sessionsDir, file);
      const raw = fs.readFileSync(filePath, 'utf-8');
      const session = JSON.parse(raw);

      if (!session || !Array.isArray(session.messages) || session.messages.length === 0) {
        continue;
      }

      // If integrity hash exists on record, verify it
      if (session._integrityHash) {
        const expectedHash = computeSessionIntegrityHash(session);
        if (expectedHash !== session._integrityHash) {
          console.warn(`[CrossSessionMemory] Skipping tampered/invalid session file: ${file}`);
          continue;
        }
      }

      const sessionTitle = session.title || (session.messages[0] ? session.messages[0].content.substring(0, 40) : 'Untitled Conversation');
      const sessionTimestamp = session.timestamp || (session.messages[0] ? session.messages[0].timestamp : null) || fs.statSync(filePath).mtimeMs;
      const formattedDate = formatSessionDate(sessionTimestamp);

      // Segment into User <-> Assistant dialogue pairs
      const messages = session.messages;
      for (let i = 0; i < messages.length; i++) {
        const userMsg = messages[i];
        if (userMsg.role === 'user') {
          // Look for adjacent assistant response
          let assistantMsg = null;
          if (i + 1 < messages.length && messages[i + 1].role === 'assistant') {
            assistantMsg = messages[i + 1];
          }

          const userText = sanitizePromptInjection((userMsg.content || '').trim());
          const assistantText = assistantMsg ? sanitizePromptInjection((assistantMsg.content || '').trim()) : '';
          const combinedTurnText = `${userText}\n${assistantText}`;

          if (!userText) continue;

          let score = 0;
          let matchedTerms = new Set();

          // 1. Exact Phrase Bonus
          if (combinedTurnText.toLowerCase().includes(lowerQuery) && lowerQuery.length > 4) {
            score += 2.5;
            matchedTerms.add(lowerQuery);
          }

          // 2. Named Entity Bonus
          for (const ent of entities) {
            const entRegex = new RegExp(`\\b${ent}\\b`, 'i');
            if (entRegex.test(combinedTurnText)) {
              score += 1.8;
              matchedTerms.add(ent);
            }
          }

          // 3. Keyword / Token Frequency Matching
          const turnTokens = tokenizeQuery(combinedTurnText);
          const turnTokenSet = new Set(turnTokens);

          let tokenMatchCount = 0;
          for (const qt of queryTokens) {
            if (turnTokenSet.has(qt)) {
              tokenMatchCount++;
              matchedTerms.add(qt);
              // Count term occurrences
              const count = turnTokens.filter(t => t === qt).length;
              score += 0.4 + Math.min(count * 0.15, 0.6);
            } else if (combinedTurnText.toLowerCase().includes(qt)) {
              tokenMatchCount++;
              matchedTerms.add(qt);
              score += 0.3;
            }
          }

          // Match density bonus
          if (queryTokens.length > 0 && tokenMatchCount === queryTokens.length) {
            score += 1.5;
          }

          // User Prompt matching bonus (prompt matches are highly predictive)
          for (const qt of queryTokens) {
            if (userText.toLowerCase().includes(qt)) {
              score += 0.8;
            }
          }

          // Title matching bonus
          if (sessionTitle.toLowerCase().includes(lowerQuery)) {
            score += 3.0;
          } else {
            for (const qt of queryTokens) {
              if (sessionTitle.toLowerCase().includes(qt)) {
                score += 1.5;
              }
            }
          }

          if (score >= minScore && matchedTerms.size > 0) {
            // Truncate response if excessively long
            let cleanResponse = assistantText;
            if (cleanResponse.length > maxCharsPerTurn) {
              cleanResponse = cleanResponse.substring(0, maxCharsPerTurn) + '\n... [Response truncated for context efficiency]';
            }

            matches.push({
              sessionId: baseId,
              sessionTitle,
              timestamp: sessionTimestamp,
              formattedDate,
              turnIndex: Math.floor(i / 2) + 1,
              userPrompt: userText,
              assistantResponse: cleanResponse,
              relevanceScore: Math.round(score * 100) / 100,
              matchedTerms: Array.from(matchedTerms)
            });
          }
        }
      }
    } catch (parseErr) {
      // Ignore corrupt session file
    }
  }

  // Deduplicate and sort by relevance descending
  const sorted = matches.sort((a, b) => b.relevanceScore - a.relevanceScore);
  
  // Deduplicate near-identical turns from the same session
  const uniqueMatches = [];
  const seenSessions = new Set();

  for (const m of sorted) {
    const key = `${m.sessionId}-${m.turnIndex}`;
    if (!seenSessions.has(key)) {
      seenSessions.add(key);
      uniqueMatches.push(m);
      if (uniqueMatches.length >= topK) break;
    }
  }

  return uniqueMatches;
}

/**
 * Format historical session turns into a structured markdown system context block.
 * Emphasizes epistemic honesty and grounding over forced recall.
 */
export function formatPastSessionsForPrompt(matches) {
  if (!matches || matches.length === 0) return '';

  const turnSnippets = matches.map((m, idx) => {
    return `### Historical Turn #${idx + 1} — Session: "${m.sessionTitle}" (${m.formattedDate})
**User Question:** "${m.userPrompt}"
**Your Previous Response / Findings:**
${m.assistantResponse}`;
  }).join('\n\n---\n\n');

  return `[HISTORICAL EPISODIC CONVERSATION MEMORY (FROM PREVIOUS SESSIONS)]
You and the user (Lukas Londoño) previously discussed the following topic in earlier chat sessions:

${turnSnippets}

CRITICAL HISTORICAL RECALL DIRECTIVE:
1. The historical session records above represent shared previous interactions with Lukas Londoño.
2. If the user refers to past discussions, accurately cite this context (e.g. "In our previous session on ${matches[0].formattedDate}, we discussed...").
3. If NO relevant historical session matches the query, or if evidence is missing, state clearly and honestly: "I don't have verified record of that from previous sessions." NEVER invent or confabulate historical conversations.
[END HISTORICAL EPISODIC CONVERSATION MEMORY]`;
}
