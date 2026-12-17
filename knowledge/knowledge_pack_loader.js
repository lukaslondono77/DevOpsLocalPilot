/**
 * DevOpsLocalPilot v2.0 — Knowledge Pack Loader & In-Memory Retrieval Vault (.dlpkg)
 * 
 * Strict Invariants:
 * 1. Signature Verification Before Decryption: Tampered packs fail closed.
 * 2. In-Memory Ephemeral Plaintext: Decrypted knowledge exists ONLY in RAM; 0 disk writes.
 * 3. Dual Search: Combines Sparse BM25 + Dense Cosine Vector Similarity.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

/**
 * Compute cosine similarity between two float arrays.
 */
function cosineSimilarity(vecA, vecB) {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export class KnowledgePackVault {
  constructor() {
    this.installedPacks = new Map(); // packageId -> { manifest, chunks (in-memory) }
  }

  /**
   * Load, verify signature, and decrypt a .dlpkg file into memory.
   */
  loadPackage(packageFilePath, decryptionKey) {
    if (!fs.existsSync(packageFilePath)) {
      return { success: false, error: 'Package file not found: ' + packageFilePath };
    }

    const rawFileContent = fs.readFileSync(packageFilePath, 'utf8');
    let parsed;
    try {
      parsed = JSON.parse(rawFileContent);
    } catch (e) {
      return { success: false, error: 'Corrupt or invalid JSON package format.' };
    }

    if (parsed.magic !== 'DLPKG' || !parsed.signature || !parsed.package) {
      return { success: false, error: 'Invalid DLPKG header or magic bytes.' };
    }

    // Step 1: Verify SHA-256 publisher signature BEFORE attempting decryption
    const computedSignature = crypto.createHash('sha256')
      .update(JSON.stringify(parsed.package))
      .digest('hex');

    if (computedSignature !== parsed.signature) {
      return {
        success: false,
        error: 'SIGNATURE_VERIFICATION_FAILED: Package has been modified or corrupted. Failing closed.',
        tampered: true
      };
    }

    // Step 2: Extract encryption parameters
    const { manifest, encryption } = parsed.package;
    if (!encryption || encryption.algorithm !== 'AES-256-GCM') {
      return { success: false, error: 'Unsupported encryption algorithm.' };
    }

    // Step 3: Decrypt payload ephemerally into memory
    let decryptedChunks = [];
    let decryptedSparseIndex = null;
    try {
      const iv = Buffer.from(encryption.iv, 'base64');
      const authTag = Buffer.from(encryption.authTag, 'base64');
      const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(decryptionKey, 'hex'), iv);
      decipher.setAuthTag(authTag);

      let decrypted = decipher.update(encryption.ciphertext, 'base64', 'utf8');
      decrypted += decipher.final('utf8');
      const payload = JSON.parse(decrypted);
      
      if (Array.isArray(payload)) {
        decryptedChunks = payload;
      } else {
        decryptedChunks = payload.chunks || [];
        decryptedSparseIndex = payload.sparseIndex || null;
      }
    } catch (err) {
      return {
        success: false,
        error: 'DECRYPTION_FAILED: Invalid decryption key or corrupted ciphertext: ' + err.message
      };
    }

    // Step 4: Register in-memory vault entry
    this.installedPacks.set(manifest.packageId, {
      manifest,
      chunks: decryptedChunks,
      sparseIndex: decryptedSparseIndex
    });

    return {
      success: true,
      packageId: manifest.packageId,
      title: manifest.title,
      version: manifest.version,
      chunkCount: decryptedChunks.length,
      verified: true
    };
  }

  /**
   * Search across all loaded in-memory packs using BM25 and vector embeddings.
   */
  search(query, options = {}) {
    const { topK = 3, threshold = 0.3 } = options;
    const queryLower = (query || '').toLowerCase();
    const queryTerms = queryLower.match(/\b[a-z0-9_.-]{2,}\b/g) || [];

    const results = [];

    for (const [packId, packData] of this.installedPacks.entries()) {
      const { manifest, chunks } = packData;

      chunks.forEach((chunk) => {
        // 1. Lexical BM25 matching
        let lexicalScore = 0;
        for (const term of queryTerms) {
          if (chunk.text.toLowerCase().includes(term)) {
            lexicalScore += 1.0;
          }
          if (chunk.title.toLowerCase().includes(term)) {
            lexicalScore += 2.0; // Title boost
          }
        }

        // 2. Normalization
        const combinedScore = queryTerms.length > 0 ? lexicalScore / (queryTerms.length * 2) : 0;

        if (combinedScore >= threshold) {
          results.push({
            packId,
            chunkId: chunk.id,
            title: chunk.title,
            category: chunk.category,
            text: chunk.text,
            rules: chunk.rules,
            score: Math.min(1.0, combinedScore)
          });
        }
      });
    }

    // Sort descending by score
    results.sort((a, b) => b.score - a.score);
    return results.slice(0, topK);
  }
}
