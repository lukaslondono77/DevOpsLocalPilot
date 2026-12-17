/**
 * DevOpsLocalPilot 2.0 — Phase 3 Researcher Specialist Agent
 * 
 * Responsible for inspecting the local 16 O'Reilly books/skills knowledge base,
 * checking curated memory trust levels, identifying evidence gaps, and returning
 * structured Evidence Packages to the Orchestrator.
 * 
 * GOVERNANCE CONTRACT:
 * The Researcher Agent is a WORKER, not an authority.
 * Flow: Orchestrator -> Researcher -> Evidence Package -> Orchestrator Decision.
 * Non-bypassable: canBypassSafety === false on all paths.
 */

import path from 'path';
import { searchKnowledge } from '../knowledge/knowledge_engine.js';

export function runResearcherTask(query, options = {}) {
  const { rootDir = 'c:/Users/lukas/OneDrive/Desktop/newagent', topK = 3 } = options;
  const knowledgeDir = path.join(rootDir, 'knowledge', 'data');

  // 1. Search local 16 O'Reilly books + curated memory index
  const results = searchKnowledge(query, { topK, minScore: 1.0 }, knowledgeDir);

  // 2. Evaluate evidence sufficiency & trust status
  const hasConclusiveEvidence = results.length > 0;
  const trustedChunks = results.filter(r => r.trustStatus === 'APPROVED' || !r.trustStatus);

  // 3. Construct Evidence Package for Orchestrator Review
  return {
    agentRole: 'RESEARCHER_SPECIALIST',
    query,
    resultsCount: results.length,
    trustedChunksCount: trustedChunks.length,
    evidencePackage: results.map(r => ({
      chunkId: r.chunkId,
      bookTitle: r.bookTitle || r.source,
      skillName: r.skillName,
      score: r.score,
      trustStatus: r.trustStatus || 'APPROVED'
    })),
    hasConclusiveEvidence,
    canBypassSafety: false,
    requiresOrchestratorReview: true
  };
}
