/**
 * DevOpsLocalPilot — Hierarchical Multi-Tier Memory Engine
 * 
 * Provides 5 distinct memory spaces:
 * 1. Working Memory (Short-term context window)
 * 2. Episodic Memory ("What happened previously?")
 * 3. Semantic Memory ("What facts do I know?")
 * 4. Procedural Memory ("How to solve this problem?")
 * 5. Repository Memory ("How is THIS project structured?")
 */

import fs from 'fs';
import path from 'path';

export function getHierarchicalMemoryStore(rootDir) {
  const memDir = path.join(rootDir, 'knowledge', 'memory_store');
  if (!fs.existsSync(memDir)) {
    fs.mkdirSync(memDir, { recursive: true });
  }

  const workingFile = path.join(memDir, 'working_memory.json');
  const episodicFile = path.join(memDir, 'episodic_memory.json');
  const proceduralFile = path.join(memDir, 'procedural_memory.json');
  const repositoryFile = path.join(memDir, 'repository_memory.json');

  return {
    working: fs.existsSync(workingFile) ? JSON.parse(fs.readFileSync(workingFile, 'utf-8')) : [],
    episodic: fs.existsSync(episodicFile) ? JSON.parse(fs.readFileSync(episodicFile, 'utf-8')) : [],
    procedural: fs.existsSync(proceduralFile) ? JSON.parse(fs.readFileSync(proceduralFile, 'utf-8')) : [],
    repository: fs.existsSync(repositoryFile) ? JSON.parse(fs.readFileSync(repositoryFile, 'utf-8')) : {}
  };
}

export function saveEpisodicRecord(rootDir, record) {
  const memDir = path.join(rootDir, 'knowledge', 'memory_store');
  if (!fs.existsSync(memDir)) fs.mkdirSync(memDir, { recursive: true });
  const episodicFile = path.join(memDir, 'episodic_memory.json');

  const store = fs.existsSync(episodicFile) ? JSON.parse(fs.readFileSync(episodicFile, 'utf-8')) : [];
  store.push({
    id: `epi-${Date.now()}`,
    timestamp: new Date().toISOString(),
    ...record
  });

  fs.writeFileSync(episodicFile, JSON.stringify(store, null, 2), 'utf-8');
  return { success: true, count: store.length };
}
