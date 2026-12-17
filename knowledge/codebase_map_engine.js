/**
 * DevOpsLocalPilot — Codebase Intelligence & Repository Map Engine
 * 
 * Provides symbol-level dependency graphs, import tracking, function/class
 * mapping, and architectural call-graph analysis.
 */

import fs from 'fs';
import path from 'path';

export function generateRepositoryMap(targetDir) {
  if (!fs.existsSync(targetDir)) {
    return { filesCount: 0, symbolsCount: 0, graph: {} };
  }

  const files = discoverCodeFiles(targetDir);
  const symbolGraph = {};
  let totalSymbols = 0;

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf-8');
    const relativePath = path.relative(targetDir, file).replace(/\\/g, '/');
    const symbols = extractSymbols(content, relativePath);
    symbolGraph[relativePath] = symbols;
    totalSymbols += symbols.exports.length + symbols.functions.length + symbols.classes.length;
  }

  return {
    filesCount: files.length,
    symbolsCount: totalSymbols,
    graph: symbolGraph,
    generatedAt: new Date().toISOString()
  };
}

const IGNORED_DIRECTORIES = new Set([
  'node_modules',
  '.git',
  '__pycache__',
  'dist',
  'build',
  '.sessions',
  '.gemini',
  'coverage',
  '.turbo',
  '.next'
]);

function discoverCodeFiles(dir) {
  let results = [];
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (IGNORED_DIRECTORIES.has(entry.name)) {
        continue;
      }
      if (entry.isDirectory()) {
        results = results.concat(discoverCodeFiles(fullPath));
      } else {
        const ext = path.extname(entry.name).toLowerCase();
        if (['.js', '.mjs', '.cjs', '.py', '.ts', '.jsx', '.tsx', '.json', '.yaml', '.yml'].includes(ext)) {
          results.push(fullPath);
        }
      }
    }
  } catch (e) {
    // Graceful read error recovery
  }
  return results;
}

export function extractSymbols(content, filePath = '') {
  const exports = [];
  const imports = [];
  const functions = [];
  const classes = [];

  const lines = content.split('\n');
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('#')) return;

    // 1. JS/TS Named / Default Exports (handles export, export default, export async)
    if (trimmed.startsWith('export ')) {
      const exportMatch = trimmed.match(/^export\s+(?:default\s+)?(?:async\s+)?(function\*?|class|const|let|var)\s+([A-Za-z0-9_$]+)/);
      if (exportMatch) {
        const type = exportMatch[1];
        const name = exportMatch[2];
        exports.push({ name, type, line: idx + 1 });
        if (type.startsWith('function')) functions.push({ name, line: idx + 1, isExported: true });
        if (type === 'class') classes.push({ name, line: idx + 1, isExported: true });
      }
    }
    // 2. JS/TS Imports
    else if (trimmed.startsWith('import ') || trimmed.startsWith('import(')) {
      imports.push({ statement: trimmed, line: idx + 1 });
    }
    // 3. JS/TS Non-Exported Functions & Classes
    else if (trimmed.match(/^(?:async\s+)?function\*?\s+([A-Za-z0-9_$]+)/)) {
      const fnMatch = trimmed.match(/^(?:async\s+)?function\*?\s+([A-Za-z0-9_$]+)/);
      if (fnMatch) functions.push({ name: fnMatch[1], line: idx + 1, isExported: false });
    }
    else if (trimmed.match(/^class\s+([A-Za-z0-9_$]+)/)) {
      const clsMatch = trimmed.match(/^class\s+([A-Za-z0-9_$]+)/);
      if (clsMatch) classes.push({ name: clsMatch[1], line: idx + 1, isExported: false });
    }
    // 4. Python Async Coroutines, Functions & Classes
    else if (trimmed.match(/^(?:async\s+)?def\s+([A-Za-z0-9_]+)/)) {
      const pyFn = trimmed.match(/^(?:async\s+)?def\s+([A-Za-z0-9_]+)/);
      if (pyFn) functions.push({ name: pyFn[1], line: idx + 1, isAsync: trimmed.startsWith('async ') });
    }
    else if (trimmed.match(/^class\s+([A-Za-z0-9_]+)/)) {
      const pyCls = trimmed.match(/^class\s+([A-Za-z0-9_]+)/);
      if (pyCls) classes.push({ name: pyCls[1], line: idx + 1 });
    }
  });

  return { exports, imports, functions, classes };
}
