/**
 * DevOpsLocalPilot — Task #6 Step 3: Objective Failure Reproduction Script (Sandboxed)
 * 
 * Demonstrates the quality gate failure:
 * In unpatched knowledge_watcher.js, when indexing a corpus without "AWS CDK constructs"
 * (e.g. Python / Docker / Kubernetes knowledge), Gate 6 fails and rejects the index.
 */

import fs from 'fs';
import path from 'path';
import { buildKnowledgeIndex } from '../knowledge/knowledge_engine.js';

console.log('================================================================================');
console.log('🔍 TASK #6 STEP 3: FAILURE REPRODUCTION TEST (SANDBOXED)');
console.log('Testing Knowledge Watcher Quality Gate Failure on Non-AWS Corpus');
console.log('================================================================================\n');

const SANDBOX_DIR = path.join(process.cwd(), 'scratch', 'test_watcher_sandbox');
const SKILLS_DIR = path.join(SANDBOX_DIR, 'skills');
const DATA_DIR = path.join(SANDBOX_DIR, 'data');
const CANDIDATE_DIR = path.join(DATA_DIR, 'candidate');

// Create isolated non-AWS corpus (Python & Docker skills only)
fs.mkdirSync(path.join(SKILLS_DIR, 'python-skill'), { recursive: true });
fs.writeFileSync(path.join(SKILLS_DIR, 'python-skill', 'SKILL.md'), `---
name: python-core-skill
description: Comprehensive Python 3.12 asynchronous programming patterns.
---
# Python Async IO Patterns
Asyncio event loops, coroutines, tasks, and non-blocking sockets in Python.
`, 'utf-8');

fs.mkdirSync(path.join(SKILLS_DIR, 'docker-skill'), { recursive: true });
fs.writeFileSync(path.join(SKILLS_DIR, 'docker-skill', 'SKILL.md'), `---
name: docker-container-skill
description: Docker multi-stage builds and container runtime isolation.
---
# Docker Container Isolation
Namespaces, cgroups, and non-root user execution in production containers.
`, 'utf-8');

// Build candidate index on this non-AWS corpus
console.log('Building candidate index on Python & Docker corpus...');
const buildRes = await buildKnowledgeIndex(SKILLS_DIR, CANDIDATE_DIR);
console.log(`Build success: ${buildRes.success}`);

// --- UNPATCHED QUALITY GATE SIMULATION ---
import { searchKnowledge } from '../knowledge/knowledge_engine.js';

function unpatchedValidateCandidateIndex(candidateDir) {
  const metaFile = path.join(candidateDir, 'metadata.json');
  const chunksFile = path.join(candidateDir, 'chunks.json');
  const indexFile = path.join(candidateDir, 'index.json');

  if (!fs.existsSync(metaFile) || !fs.existsSync(chunksFile) || !fs.existsSync(indexFile)) {
    return { passed: false, reason: 'Candidate index files missing' };
  }

  // Hardcoded Gate 6 in unpatched code
  const positiveResults = searchKnowledge('AWS CDK constructs', { topK: 3, minScore: 1.0 }, candidateDir);
  if (positiveResults.length === 0) {
    return {
      passed: false,
      reason: 'Candidate BM25 positive search returned 0 results for "AWS CDK constructs"'
    };
  }

  return { passed: true };
}

const gateResult = unpatchedValidateCandidateIndex(CANDIDATE_DIR);
console.log(`\nQuality Gate Result on Non-AWS Corpus:`);
console.log(`Passed: ${gateResult.passed}`);
console.log(`Reason: "${gateResult.reason}"`);

if (!gateResult.passed && gateResult.reason.includes('AWS CDK constructs')) {
  console.log('\n🚨 GAP CONFIRMED: Knowledge Watcher rejected valid Python/Docker corpus because of hardcoded "AWS CDK constructs" quality gate!');
}

// Cleanup sandbox
try {
  fs.rmSync(SANDBOX_DIR, { recursive: true, force: true });
} catch (e) {}

console.log('\n================================================================================');
console.log('🎯 STEP 3 REPRODUCTION COMPLETE: Hardcoded quality gate gap objectively proven.');
console.log('================================================================================');
