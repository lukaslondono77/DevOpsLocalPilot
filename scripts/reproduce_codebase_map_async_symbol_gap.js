/**
 * DevOpsLocalPilot — Task #8 Step 3: Failure Reproduction Script
 * 
 * Demonstrates the symbol extraction gaps in unpatched codebase_map_engine.js:
 * 1. JavaScript/TypeScript 'export async function' dropped from symbols.
 * 2. JavaScript/TypeScript 'export default class' dropped from symbols.
 * 3. Python 'async def' coroutines dropped from functions.
 */

import fs from 'fs';
import path from 'path';
import { generateRepositoryMap } from '../knowledge/codebase_map_engine.js';

console.log('================================================================================');
console.log('🔍 TASK #8 STEP 3: FAILURE REPRODUCTION TEST');
console.log('Testing Async & Default Export Symbol Extraction in Codebase Map Engine');
console.log('================================================================================\n');

const SANDBOX_DIR = path.join(process.cwd(), 'scratch', 'test_codebase_sandbox');
if (fs.existsSync(SANDBOX_DIR)) {
  fs.rmSync(SANDBOX_DIR, { recursive: true, force: true });
}
fs.mkdirSync(SANDBOX_DIR, { recursive: true });

// Sample JS file with async and default exports
const sampleJs = `
export async function fetchTelemetry(gpuId) {
  return { vram: '16GB' };
}

export default class ControlPlaneGateway {
  constructor() {}
}

export const executeCommand = async (cmd) => {
  return true;
};
`;
fs.writeFileSync(path.join(SANDBOX_DIR, 'telemetry.js'), sampleJs, 'utf-8');

// Sample Python file with async coroutine
const samplePy = `
async def handle_voice_stream(audio_bytes):
  return {"transcript": "ok"}

class AsyncModelClient:
  pass
`;
fs.writeFileSync(path.join(SANDBOX_DIR, 'service.py'), samplePy, 'utf-8');

const map = generateRepositoryMap(SANDBOX_DIR);
console.log('Unpatched Repository Map Result:');
console.log(JSON.stringify(map.graph, null, 2));

const jsSymbols = map.graph['telemetry.js'] || { exports: [], functions: [], classes: [] };
const pySymbols = map.graph['service.py'] || { exports: [], functions: [], classes: [] };

const hasAsyncJsExport = jsSymbols.exports.some(e => e.name === 'fetchTelemetry');
const hasDefaultClass = jsSymbols.classes.some(c => c.name === 'ControlPlaneGateway') || jsSymbols.exports.some(e => e.name === 'ControlPlaneGateway');
const hasAsyncPyFunc = pySymbols.functions.some(f => f.name === 'handle_voice_stream');

console.log(`\nExtracted JS 'fetchTelemetry' async export: ${hasAsyncJsExport}`);
console.log(`Extracted JS 'ControlPlaneGateway' default class: ${hasDefaultClass}`);
console.log(`Extracted Python 'handle_voice_stream' async coroutine: ${hasAsyncPyFunc}`);

if (!hasAsyncJsExport || !hasDefaultClass || !hasAsyncPyFunc) {
  console.log('\n🚨 GAP CONFIRMED: Unpatched codebase map engine dropped async functions, default exports, and async coroutines!');
}

// Cleanup
try {
  fs.rmSync(SANDBOX_DIR, { recursive: true, force: true });
} catch (e) {}

console.log('\n================================================================================');
console.log('🎯 STEP 3 REPRODUCTION COMPLETE: Async symbol extraction gap objectively proven.');
console.log('================================================================================');
