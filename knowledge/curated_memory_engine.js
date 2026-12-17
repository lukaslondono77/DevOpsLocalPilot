import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const CURATED_FILE_PATH = path.join(process.cwd(), '.sessions', 'curated_knowledge.json');

export const SOURCE_TYPES = {
  OREILLY: 'oreilly',
  OFFICIAL_DOCS: 'official_docs',
  WEB: 'web',
  USER: 'user',
  PROJECT: 'project',
  USER_CORRECTION: 'user_correction'
};

export const TRUST_STATUS = {
  CANDIDATE: 'CANDIDATE',
  APPROVED: 'APPROVED',
  VERIFIED: 'VERIFIED',
  DEPRECATED: 'DEPRECATED',
  REJECTED: 'REJECTED'
};

export const TRUST_WEIGHTS = {
  VERIFIED: 1.3,
  APPROVED: 1.1,
  CANDIDATE: 0.8,
  DEPRECATED: 0.2,
  REJECTED: 0.0
};

function computeHash(str) {
  return crypto.createHash('sha256').update(str || '').digest('hex');
}

function ensureCuratedStore() {
  const dir = path.dirname(CURATED_FILE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(CURATED_FILE_PATH)) {
    fs.writeFileSync(CURATED_FILE_PATH, JSON.stringify([], null, 2), 'utf-8');
  }
}

/**
 * Load all curated knowledge records with conflict annotation.
 */
export function loadCuratedKnowledgeStore() {
  ensureCuratedStore();
  try {
    const raw = fs.readFileSync(CURATED_FILE_PATH, 'utf-8');
    const records = JSON.parse(raw || '[]');

    // Detect Conflicts by normalized Topic / Title & Key Value
    const topicMap = {};
    for (const rec of records) {
      if (rec.trust.status === TRUST_STATUS.REJECTED || rec.trust.status === TRUST_STATUS.DEPRECATED) {
        continue;
      }
      const key = (rec.topics && rec.topics[0] ? rec.topics[0] : rec.title || 'General').toLowerCase().trim();
      if (!topicMap[key]) topicMap[key] = [];
      topicMap[key].push(rec);
    }

    const conflictRecordIds = new Set();
    for (const [key, group] of Object.entries(topicMap)) {
      if (group.length < 2) continue;

      // Extract pricing or key statements
      const values = group.map(r => {
        const valMatch = (r.content || '').match(/\$(\d+\.\d+)/);
        return valMatch ? parseFloat(valMatch[1]) : (r.summary || r.content).substring(0, 50).toLowerCase();
      });

      const uniqueVals = [...new Set(values)];
      if (uniqueVals.length > 1) {
        group.forEach(r => conflictRecordIds.add(r.id));
      }
    }

    return records.map(r => ({
      ...r,
      hasConflict: conflictRecordIds.has(r.id)
    }));
  } catch (err) {
    console.error('Error loading curated knowledge store:', err.message);
    return [];
  }
}

/**
 * Create or propose a normalized Knowledge Record.
 */
