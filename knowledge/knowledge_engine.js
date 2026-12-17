import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { loadCuratedKnowledgeStore, TRUST_STATUS, TRUST_WEIGHTS } from './curated_memory_engine.js';
import { rerankHybridResults } from './hybrid_reranker.js';
import { searchPrinciples } from './principle_engine.js';
import { getTier1EmbeddedPrompt } from './embedded_core_knowledge.js';
import { globalHotMemoryCache } from './hot_memory_cache.js';
import { globalVectorMemoryStore } from './vector_memory_engine.js';
import { KnowledgePackVault } from './knowledge_pack_loader.js';

let defaultKnowledgeVault = null;

export function getDefaultKnowledgeVault() {
  if (defaultKnowledgeVault) return defaultKnowledgeVault;
  defaultKnowledgeVault = new KnowledgePackVault();
  
  const corePkgPath = path.join(process.cwd(), 'knowledge', 'core_knowledge.dlpkg');
  const coreKeyPath = path.join(process.cwd(), 'knowledge', 'core_knowledge.dlkey');
  
  if (fs.existsSync(corePkgPath) && fs.existsSync(coreKeyPath)) {
    try {
      const keyData = JSON.parse(fs.readFileSync(coreKeyPath, 'utf8'));
      defaultKnowledgeVault.loadPackage(corePkgPath, keyData.key);
    } catch (e) {
      console.warn('Could not auto-load core_knowledge.dlpkg:', e.message);
    }
  }
  return defaultKnowledgeVault;
}

// Default Persona -> Skills Preference Mapping
export const PERSONA_SKILL_MAP = {
  architect: [
    'aws-cdk-oreilly',
    'kubernetes-patterns-oreilly',
    'building-microservices-oreilly',
    'designing-data-intensive-apps',
    'event-driven-systems-oreilly',
    'google-sre-book',
    'database-internals-oreilly',
    'cloud-finops-oreilly',
    'web-scraping-architecture',
    'cross-session-episodic-memory'
  ],
  devops: [
    'kubernetes-patterns-oreilly',
    'terraform-up-and-running',
    'container-security-oreilly',
    'aws-tutorials-dojo',
    'google-sre-book',
    'unix-linux-sysadmin-handbook',
    'aws-cdk-oreilly',
    'web-scraping-architecture',
    'cross-session-episodic-memory'
  ],
  developer: [
    'building-microservices-oreilly',
    'database-internals-oreilly',
    'designing-data-intensive-apps',
    'event-driven-systems-oreilly',
    'kubernetes-patterns-oreilly',
    'web-scraping-architecture',
    'cross-session-episodic-memory'
  ],
  estimator: [
    'cloud-finops-oreilly',
    'aws-cdk-oreilly',
    'aws-tutorials-dojo'
  ],
  agent: [] // All skills enabled with equal weight
};

// Common English Stop Words for BM25 Tokenization
const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'he',
  'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the', 'to', 'was', 'were',
  'will', 'with', 'the', 'this', 'but', 'they', 'have', 'had', 'what', 'when',
  'where', 'who', 'which', 'why', 'how', 'all', 'any', 'both', 'each', 'few',
  'more', 'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own',
  'same', 'so', 'than', 'too', 'very', 'can', 'should', 'now', 'about', 'write',
  'short', 'poem', 'make', 'tell', 'give', 'list', 'show', 'me', 'my', 'your'
]);

/**
 * Tokenize and normalize text into searchable terms.
 */
export function tokenizeText(text) {
  if (!text) return [];
  const rawTokens = text.toLowerCase()
    .replace(/[^\w\s\-\.]/g, ' ')
    .split(/\s+/);
  
  const tokens = [];
  for (const token of rawTokens) {
    const clean = token.replace(/^[\.\-]+|[\.\-]+$/g, '');
    if (clean.length > 1 && !STOP_WORDS.has(clean)) {
      tokens.push(clean);

      // Doctrinal Synonym & Stemming Expansions
      if (['save', 'saved', 'saving', 'salvation'].includes(clean)) {
        tokens.push('salvation', 'saved', 'save');
      } else if (['baptize', 'baptized', 'baptizing', 'baptism'].includes(clean)) {
        tokens.push('baptism', 'baptized', 'baptize');
      } else if (['god', 'lord', 'jesus', 'christ'].includes(clean)) {
        tokens.push('god', 'jesus', 'christ', 'lord');
      }
    }
  }
  return [...new Set(tokens)];
}

