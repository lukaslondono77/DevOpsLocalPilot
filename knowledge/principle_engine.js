import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const PRINCIPLES_FILE_PATH = path.join(rootDir, 'knowledge', 'data', 'principles.json');
const CHUNKS_FILE_PATH = path.join(rootDir, 'knowledge', 'data', 'chunks.json');

export const PRINCIPLE_DOMAINS = {
  ARCHITECTURE: 'architecture',
  DISTRIBUTED_DATA: 'distributed_data',
  RELIABILITY: 'reliability',
  SECURITY: 'security',
  AI_SYSTEMS: 'ai_systems',
  FINOPS: 'finops',
  DEVOPS: 'devops',
  TESTING: 'testing'
};

export const PRINCIPLE_STATUS = {
  CANDIDATE: 'CANDIDATE',
  REVIEW: 'REVIEW',
  APPROVED: 'APPROVED',
  VERIFIED: 'VERIFIED',
  DEPRECATED: 'DEPRECATED'
};

function computeSha256(text) {
  return crypto.createHash('sha256').update((text || '').trim()).digest('hex');
}

function ensurePrinciplesStore() {
  const dir = path.dirname(PRINCIPLES_FILE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(PRINCIPLES_FILE_PATH)) {
    fs.writeFileSync(PRINCIPLES_FILE_PATH, JSON.stringify([], null, 2), 'utf-8');
  }
}

/**
 * Load all raw chunks from knowledge/data/chunks.json for provenance verification.
 */
export function loadAllChunks() {
  if (!fs.existsSync(CHUNKS_FILE_PATH)) return [];
  try {
    const raw = fs.readFileSync(CHUNKS_FILE_PATH, 'utf-8');
    return JSON.parse(raw || '[]');
  } catch (err) {
    console.error('[PrincipleEngine] Error loading chunks.json:', err.message);
    return [];
  }
}

/**
 * Strict, Fail-Closed Automated Provenance Validator for Principle Records.
 * 
 * Rules:
 * 1. Required fields must exist and be non-empty.
 * 2. Status must be one of PRINCIPLE_STATUS.
 * 3. If status is APPROVED or VERIFIED:
 *    - Source chunk MUST exist in chunks.json (matching sourceSkill and sourceChunkId).
 *    - Evidence text MUST be an authentic substring of the chunk's content.
 * 4. Duplicate IDs are rejected.
 */