export function saveCuratedKnowledgeRecord(options = {}) {
  ensureCuratedStore();
  const explicitStatus = options.status !== undefined 
    ? options.status 
    : (options.trust && options.trust.status !== undefined ? options.trust.status : TRUST_STATUS.CANDIDATE);
  const explicitScore = options.score !== undefined 
    ? options.score 
    : (options.trust && options.trust.score !== undefined ? options.trust.score : 0.8);
  const explicitApprovedBy = options.approvedBy !== undefined 
    ? options.approvedBy 
    : (options.trust && options.trust.approvedBy !== undefined ? options.trust.approvedBy : 'system');

  const {
    id = null,
    title = 'Untitled Knowledge Item',
    content = '',
    summary = '',
    sourceType = SOURCE_TYPES.USER,
    sourceName = 'User Input',
    sourceUrl = null,
    sourceFile = null,
    author = null,
    section = null,
    status = explicitStatus,
    score = explicitScore,
    approvedBy = explicitApprovedBy,
    tags = [],
    topics = ['general'],
    supersedes = null
  } = options;

  const records = loadCuratedKnowledgeStore();
  const cleanContent = (content || '').trim();
  const contentHash = computeHash(`${title}:${cleanContent}:${sourceType}`);

  // Check if hash exists
  const existingIndex = records.findIndex(r => r.hash === contentHash || (id && r.id === id));

  const now = new Date().toISOString();

  let record;
  if (existingIndex >= 0) {
    const prev = records[existingIndex];
    record = {
      ...prev,
      title: title || prev.title,
      content: cleanContent || prev.content,
      summary: summary || prev.summary || cleanContent.substring(0, 100),
      source: {
        type: sourceType || prev.source?.type,
        name: sourceName || prev.source?.name,
        url: sourceUrl || prev.source?.url,
        file: sourceFile || prev.source?.file,
        author: author || prev.source?.author,
        section: section || prev.source?.section
      },
      trust: {
        status: status || prev.trust?.status,
        score: score || prev.trust?.score,
        approvedBy: approvedBy || prev.trust?.approvedBy,
        approvedAt: status === TRUST_STATUS.APPROVED || status === TRUST_STATUS.VERIFIED ? now : prev.trust?.approvedAt,
        verifiedAt: status === TRUST_STATUS.VERIFIED ? now : prev.trust?.verifiedAt
      },
      timestamps: {
        ...prev.timestamps,
        updatedAt: now,
        lastReviewedAt: now
      },
      version: (prev.version || 1) + 1,
      tags: [...new Set([...(prev.tags || []), ...tags])],
      topics: [...new Set([...(prev.topics || []), ...topics])],
      hash: contentHash,
      supersedes: supersedes || prev.supersedes
    };
    records[existingIndex] = record;
  } else {
    record = {
      id: id || `know-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      title: title,
      content: cleanContent,
      summary: summary || cleanContent.substring(0, 100),
      source: {
        type: sourceType,
        name: sourceName,
        url: sourceUrl,
        file: sourceFile,
        author: author,
        section: section
      },
      trust: {
        status: status,
        score: score,
        approvedBy: approvedBy,
        approvedAt: status === TRUST_STATUS.APPROVED || status === TRUST_STATUS.VERIFIED ? now : null,
        verifiedAt: status === TRUST_STATUS.VERIFIED ? now : null
      },
      timestamps: {
        createdAt: now,
        updatedAt: now,
        lastReviewedAt: now
      },
      version: 1,
      tags: tags.length ? tags : ['knowledge'],
      topics: topics.length ? topics : ['general'],
      hash: contentHash,
      supersedes: supersedes,
      supersededBy: null
    };
    records.unshift(record);
  }

  fs.writeFileSync(CURATED_FILE_PATH, JSON.stringify(records, null, 2), 'utf-8');
  return { success: true, record };
}

/**
 * Review & update status of a knowledge record (APPROVE, VERIFY, REJECT, DEPRECATE).
 */
export function reviewCuratedKnowledgeRecord(recordId, newStatus, reviewer = 'user', note = '') {
  ensureCuratedStore();
  const records = loadCuratedKnowledgeStore();
  const idx = records.findIndex(r => r.id === recordId);
  if (idx < 0) {
    return { success: false, error: 'Record not found' };
  }

  const now = new Date().toISOString();
  const item = records[idx];

  item.trust.status = newStatus;
  item.trust.approvedBy = reviewer;
  item.timestamps.updatedAt = now;
  item.timestamps.lastReviewedAt = now;

  if (newStatus === TRUST_STATUS.APPROVED || newStatus === TRUST_STATUS.VERIFIED) {
    item.trust.approvedAt = now;
  }
  if (newStatus === TRUST_STATUS.VERIFIED) {
    item.trust.verifiedAt = now;
  }

  item.version = (item.version || 1) + 1;
  records[idx] = item;

  fs.writeFileSync(CURATED_FILE_PATH, JSON.stringify(records, null, 2), 'utf-8');
  return { success: true, record: item };
}

/**
 * Get summary stats for Curated Knowledge Base.
 */
export function getCuratedKnowledgeSummary() {
  const records = loadCuratedKnowledgeStore();
  const stats = {
    total: records.length,
    candidates: 0,
    approved: 0,
    verified: 0,
    deprecated: 0,
    rejected: 0,
    conflicts: 0
  };

  records.forEach(r => {
    if (r.hasConflict) stats.conflicts++;
    switch (r.trust.status) {
      case TRUST_STATUS.CANDIDATE: stats.candidates++; break;
      case TRUST_STATUS.APPROVED: stats.approved++; break;
      case TRUST_STATUS.VERIFIED: stats.verified++; break;
      case TRUST_STATUS.DEPRECATED: stats.deprecated++; break;
      case TRUST_STATUS.REJECTED: stats.rejected++; break;
    }
  });

  return stats;
}
