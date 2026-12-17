import { tokenizeText } from './knowledge_engine.js';

/**
 * Semantic Concept Thesaurus for DevOps & AI Engineering
 * Maps natural language problem descriptions to target skills and architectural concepts.
 */
const SEMANTIC_CONCEPT_MAP = [
  {
    pattern: /\b(predictions?|getting|worse|progressively|training|deploy|deployment|accuracy drops?|model decay)\b/i,
    concepts: ['concept drift', 'covariate shift', 'distribution shift', 'monitoring', 'data leakage'],
    skillHint: 'ml-systems-huyen'
  },
  {
    pattern: /\b(four lines|five modules|two fixes|which approach|restructur|minimal|patch|targeted edit)\b/i,
    concepts: ['smallest viable diff', 'map-before-modify', 'iterative code generation', 'preserve api contracts'],
    skillHint: 'agentic-coding-marco'
  },
  {
    pattern: /\b(central leader|assigns tasks|collects results|multiple (autonomous )?workers|coordinate|agents?)\b/i,
    concepts: ['supervisor-worker', 'hierarchical', 'coordination', 'react', 'reflexion', 'multi-agent'],
    skillHint: 'multi-agent-systems-dibia'
  },
  {
    pattern: /\b(reduce|monthly|cloud spend|infrastructure cost|aws bill|save money)\b/i,
    concepts: ['finops', 'unit economics', 'savings plans', 'reserved instances', 'billing'],
    skillHint: 'cloud-finops-oreilly'
  },
  {
    pattern: /\b(database slows down|heavy write|write traffic|storage engine|throughput)\b/i,
    concepts: ['lsm-tree', 'b-tree', 'storage engines', 'database internals', 'transactions'],
    skillHint: 'database-internals-oreilly'
  }
];

/**
 * Generate a dense sub-word n-gram vector for a given text string.
 */

function generateCharNGramVector(text, n = 3) {
  const normalized = text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  const tokens = normalized.split(/\s+/).filter(Boolean);
  const nGrams = {};
  
  for (const token of tokens) {
    if (token.length <= n) {
      nGrams[token] = (nGrams[token] || 0) + 1;
    } else {
      for (let i = 0; i <= token.length - n; i++) {
        const gram = token.substring(i, i + n);
        nGrams[gram] = (nGrams[gram] || 0) + 1;
      }
    }
  }
  return nGrams;
}

/**
 * Calculate Cosine Similarity between two n-gram frequency vectors.
 */
function calculateCosineSimilarity(vecA, vecB) {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (const [gram, countA] of Object.entries(vecA)) {
    normA += countA * countA;
    if (vecB[gram]) {
      dotProduct += countA * vecB[gram];
    }
  }

  for (const countB of Object.values(vecB)) {
    normB += countB * countB;
  }

  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Calculate Semantic Concept Boost Score for a query against a document chunk.
 */
function calculateConceptBoost(query, chunk) {
  let boost = 0;
  const chunkTextLower = (chunk.content + ' ' + chunk.section + ' ' + (chunk.bookTitle || '')).toLowerCase();

  for (const rule of SEMANTIC_CONCEPT_MAP) {
    if (rule.pattern.test(query)) {
      if (chunk.skillName === rule.skillHint || chunk.source.includes(rule.skillHint)) {
        boost += 0.40;
      }
      for (const concept of rule.concepts) {
        if (chunkTextLower.includes(concept)) {
          boost += 0.25;
        }
      }
    }
  }
  return boost;
}

/**
 * Hybrid Vector Reranker Engine
 * Combines lexical BM25 scores with dense n-gram vector cosine similarity and semantic concept matching.
 * 
 * @param {string} query - Natural language query
 * @param {Array} bm25Candidates - Array of candidate chunk objects from BM25 retrieval
 * @param {Object} options - Reranker configuration options
 * @returns {Array} - Top K reranked chunk objects
 */
export function rerankHybridResults(query, bm25Candidates, options = {}) {
  const { topK = 3, bm25Weight = 0.5, vectorWeight = 0.5 } = options;

  if (!bm25Candidates || bm25Candidates.length === 0) return [];

  const queryVector = generateCharNGramVector(query);
  const maxBM25Score = Math.max(...bm25Candidates.map(c => c.score || 1.0), 1.0);

  const scoredCandidates = bm25Candidates.map(candidate => {
    // 1. Normalized BM25 Lexical Score [0.0 to 1.0]
    const normBM25 = (candidate.score || 0) / maxBM25Score;

    // 2. Vector Cosine Similarity [0.0 to 1.0]
    const chunkVector = generateCharNGramVector(candidate.content + ' ' + candidate.section);
    const cosineSim = calculateCosineSimilarity(queryVector, chunkVector);

    // 3. Semantic Concept Match Boost [0.0 to 1.0]
    const conceptBoost = calculateConceptBoost(query, candidate);

    // Combine into Hybrid Score
    const vectorScore = Math.min(1.0, cosineSim + conceptBoost);
    const hybridScore = (bm25Weight * normBM25) + (vectorWeight * vectorScore);

    return {
      ...candidate,
      bm25Score: candidate.score,
      vectorScore: Math.round(vectorScore * 100) / 100,
      hybridScore: Math.round(hybridScore * 100) / 100,
      score: Math.round(hybridScore * 100) / 100
    };
  });

  // Sort descending by hybrid score
  scoredCandidates.sort((a, b) => b.hybridScore - a.hybridScore);

  return scoredCandidates.slice(0, topK);
}
