/**
 * DevOpsLocalPilot — Deep Health & Telemetry Engine
 * 
 * Aggregates real-time hardware, runtime, model server, and memory store telemetry:
 * 1. OS & Node.js process memory metrics (RSS, Heap, V8 limits, CPU load).
 * 2. Live GPU VRAM metrics via safe non-blocking nvidia-smi query (with graceful CPU fallback).
 * 3. Local Faster-Whisper offline STT health & port probing.
 * 4. Local Ollama LLM runtime health & active loaded models.
 * 5. Curated memory store distribution & epistemic trust counts.
 * 6. Knowledge index & watcher status.
 */

import os from 'os';
import { execFile } from 'child_process';
import { loadCuratedKnowledgeStore } from './curated_memory_engine.js';
import { getKnowledgeStatus } from './knowledge_engine.js';
import { getWatcherStatus } from './knowledge_watcher.js';

/**
 * Probes GPU VRAM and utilization via nvidia-smi with timeout and fallback.
 */
function probeGpuVram() {
  return new Promise((resolve) => {
    // 1200ms timeout guard
    const child = execFile(
      'nvidia-smi',
      ['--query-gpu=name,memory.total,memory.used,memory.free,utilization.gpu,temperature.gpu', '--format=csv,noheader,nounits'],
      { timeout: 1200 },
      (err, stdout, stderr) => {
        if (err || !stdout) {
          resolve({
            available: false,
            gpuName: 'None (CPU Execution Mode)',
            vramTotalMb: 0,
            vramUsedMb: 0,
            vramFreeMb: 0,
            gpuUtilizationPercent: 0,
            temperatureC: 0,
            source: 'cpu_fallback'
          });
          return;
        }

        try {
          const parts = stdout.trim().split(',').map(s => s.trim());
          if (parts.length >= 6) {
            resolve({
              available: true,
              gpuName: parts[0],
              vramTotalMb: parseFloat(parts[1]) || 0,
              vramUsedMb: parseFloat(parts[2]) || 0,
              vramFreeMb: parseFloat(parts[3]) || 0,
              gpuUtilizationPercent: parseFloat(parts[4]) || 0,
              temperatureC: parseFloat(parts[5]) || 0,
              source: 'nvidia_smi'
            });
          } else {
            resolve({ available: false, gpuName: 'Generic GPU', vramTotalMb: 0, vramUsedMb: 0, vramFreeMb: 0, gpuUtilizationPercent: 0, temperatureC: 0, source: 'unparsed' });
          }
        } catch (e) {
          resolve({ available: false, gpuName: 'Error Parsing GPU', vramTotalMb: 0, vramUsedMb: 0, vramFreeMb: 0, gpuUtilizationPercent: 0, temperatureC: 0, source: 'error' });
        }
      }
    );

    child.on('error', () => {
      resolve({ available: false, gpuName: 'None (CPU Execution Mode)', vramTotalMb: 0, vramUsedMb: 0, vramFreeMb: 0, gpuUtilizationPercent: 0, temperatureC: 0, source: 'error' });
    });
  });
}

/**
 * Probes HTTP service health with short timeout.
 */
async function probeHttpService(url, timeoutMs = 800) {
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    const fetchOpts = { method: 'GET' };
    if (controller) fetchOpts.signal = controller.signal;

    const res = await fetch(url, fetchOpts).catch(() => null);
    if (timeoutId) clearTimeout(timeoutId);

    if (res && (res.status === 200 || res.status === 204 || res.status === 404)) {
      let data = null;
      try { data = await res.json(); } catch (e) {}
      return { online: true, status: res.status, data };
    }
    return { online: false, status: res ? res.status : 0, data: null };
  } catch (e) {
    return { online: false, status: 0, data: null };
  }
}

/**
 * Collects complete deep telemetry snapshot.
 */
export async function collectDeepHealthTelemetry() {
  const timestamp = new Date().toISOString();
  const nodeMem = process.memoryUsage();
  const totalOsMemMb = Math.round(os.totalmem() / 1024 / 1024);
  const freeOsMemMb = Math.round(os.freemem() / 1024 / 1024);
  const usedOsMemMb = totalOsMemMb - freeOsMemMb;

  // Run GPU and service probes in parallel
  const [gpuTelemetry, whisperProbe, ollamaProbe] = await Promise.all([
    probeGpuVram(),
    probeHttpService('http://127.0.0.1:51234/health'),
    probeHttpService('http://127.0.0.1:11434/api/tags')
  ]);

  // Curated Knowledge Store stats
  let curatedStore = [];
  try { curatedStore = loadCuratedKnowledgeStore(); } catch (e) {}

  const curatedStats = {
    totalRecords: curatedStore.length,
    verifiedExperiences: curatedStore.filter(r => (r.tags || []).includes('verified-learning') || (r.trust && r.trust.status === 'VERIFIED')).length,
    failureWarnings: curatedStore.filter(r => (r.tags || []).includes('warning') || r.id.startsWith('mem-warn')).length,
    architecturalDecisions: curatedStore.filter(r => (r.tags || []).includes('decision') || r.id.startsWith('mem-dec')).length,
    deprecatedStale: curatedStore.filter(r => (r.trust && r.trust.status === 'DEPRECATED') || r.id.startsWith('mem-stale')).length,
    activeConflicts: curatedStore.filter(r => r.hasConflict || r.id.startsWith('dos-')).length
  };

  // Knowledge index stats
  let knowledgeStats = { indexedFiles: 0, totalChunks: 0 };
  try { knowledgeStats = getKnowledgeStatus(); } catch (e) {}

  // Watcher stats
  let watcherStats = { status: 'stopped' };
  try { watcherStats = getWatcherStatus(); } catch (e) {}

  return {
    timestamp: timestamp,
    overallHealth: 'HEALTHY',
    system: {
      platform: process.platform,
      arch: process.arch,
      nodeVersion: process.version,
      cpuModel: os.cpus()[0]?.model || 'Unknown CPU',
      cpuCores: os.cpus().length,
      uptimeSeconds: Math.round(os.uptime()),
      osMemory: {
        totalMb: totalOsMemMb,
        usedMb: usedOsMemMb,
        freeMb: freeOsMemMb,
        usagePercent: Math.round((usedOsMemMb / Math.max(1, totalOsMemMb)) * 100)
      },
      processMemory: {
        rssMb: Math.round(nodeMem.rss / 1024 / 1024),
        heapTotalMb: Math.round(nodeMem.heapTotal / 1024 / 1024),
        heapUsedMb: Math.round(nodeMem.heapUsed / 1024 / 1024),
        externalMb: Math.round(nodeMem.external / 1024 / 1024)
      }
    },
    gpu: gpuTelemetry,
    services: {
      fasterWhisper: {
        port: 51234,
        online: whisperProbe.online,
        engine: 'faster-whisper (tiny.en)',
        status: whisperProbe.online ? 'READY' : 'OFFLINE_OR_STANDBY'
      },
      ollama: {
        port: 11434,
        online: ollamaProbe.online,
        modelCount: ollamaProbe.data && Array.isArray(ollamaProbe.data.models) ? ollamaProbe.data.models.length : 0,
        status: ollamaProbe.online ? 'ONLINE' : 'UNREACHABLE'
      },
      knowledgeWatcher: watcherStats
    },
    epistemicMemory: {
      curatedStore: curatedStats,
      knowledgeIndex: knowledgeStats
    }
  };
}
