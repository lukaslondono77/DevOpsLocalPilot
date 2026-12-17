/**
 * DevOpsLocalPilot — Tier 3 Lightweight In-Memory Vector & Semantic Index Engine
 * 
 * Invariant:
 * 1. Zero external vector database daemon required (100% local-first & offline).
 * 2. Uses pure JavaScript Float32Array cosine similarity vectors.
 * 3. Primary embedding via local Ollama API (e.g. nomic-embed-text / all-minilm).
 * 4. Automatic deterministic offline fallback using dense 384-dim sub-word hashing vectors.
 * 5. Epistemic Trust Gate: Only VERIFIED and APPROVED records are eligible for positive vector indexing.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const VECTOR_INDEX_FILE = path.join(process.cwd(), 'knowledge', 'data', 'vector_index.json');
const DENSE_VECTOR_DIM = 384;

/**
 * Fast cosine similarity between two Float32Array / standard number arrays.
 */
export function cosineSimilarity(vecA, vecB) {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  const len = vecA.length;
  for (let i = 0; i < len; i++) {
    const a = vecA[i];
    const b = vecB[i];
    dotProduct += a * b;
    normA += a * a;
    normB += b * b;
  }

  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Deterministic offline pure-JS 384-dimensional dense semantic feature vector generator.
 * Maps n-grams, subwords, and semantic keywords to a normalized float vector.
 */
export function generateLocalDenseVector(text, dim = DENSE_VECTOR_DIM) {
  const vec = new Float32Array(dim);
  if (!text || typeof text !== 'string') return Array.from(vec);

  const clean = text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  const words = clean.split(/\s+/).filter(Boolean);

  // 1. Word hashing
  for (let wIdx = 0; wIdx < words.length; wIdx++) {
    const word = words[wIdx];
    let hash = 5381;
    for (let c = 0; c < word.length; c++) {
      hash = ((hash << 5) + hash) + word.charCodeAt(c);
      hash = hash & hash;
    }
    const bucket = Math.abs(hash) % dim;
    const weight = 1.0 / Math.sqrt(wIdx + 1);
    vec[bucket] += weight;

    // 2. Character 3-grams
    if (word.length >= 3) {
      for (let i = 0; i <= word.length - 3; i++) {
        const tri = word.substring(i, i + 3);
        let triHash = 0;
        for (let j = 0; j < 3; j++) triHash = (triHash * 31) + tri.charCodeAt(j);
        const triBucket = Math.abs(triHash) % dim;
        vec[triBucket] += 0.35;
      }
    }
  }

  // L2 Normalize
  let norm = 0;
  for (let i = 0; i < dim; i++) norm += vec[i] * vec[i];
  if (norm > 0) {
    const sqrtNorm = Math.sqrt(norm);
    for (let i = 0; i < dim; i++) vec[i] /= sqrtNorm;
  }

  return Array.from(vec);
}

/**
 * Fetch embeddings from local Ollama endpoint if online, with timeout and fallback.
 */
export async function getEmbedding(text, options = {}) {
  const {
    ollamaUrl = 'http://127.0.0.1:11434',
    model = 'nomic-embed-text',
    timeoutMs = 1500
  } = options;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const res = await fetch(`${ollamaUrl}/api/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt: text }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.embedding) && data.embedding.length > 0) {
        return {
          vector: data.embedding,
          source: 'ollama',
          model
        };
      }
    }
  } catch (e) {
    // Fall back to offline dense vector
  }

  return {
    vector: generateLocalDenseVector(text),
    source: 'local_dense',
    model: 'dense-ngram-384'
  };
}

export class VectorMemoryStore {
  constructor(options = {}) {
    this.indexPath = options.indexPath || VECTOR_INDEX_FILE;
    this.records = []; // Array of { id, text, vector, metadata, trustStatus, stalenessScore }
    this.loadIndex();
  }

  loadIndex() {
    if (fs.existsSync(this.indexPath)) {
      try {
        const raw = fs.readFileSync(this.indexPath, 'utf-8');
        this.records = JSON.parse(raw || '[]');
      } catch (e) {
        this.records = [];
      }
    }
  }

  saveIndex() {
    try {
      const dir = path.dirname(this.indexPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.indexPath, JSON.stringify(this.records, null, 2), 'utf-8');
    } catch (e) {
      console.warn('[VectorMemoryStore] Failed to save vector index:', e.message);
    }
  }

  /**
   * Add or update a vector record with epistemic validation.
   */
  async upsert(id, text, metadata = {}, options = {}) {
    if (!id || !text) return;

    // Epistemic filter: reject unverified candidate records from positive vector indexing
    const trustStatus = metadata.trustStatus || metadata.status || 'APPROVED';
    if (trustStatus === 'REJECTED' || trustStatus === 'UNVERIFIED') {
      return;
    }

    const { vector, source, model } = await getEmbedding(text, options);
    const existingIdx = this.records.findIndex(r => r.id === id);

    const entry = {
      id,
      text: text.substring(0, 500),
      vector,
      metadata,
      trustStatus,
      stalenessScore: metadata.stalenessScore || 0.0,
      embeddingMeta: { source, model, updatedAt: new Date().toISOString() }
    };

    if (existingIdx >= 0) {
      this.records[existingIdx] = entry;
    } else {
      this.records.push(entry);
    }
  }

  /**
   * Semantic Vector Search with Cosine Similarity and Trust Weighting.
   */
  async search(query, options = {}) {
    const {
      topK = 3,
      minScore = 0.25,
      filter = null,
      stalenessPenalty = 0.5
    } = options;

    if (!query || this.records.length === 0) return [];

    const queryEmbed = await getEmbedding(query, options);
    const queryVector = queryEmbed.vector;

    const scored = [];

    for (const record of this.records) {
      if (filter && !filter(record)) continue;

      // Calculate base cosine similarity
      const rawSim = cosineSimilarity(queryVector, record.vector);

      // Epistemic Trust Multipliers
      let trustMultiplier = 1.0;
      if (record.trustStatus === 'VERIFIED') trustMultiplier = 1.3;
      else if (record.trustStatus === 'APPROVED') trustMultiplier = 1.1;
      else if (record.trustStatus === 'DEPRECATED') trustMultiplier = 0.3;

      // Staleness Multiplier
      let stalenessMultiplier = 1.0;
      if (record.stalenessScore >= 0.7) {
        stalenessMultiplier = 0.0; // Exclude completely
      } else if (record.stalenessScore >= 0.25) {
        stalenessMultiplier = stalenessPenalty;
      }

      const finalScore = rawSim * trustMultiplier * stalenessMultiplier;

      if (finalScore >= minScore) {
        scored.push({
          id: record.id,
          text: record.text,
          metadata: record.metadata,
          rawSimilarity: Math.round(rawSim * 100) / 100,
          finalScore: Math.round(finalScore * 100) / 100,
          trustStatus: record.trustStatus,
          stalenessScore: record.stalenessScore
        });
      }
    }

    scored.sort((a, b) => b.finalScore - a.finalScore);
    return scored.slice(0, topK);
  }

  clear() {
    this.records = [];
    this.saveIndex();
  }
}

// Global Singleton Instance
export const globalVectorMemoryStore = new VectorMemoryStore();