/**
 * Calculate SHA-256 hash of string or buffer.
 */
export function computeHash(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

/**
 * Recursively discover all usable knowledge files under skills directory.
 */
export function discoverSources(skillsDir) {
  let results = [];
  if (Array.isArray(skillsDir)) {
    for (const dir of skillsDir) {
      results = results.concat(discoverSources(dir));
    }
    return results;
  }
  if (!skillsDir || !fs.existsSync(skillsDir)) return results;

  const entries = fs.readdirSync(skillsDir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(skillsDir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(discoverSources(fullPath));
    } else {
      const ext = path.extname(entry.name).toLowerCase();
      if (['.md', '.txt', '.json', '.pdf', '.epub'].includes(ext)) {
        results.push(fullPath);
      }
    }
  }
  return results;
}

/**
 * Extract title, author, and section headers from Markdown content.
 */
export function parseMarkdownMetadata(filePath, rawContent) {
  const fileName = path.basename(filePath, path.extname(filePath));
  let title = fileName;
  let author = 'Unknown Author';

  const titleMatch = rawContent.match(/^#\s+(.+)$/m);
  if (titleMatch) title = titleMatch[1].trim();

  const authorMatch = rawContent.match(/Author[s]?:\s*(.+)$/im) || rawContent.match(/by\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)/m);
  if (authorMatch) author = authorMatch[1].trim();

  return { title, author };
}

/**
 * Split text into semantic chunks by headers and paragraph bounds.
 */
export function chunkDocument(filePath, rawContent, maxChunkChars = 1500) {
  const { title: bookTitle, author } = parseMarkdownMetadata(filePath, rawContent);
  const relPath = path.relative(process.cwd(), filePath);
  const fileHash = computeHash(rawContent);

  const sections = rawContent.split(/\n(?=#{1,3}\s+)/);
  const chunks = [];
  let chunkIndex = 0;

  for (const section of sections) {
    const headerMatch = section.match(/^(#{1,3})\s+(.+)$/m);
    const sectionTitle = headerMatch ? headerMatch[2].trim() : 'General Reference';

    let cleanText = section.replace(/^(#{1,3})\s+.+$/gm, '').trim();
    if (!cleanText) continue;

    if (cleanText.length <= maxChunkChars) {
      chunks.push({
        chunkId: `${path.basename(filePath, path.extname(filePath))}-chunk-${++chunkIndex}`,
        source: relPath,
        skillName: path.basename(path.dirname(filePath)),
        bookTitle,
        author,
        section: sectionTitle,
        content: cleanText,
        wordCount: cleanText.split(/\s+/).length,
        fileHash
      });
    } else {
      const paragraphs = cleanText.split(/\n\s*\n/);
      let currentChunk = '';

      for (const para of paragraphs) {
        if ((currentChunk + '\n\n' + para).length > maxChunkChars && currentChunk) {
          chunks.push({
            chunkId: `${path.basename(filePath, path.extname(filePath))}-chunk-${++chunkIndex}`,
            source: relPath,
            skillName: path.basename(path.dirname(filePath)),
            bookTitle,
            author,
            section: sectionTitle,
            content: currentChunk.trim(),
            wordCount: currentChunk.trim().split(/\s+/).length,
            fileHash
          });
          currentChunk = para;
        } else {
          currentChunk += (currentChunk ? '\n\n' : '') + para;
        }
      }

      if (currentChunk.trim()) {
        chunks.push({
          chunkId: `${path.basename(filePath, path.extname(filePath))}-chunk-${++chunkIndex}`,
          source: relPath,
          skillName: path.basename(path.dirname(filePath)),
          bookTitle,
          author,
          section: sectionTitle,
          content: currentChunk.trim(),
          wordCount: currentChunk.trim().split(/\s+/).length,
          fileHash
        });
      }
    }
  }

  return chunks;
}

/**
 * Build inverted BM25 index across all discovered files in skills directory.
 */
export async function buildKnowledgeIndex(
  skillsDir = path.join(process.cwd(), '.agents', 'skills'),
  outputDir = path.join(process.cwd(), 'knowledge', 'data')
) {
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const metadataFile = path.join(outputDir, 'metadata.json');
  const chunksFile = path.join(outputDir, 'chunks.json');
  const indexFile = path.join(outputDir, 'index.json');

  let existingMeta = { files: {}, totalChunks: 0, indexedAt: null };
  if (fs.existsSync(metadataFile)) {
    try {
      existingMeta = JSON.parse(fs.readFileSync(metadataFile, 'utf-8'));
    } catch (e) {
      existingMeta = { files: {}, totalChunks: 0, indexedAt: null };
    }
  }

  const sourceFiles = discoverSources(skillsDir);
  let allChunks = [];
  const updatedMetaFiles = {};
  let changedCount = 0;
  let skippedCount = 0;

  for (const file of sourceFiles) {
    const rawContent = fs.readFileSync(file, 'utf-8');
    const hash = computeHash(rawContent);
    const relPath = path.relative(process.cwd(), file);

    if (existingMeta.files[relPath] && existingMeta.files[relPath].hash === hash && fs.existsSync(chunksFile)) {
      skippedCount++;
    } else {
      changedCount++;
    }

    const docChunks = chunkDocument(file, rawContent);
    allChunks = allChunks.concat(docChunks);

    updatedMetaFiles[relPath] = {
      hash,
      chunks: docChunks.length,
      indexedAt: new Date().toISOString()
    };
  }

  // Deduplicate chunks by chunkHash
  const seenHashes = new Set();
  const uniqueChunks = [];
  for (const chunk of allChunks) {
    const hash = computeHash(chunk.content);
    if (!seenHashes.has(hash)) {
      seenHashes.add(hash);
      uniqueChunks.push({ ...chunk, chunkHash: hash });
    }
  }

  allChunks = uniqueChunks;

  // Build Inverted BM25 Index
  const invertedIndex = {};
  let totalWords = 0;

  allChunks.forEach((chunk, docIdx) => {
    const tokens = tokenizeText(`${chunk.bookTitle} ${chunk.section} ${chunk.content}`);
    totalWords += tokens.length;

    const termFreqs = {};
    for (const token of tokens) {
      termFreqs[token] = (termFreqs[token] || 0) + 1;
    }

    for (const [token, count] of Object.entries(termFreqs)) {
      if (!invertedIndex[token]) {
        invertedIndex[token] = {};
      }
      invertedIndex[token][docIdx] = count;
    }
  });

  const avgdl = allChunks.length > 0 ? totalWords / allChunks.length : 100;

  const newMeta = {
    files: updatedMetaFiles,
    totalDocuments: sourceFiles.length,
    totalChunks: allChunks.length,
    indexedAt: new Date().toISOString()
  };

  fs.writeFileSync(metadataFile, JSON.stringify(newMeta, null, 2), 'utf-8');
  fs.writeFileSync(chunksFile, JSON.stringify(allChunks, null, 2), 'utf-8');
  fs.writeFileSync(indexFile, JSON.stringify({ avgdl, totalDocs: allChunks.length, invertedIndex }, null, 2), 'utf-8');

  return {
    success: true,
    stats: {
      discovered: sourceFiles.length,
      processed: changedCount,
      skipped: skippedCount,
      chunks: allChunks.length,
      terms: Object.keys(invertedIndex).length,
      errors: 0
    }
  };
}

/**
 * Search the Knowledge Base (O'Reilly + Local Curated Memory) using BM25 with Trust Weighting.
 */
export function searchKnowledge(query, options = {}, outputDir) {
  const dataDir = outputDir || path.join(process.cwd(), 'knowledge', 'data');
  const metadataFile = path.join(dataDir, 'metadata.json');
  const chunksFile = path.join(dataDir, 'chunks.json');
  const indexFile = path.join(dataDir, 'index.json');

  const effectiveMinScore = (options.prioritySkill || options.minScore !== undefined)
    ? (options.minScore ?? 0.1)
    : 0.5;

  const {
    topK = 3,
    minScore = effectiveMinScore,
    maxChars = 2800,
    persona = 'agent',
    skillFilter = null,
    includeCandidates = false
  } = options;

  const queryTokens = tokenizeText(query);
  if (queryTokens.length === 0) return [];

  const results = [];

  // --- 1. SEARCH O'REILLY INDEX ---
  if (fs.existsSync(metadataFile) && fs.existsSync(chunksFile) && fs.existsSync(indexFile)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metadataFile, 'utf-8'));
      const allChunks = JSON.parse(fs.readFileSync(chunksFile, 'utf-8'));
      const indexData = JSON.parse(fs.readFileSync(indexFile, 'utf-8'));

      const invertedIndex = indexData.invertedIndex || {};
      const avgdl = indexData.avgdl || 100;
      const totalDocs = allChunks.length;
      const k1 = 1.2;
      const b = 0.75;

      const preferredSkills = new Set(PERSONA_SKILL_MAP[persona] || []);
      const scores = new Array(totalDocs).fill(0);

      for (const token of queryTokens) {
        if (!invertedIndex[token]) continue;

        const postings = invertedIndex[token];
        const df = Object.keys(postings).length;
        const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));

        for (const [docIdxStr, tf] of Object.entries(postings)) {
          const docIdx = parseInt(docIdxStr, 10);
          const chunk = allChunks[docIdx];
          if (!chunk) continue;

          const docLen = chunk.wordCount || 100;
          const tfComponent = (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (docLen / avgdl)));
          let termScore = idf * tfComponent;

          if (preferredSkills.has(chunk.skillName)) {
            termScore *= 1.25;
          }

          scores[docIdx] += termScore;
        }
      }

      for (let i = 0; i < totalDocs; i++) {
        const score = scores[i];
        if (score >= minScore) {
          const chunk = allChunks[i];
          if (!skillFilter || skillFilter.includes(chunk.skillName)) {
            results.push({
              chunkId: chunk.chunkId,
              source: chunk.source,
              skillName: chunk.skillName,
              bookTitle: chunk.bookTitle,
              author: chunk.author,
              section: chunk.section,
              score: Math.round(score * 100) / 100,
              content: chunk.content,
              trustStatus: TRUST_STATUS.APPROVED,
              sourceType: 'oreilly'
            });
          }
        }
      }
    } catch (e) {
      console.warn('O\'Reilly search index warning:', e.message);
    }
  }

  // --- 2. SEARCH LOCAL CURATED MEMORY ---
  try {
    const curatedRecords = loadCuratedKnowledgeStore();
    for (const rec of curatedRecords) {
      const status = rec.trust ? rec.trust.status : TRUST_STATUS.APPROVED;

      if (status === TRUST_STATUS.REJECTED || status === TRUST_STATUS.DEPRECATED) continue;
      if (status === TRUST_STATUS.CANDIDATE && !includeCandidates) continue;

      const textToSearch = `${rec.title} ${rec.summary} ${rec.content} ${(rec.tags || []).join(' ')} ${(rec.topics || []).join(' ')}`;
      const recordTokens = tokenizeText(textToSearch);
      if (recordTokens.length === 0) continue;

      let tokenMatches = 0;
      for (const token of queryTokens) {
        if (recordTokens.includes(token)) {
          tokenMatches++;
        }
      }

      const matchRatio = queryTokens.length > 0 ? tokenMatches / queryTokens.length : 0;
      if (tokenMatches >= Math.min(2, queryTokens.length) || matchRatio >= 0.33) {
        const baseScore = matchRatio * 15.0;
        const trustMultiplier = TRUST_WEIGHTS[status] || 1.0;
        const finalScore = Math.round(baseScore * trustMultiplier * 100) / 100;

        if (finalScore >= minScore) {
          results.push({
            chunkId: rec.id,
            source: rec.source ? rec.source.name : 'Local Curated Memory',
            skillName: 'curated-memory',
            bookTitle: rec.title,
            author: rec.source ? rec.source.author : 'User/System Verified',
            section: (rec.topics || []).join(', ') || 'Local Knowledge',
            score: finalScore,
            content: `[Source: ${rec.source ? rec.source.name : 'Local Memory'} | Status: ${status}]\n${rec.content}`,
            trustStatus: status,
            sourceType: rec.source ? rec.source.type : 'user'
          });
        }
      }
    }
  } catch (e) {
    console.warn('Curated memory search warning:', e.message);
  }

  // --- 2b. SEARCH INSTALLED COMPILED KNOWLEDGE PACKS (.dlpkg) ---
  try {
    const vault = getDefaultKnowledgeVault();
    const packResults = vault.search(query, { topK: 3 });
    for (const r of packResults) {
      results.push({
        chunkId: r.chunkId,
        source: 'Compiled Knowledge Pack (' + r.packId + ')',
        skillName: 'compiled-knowledge-pack',
        bookTitle: r.title,
        author: 'DevOps Standards Authority',
        section: r.category || 'Security Standards',
        score: Math.round(r.score * 15.0 * 100) / 100,
        content: `[Authoritative Standard: ${r.title}]\n${r.text}\nRules: ${JSON.stringify(r.rules)}`,
        trustStatus: 'VERIFIED',
        sourceType: 'compiled_pack'
      });
    }
  } catch (err) {
    console.warn('Warning searching compiled knowledge vault:', err.message);
  }

  // --- 2c. SEARCH OPEN-SOURCE PUBLIC KNOWLEDGE GUIDES (knowledge/public/*.md) ---
  try {
    const publicDir = path.join(process.cwd(), 'knowledge', 'public');
    if (fs.existsSync(publicDir)) {
      const publicFiles = fs.readdirSync(publicDir).filter(f => f.endsWith('.md') && f.toLowerCase() !== 'readme.md');
      for (const file of publicFiles) {
        const content = fs.readFileSync(path.join(publicDir, file), 'utf-8');
        const docTokens = new Set(tokenizeText(`${file} ${content}`));
        let matches = 0;
        for (const token of queryTokens) {
          if (docTokens.has(token)) matches++;
        }
        const matchRatio = queryTokens.length > 0 ? matches / queryTokens.length : 0;
        if (matches >= Math.min(2, queryTokens.length) || matchRatio >= 0.33) {
          const finalScore = Math.round(matchRatio * 14.0 * 100) / 100;
          if (finalScore >= minScore) {
            const titleLine = (content.split('\n').find(l => l.startsWith('# ')) || file).replace(/^#\s+/, '').trim();
            results.push({
              chunkId: `public:${file}`,
              source: `Open Public Guide (${file})`,
              skillName: 'public-open-knowledge',
              bookTitle: titleLine,
              author: 'DevOpsLocalPilot Open Docs',
              section: 'Open Architecture Reference',
              score: finalScore,
              content: content.slice(0, 1200),
              trustStatus: TRUST_STATUS.APPROVED,
              sourceType: 'public_open_guide'
            });
          }
        }
      }
    }
  } catch (err) {
    console.warn('Warning searching public open knowledge guides:', err.message);
  }

  // --- 3. HYBRID VECTOR RERANKING & BUDGETING ---
  const reranked = rerankHybridResults(query, results, { topK });

  const topResults = [];
  let currentChars = 0;

  for (const item of reranked) {
    if (topResults.length >= topK) break;
    if (currentChars + item.content.length > maxChars && topResults.length > 0) break;
    topResults.push(item);
    currentChars += item.content.length;
  }

  // --- 4. DUAL RETRIEVAL (PRINCIPLES + CHUNKS) ---
  if (options.dual === true || options.includePrinciples === true) {
    let matchedPrinciples = [];
    try {
      matchedPrinciples = searchPrinciples(query, {
        topK: Math.min(options.maxPrinciples || 3, 3),
        minScore: typeof options.minPrincipleScore === 'number' ? options.minPrincipleScore : 0.35
      });
    } catch (pErr) {
      console.warn('[KnowledgeEngine] Principle retrieval warning:', pErr.message);
    }

    return {
      chunks: topResults,
      principles: matchedPrinciples,
      totalMatches: topResults.length + matchedPrinciples.length
    };
  }

  return topResults;
}

/**
 * Convenience wrapper for Dual Knowledge & Principle Retrieval.
 */
export function searchKnowledgeDual(query, options = {}, outputDir = './knowledge/data') {
  return searchKnowledge(query, { ...options, dual: true }, outputDir);
}

/**
 * Retrieve status & stats of local knowledge base.
 */
export function getKnowledgeStatus(outputDir) {
  const metadataFile = path.join(outputDir, 'metadata.json');
  const chunksFile = path.join(outputDir, 'chunks.json');
  const indexFile = path.join(outputDir, 'index.json');

  if (!fs.existsSync(metadataFile) || !fs.existsSync(chunksFile)) {
    return {
      indexed: false,
      totalDocuments: 0,
      totalChunks: 0,
      lastIndexed: null
    };
  }

  try {
    const meta = JSON.parse(fs.readFileSync(metadataFile, 'utf-8'));
    const indexData = JSON.parse(fs.readFileSync(indexFile, 'utf-8'));
    return {
      indexed: true,
      totalDocuments: Object.keys(meta.files || {}).length,
      totalChunks: meta.totalChunks || 0,
      indexedTerms: Object.keys(indexData.invertedIndex || {}).length,
      lastIndexed: meta.indexedAt
    };
  } catch (e) {
    return { indexed: false, error: e.message };
  }
}

/**
 * Unified Three-Tier Memory Query Interface:
 * Tier 1: Embedded Core Invariants (0 ms)
 * Tier 2: Hot Verified LRU Cache (< 0.5 ms)
 * Tier 3: Long-Term Hybrid Vector & Lexical Retrieval (< 25 ms)
 */
export async function queryThreeTierMemory(query, options = {}) {
  const startTime = Date.now();
  const persona = options.persona || 'architect';
  const topK = options.topK || 3;
  const maxChars = options.maxChars || 2800;

  // 1. TIER 1: Always-Available Embedded Core Invariants (0 ms)
  const tier1Prompt = getTier1EmbeddedPrompt({ persona, includeHostFacts: true });

  // If query is trivial/greeting or conversational follow-up, return Tier 1 immediately
  if (!query || typeof query !== 'string' || query.trim().length < 3) {
    return {
      tier1: tier1Prompt,
      tier2: null,
      tier3: { chunks: [], principles: [] },
      source: 'TIER_1_ONLY',
      latencyMs: Date.now() - startTime,
      formattedPrompt: tier1Prompt
    };
  }

  // 2. TIER 2: Check Hot Verified LRU Cache (< 0.5 ms)
  const cachedHot = globalHotMemoryCache.get(query, persona);
  if (cachedHot && Array.isArray(cachedHot.chunks) && cachedHot.chunks.length > 0) {
    return {
      tier1: tier1Prompt,
      tier2: cachedHot,
      tier3: null,
      source: 'HOT_CACHE_HIT',
      latencyMs: Date.now() - startTime,
      formattedPrompt: `${tier1Prompt}\n\n[TIER 2: HOT VERIFIED MEMORY (LRU CACHE)]\n${cachedHot.formatted}\n[END HOT MEMORY]`
    };
  }

  // 3. TIER 3: Long-Term Hybrid Retrieval (BM25 + Semantic Vector Cosine + Principles)
  const tier3Results = searchKnowledgeDual(query, {
    persona,
    topK,
    maxChars,
    minScore: options.minScore !== undefined ? options.minScore : 0.6,
    prioritySkill: options.prioritySkill
  }, options.outputDir);

  const chunks = tier3Results.chunks || [];
  const principles = tier3Results.principles || [];

  // Format Tier 3 Context
  let formattedTier3 = '';
  if (principles.length > 0) {
    formattedTier3 += `[RELEVANT ARCHITECTURAL PRINCIPLES]\n` +
      principles.map(p => `• Principle [${p.principleId}]: ${p.title}\n  Statement: ${p.statement}\n  Source: ${p.sourceDocument} by ${p.author}\n  Evidence: "${p.evidence}"`).join('\n\n') +
      `\n[END ARCHITECTURAL PRINCIPLES]\n\n`;
  }

  if (chunks.length > 0) {
    formattedTier3 += `[LOCAL SOURCE PASSAGES]\n` +
      chunks.map(c => `Source: ${c.bookTitle || c.source} (${c.author || 'Verified'})\nSection: ${c.section}\nReference:\n${c.content}`).join('\n\n---\n\n') +
      `\n[END LOCAL SOURCE PASSAGES]`;
  }

  // Cache in Tier 2 if results are verified and non-empty
  if (chunks.length > 0 || principles.length > 0) {
    globalHotMemoryCache.set(query, persona, {
      chunks,
      principles,
      formatted: formattedTier3
    });
  }

  const fullPrompt = formattedTier3 ? `${tier1Prompt}\n\n${formattedTier3}` : tier1Prompt;

  return {
    tier1: tier1Prompt,
    tier2: null,
    tier3: { chunks, principles },
    source: 'HYBRID_RETRIEVAL',
    latencyMs: Date.now() - startTime,
    formattedPrompt: fullPrompt
  };
}