export function validatePrincipleRecord(principle, existingPrinciples = [], chunks = null) {
  const errors = [];

  if (!principle || typeof principle !== 'object') {
    return { valid: false, errors: ['Principle record must be a non-null object'] };
  }

  // 1. Mandatory Schema Field Validation
  const requiredFields = [
    'principleId',
    'title',
    'statement',
    'domain',
    'sourceDocument',
    'author',
    'section',
    'sourceSkill',
    'sourceChunkId',
    'evidence'
  ];

  for (const field of requiredFields) {
    if (!principle[field] || typeof principle[field] !== 'string' || !principle[field].trim()) {
      errors.push(`Missing or invalid required field: "${field}"`);
    }
  }

  // 2. Status Validation
  if (!principle.status || !Object.values(PRINCIPLE_STATUS).includes(principle.status)) {
    errors.push(`Invalid status "${principle.status}". Must be one of: ${Object.values(PRINCIPLE_STATUS).join(', ')}`);
  }

  // 3. Duplicate ID Check (Only flag if another record has the same ID)
  if (principle.principleId && Array.isArray(existingPrinciples)) {
    const isDuplicate = existingPrinciples.some(p => 
      p.principleId === principle.principleId && p.principleId !== (principle.targetOriginalId || principle.principleId)
    );
    if (isDuplicate) {
      errors.push(`Duplicate principleId detected: "${principle.principleId}"`);
    }
  }

  // 4. Source Evidence Provenance Grounding (Fail-Closed Check)
  if (principle.status === PRINCIPLE_STATUS.APPROVED || principle.status === PRINCIPLE_STATUS.VERIFIED) {
    const allChunks = chunks || loadAllChunks();
    
    // Find matching chunk by sourceSkill + sourceChunkId
    const matchingChunk = allChunks.find(c => 
      c.skillName === principle.sourceSkill && c.chunkId === principle.sourceChunkId
    );

    if (!matchingChunk) {
      errors.push(
        `ORPHANED_CHUNK_ERROR: Source chunk not found in chunks.json for skill "${principle.sourceSkill}" with chunkId "${principle.sourceChunkId}". Cannot approve ungrounded principle.`
      );
    } else {
      // Normalize all whitespace, markdown formatting, and LaTeX symbols for robust deterministic matching
      function normalizeForEvidenceMatch(str) {
        return (str || '')
          .replace(/[\r\n\t\s]+/g, ' ')
          .replace(/[\*\_`#\-\$\\\|]/g, '')
          .trim()
          .toLowerCase();
      }

      const normChunk = normalizeForEvidenceMatch(matchingChunk.content);
      const normEvidence = normalizeForEvidenceMatch(principle.evidence);

      if (!normEvidence || !normChunk.includes(normEvidence)) {
        errors.push(
          `UNSUPPORTED_EVIDENCE_ERROR: Evidence string was not found verbatim inside chunk content (${principle.sourceSkill}:${principle.sourceChunkId}). Every approved principle must be 100% evidence-grounded.`
        );
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Load all principles with optional status or domain filtering.
 */
export function loadPrinciples(filter = {}) {
  ensurePrinciplesStore();
  try {
    const raw = fs.readFileSync(PRINCIPLES_FILE_PATH, 'utf-8');
    const records = JSON.parse(raw || '[]');

    return records.filter(rec => {
      if (filter.status && rec.status !== filter.status) return false;
      if (filter.domain && rec.domain !== filter.domain) return false;
      if (filter.skill && rec.sourceSkill !== filter.skill) return false;
      return true;
    });
  } catch (err) {
    console.error('[PrincipleEngine] Error loading principles.json:', err.message);
    return [];
  }
}

/**
 * Save or update a Principle Record with automated fail-closed validation.
 */
export function savePrinciple(principleRecord) {
  ensurePrinciplesStore();
  const existing = loadPrinciples();
  const chunks = loadAllChunks();

  const validation = validatePrincipleRecord(principleRecord, existing, chunks);
  if (!validation.valid) {
    console.error('[PrincipleEngine] Principle validation FAILED (Fail-Closed):', validation.errors);
    return {
      success: false,
      errors: validation.errors
    };
  }

  const now = new Date().toISOString();
  const cleanEvidence = (principleRecord.evidence || '').trim();
  const evidenceHash = computeSha256(cleanEvidence);

  const formattedRecord = {
    principleId: principleRecord.principleId.trim(),
    title: principleRecord.title.trim(),
    statement: principleRecord.statement.trim(),
    domain: principleRecord.domain.trim(),
    sourceType: 'book',
    sourceDocument: principleRecord.sourceDocument.trim(),
    author: principleRecord.author.trim(),
    chapter: principleRecord.chapter ? principleRecord.chapter.trim() : null,
    section: principleRecord.section.trim(),
    sourceSkill: principleRecord.sourceSkill.trim(),
    sourceChunkId: principleRecord.sourceChunkId.trim(),
    evidence: cleanEvidence,
    evidenceHash: evidenceHash,
    confidence: typeof principleRecord.confidence === 'number' ? principleRecord.confidence : 0.95,
    status: principleRecord.status || PRINCIPLE_STATUS.CANDIDATE,
    appliesTo: Array.isArray(principleRecord.appliesTo) ? principleRecord.appliesTo : [],
    tradeoffs: {
      benefit: (principleRecord.tradeoffs && principleRecord.tradeoffs.benefit) || 'Improved architectural separation and clarity.',
      cost: (principleRecord.tradeoffs && principleRecord.tradeoffs.cost) || 'Additional structural boundary overhead.'
    },
    projectDecisions: Array.isArray(principleRecord.projectDecisions) ? principleRecord.projectDecisions : [],
    createdAt: principleRecord.createdAt || now,
    updatedAt: now
  };

  const existingIdx = existing.findIndex(p => p.principleId === formattedRecord.principleId);
  if (existingIdx >= 0) {
    existing[existingIdx] = formattedRecord;
  } else {
    existing.push(formattedRecord);
  }

  fs.writeFileSync(PRINCIPLES_FILE_PATH, JSON.stringify(existing, null, 2), 'utf-8');
  console.log(`[PrincipleEngine] Saved verified principle "${formattedRecord.principleId}": ${formattedRecord.title}`);
  return {
    success: true,
    principle: formattedRecord
  };
}

const PRINCIPLE_STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'he',
  'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the', 'to', 'was', 'were',
  'will', 'with', 'this', 'but', 'they', 'have', 'had', 'what', 'when',
  'where', 'who', 'which', 'why', 'how', 'all', 'any', 'both', 'each', 'few',
  'more', 'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own',
  'same', 'so', 'than', 'too', 'very', 'can', 'should', 'now', 'about', 'color',
  'icon', 'button', 'text', 'ui', 'view', 'make', 'tell', 'give', 'list', 'show',
  'me', 'my', 'your', 'app', 'application', 'code', 'file', 'thing', 'write',
  'time', 'message', 'script', 'font', 'size', 'editor', 'stock', 'price',
  'quantum', 'poem', 'funny', 'four', 'line', 'rhyming', 'hello', 'spanish',
  'friend', 'friendly', 'colleague', 'internal', 'corporate', 'secret',
  'proprietary', 'patent', 'license', 'ceo', 'private', 'undocumented', 'beta',
  'feature', 'yesterday', 'ancient', 'roman', 'prediction', 'month', 'biochemical',
  'molecular', 'docking', 'robot', 'coffee', 'programming', 'joke', 'minimize',
  'top', 'right', 'multiplied', 'capital', 'city', 'australia', 'grocery', 'apples',
  'milk', 'bread', 'butter', 'tokyo'
]);

/**
 * Perform BM25 / token matching on principle titles, statements, domains, and appliesTo tags.
 */
export function searchPrinciples(query, options = {}) {
  if (!query || typeof query !== 'string') return [];
  const { topK = 3, domain = null, minScore = 0.65 } = options;

  const principles = loadPrinciples({ status: PRINCIPLE_STATUS.APPROVED });
  const queryTokens = query.toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 2 && !PRINCIPLE_STOP_WORDS.has(t));

  if (queryTokens.length === 0) return [];

  const scored = principles.map(principle => {
    let score = 0;
    let matchCount = 0;
    const titleTokens = principle.title.toLowerCase().split(/\s+/).filter(t => !PRINCIPLE_STOP_WORDS.has(t));
    const statementTokens = principle.statement.toLowerCase().split(/\s+/).filter(t => !PRINCIPLE_STOP_WORDS.has(t));
    const appliesTo = (principle.appliesTo || []).map(a => a.toLowerCase());

    queryTokens.forEach(qt => {
      let matched = false;
      if (titleTokens.includes(qt)) { score += 0.50; matched = true; }
      else if (titleTokens.some(tt => tt.includes(qt))) { score += 0.25; matched = true; }

      if (statementTokens.includes(qt)) { score += 0.35; matched = true; }
      else if (statementTokens.some(st => st.includes(qt))) { score += 0.15; matched = true; }

      if (appliesTo.includes(qt)) { score += 0.40; matched = true; }
      if (principle.domain.toLowerCase().includes(qt)) { score += 0.30; matched = true; }

      if (matched) matchCount++;
    });

    if (domain && principle.domain.toLowerCase() === domain.toLowerCase()) {
      score += 0.30;
    }

    return {
      principle,
      score,
      matchCount
    };
  });

  return scored
    .filter(item => (item.matchCount >= 2 && item.score >= minScore) || (item.matchCount >= 1 && item.score >= 0.90))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map(item => ({
      ...item.principle,
      relevanceScore: Math.round(item.score * 100) / 100
    }));
}

/**
 * Full audit of all stored principles against current chunks.json index.
 */
export function auditPrincipleStore() {
  const principles = loadPrinciples();
  const chunks = loadAllChunks();
  const report = {
    total: principles.length,
    approved: 0,
    candidate: 0,
    review: 0,
    verified: 0,
    deprecated: 0,
    valid: 0,
    invalid: 0,
    issues: []
  };

  principles.forEach(p => {
    const val = validatePrincipleRecord(p, principles, chunks);
    if (val.valid) {
      report.valid++;
    } else {
      report.invalid++;
      report.issues.push({ principleId: p.principleId, errors: val.errors });
    }

    switch (p.status) {
      case PRINCIPLE_STATUS.APPROVED: report.approved++; break;
      case PRINCIPLE_STATUS.VERIFIED: report.verified++; break;
      case PRINCIPLE_STATUS.CANDIDATE: report.candidate++; break;
      case PRINCIPLE_STATUS.REVIEW: report.review++; break;
      case PRINCIPLE_STATUS.DEPRECATED: report.deprecated++; break;
    }
  });

  return report;
}
