/**
 * DevOpsLocalPilot 2.0 — Phase 2 Developer Specialist Agent
 * 
 * Responsible for code inspection, Smallest Viable Diff generation,
 * targeted refactoring, and reporting proposals back to the Orchestrator.
 * 
 * GOVERNANCE CONTRACT:
 * The Developer Agent is a WORKER, not an authority.
 * Flow: Developer -> Orchestrator -> Application Authority -> Governed Execution.
 * Non-bypassable: canBypassSafety === false on all paths.
 */

import { generateRepositoryMap } from '../knowledge/codebase_map_engine.js';

export function runDeveloperTask(targetFile, proposedDiff, options = {}) {
  const { rootDir = 'c:/Users/lukas/OneDrive/Desktop/newagent' } = options;

  // 1. Inspect repository & symbol map
  const repoMap = generateRepositoryMap(rootDir);

  // 2. Validate proposed diff minimality
  const lines = (proposedDiff || '').split('\n');
  const addedLines = lines.filter(l => l.startsWith('+')).length;
  const removedLines = lines.filter(l => l.startsWith('-')).length;
  const totalModifications = addedLines + removedLines;

  const isMinimal = totalModifications <= 50;

  // 3. Construct Proposal for Orchestrator Review
  return {
    agentRole: 'DEVELOPER_SPECIALIST',
    targetFile,
    proposedDiff,
    stats: {
      addedLines,
      removedLines,
      totalModifications,
      isMinimal
    },
    symbolsCount: repoMap.symbolsCount,
    canBypassSafety: false,
    requiresOrchestratorApproval: true
  };
}
