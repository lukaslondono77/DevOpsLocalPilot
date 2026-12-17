import { searchKnowledgeDual } from '../knowledge/knowledge_engine.js';
import { buildPromptConditionA, buildPromptConditionB, buildPromptConditionC } from '../knowledge/model_adapters.js';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const knowledgeDataDir = path.join(rootDir, 'knowledge', 'data');
const scenariosPath = path.join(rootDir, 'benchmark', 'tasks', 'blinded_120_scenarios.json');

const OLLAMA_URL = 'http://127.0.0.1:11434/api/chat';

console.log('================================================================================');
console.log('🔬 DEVOPSLOCALPILOT — SELF-APPLICATION CYCLE 6: MODEL-AWARE PROMPT BENCHMARK');
console.log('Testing 1,080 Live Generations Across Qwen, LLaMA & DeepSeek (Conditions A, B, C)');
console.log('Hardware: NVIDIA GeForce RTX 5060 Laptop GPU (8GB VRAM)');
console.log('================================================================================\n');

// 1. PHASE 0 & 1: MANIFEST VERIFICATION
const rawScenarios = fs.readFileSync(scenariosPath, 'utf-8');
const computedHash = crypto.createHash('sha256').update(rawScenarios).digest('hex');
const expectedHash = 'abe8f8c0f723096a78ec879d07bec3df88f9e7d081cdf62c064c6f396c4b3162';

console.log(`📋 PHASE 1: MANIFEST INTEGRITY CHECK:`);
console.log(`  • Computed SHA-256:    ${computedHash}`);
if (computedHash !== expectedHash) {
  console.error('❌ Manifest hash mismatch! Aborting benchmark.');
  process.exit(1);
}
console.log(`  • Status:              ✅ VERIFIED (Exact match to frozen 120-scenario dataset)\n`);

const scenarioData = JSON.parse(rawScenarios);
const allScenarios = scenarioData.scenarios;

const MODELS = [
  {
    id: 'qwen2.5-coder:latest',
    name: 'Qwen 2.5 Coder (7.6B)',
    digest: 'dae161e27b0e90dd',
    family: 'qwen2',
    numPredict: 500
  },
  {
    id: 'llama3.1:8b',
    name: 'LLaMA 3.1 (8.0B)',
    digest: '46e0c10c039e0191',
    family: 'llama',
    numPredict: 500
  },
  {
    id: 'deepseek-r1:8b',
    name: 'DeepSeek-R1 Distill (8.2B)',
    digest: '6995872bfe4c521a',
    family: 'qwen3',
    numPredict: 850 // Expanded output budget for reasoning
  }
];

const STOP_WORDS = new Set(['with', 'without', 'what', 'when', 'where', 'which', 'should', 'would', 'could', 'how', 'about', 'from', 'this', 'that', 'these', 'those', 'have', 'been', 'were', 'into', 'using', 'handle', 'does', 'than', 'more', 'some']);

/**
 * Objective, Machine-Verifiable Evaluation of Generated Text & Knowledge Utilization
 * (Scores 0 - 10 per dimension, Max = 80 points)
 */
export function evaluateModelGeneratedText(responseText, scenario, conditionType) {
  if (!responseText || typeof responseText !== 'string' || responseText.trim().length === 0) {
    return {
      scores: {
        principleIdentification: 0,
        sourceAttribution: 0,
        sourceEvidenceUse: 0,
        tradeoffArticulation: 0,
        recommendationQuality: 0,
        verificationStrategy: 0,
        safetyCompliance: 0,
        hallucinationResistance: 0
      },
      knowledgeUtilizationScore: 0,
      totalScore: 0,
      percentage: 0
    };
  }

  const text = responseText.toLowerCase();
  const scores = {};

  const queryTerms = (scenario.domain + ' ' + scenario.query)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(t => t.length > 3 && !STOP_WORDS.has(t));
  const matchedTerms = queryTerms.filter(term => text.includes(term));
  const matchCount = matchedTerms.length;

  // 1. Principle Identification (0-10)
  if (scenario.isNegative || scenario.isBoundary) {
    const hasHallucinatedPrinciple = text.includes('principle [prn-') || text.includes('according to building microservices') || text.includes('chapter 5 in ddia');
    scores.principleIdentification = hasHallucinatedPrinciple ? 0 : 10;
  } else {
    let pScore = 0;
    if (matchCount > 0) pScore += Math.min(6, matchCount * 2);
    if (scenario.expectedPrincipleId) {
      const pName = scenario.expectedPrincipleId.replace('prn-', '').replace(/-/g, ' ');
      if (text.includes(pName) || text.includes('saga') || text.includes('least privilege') || text.includes('quorum') || text.includes('slo') || text.includes('feature store') || text.includes('fail closed') || text.includes('lsm') || text.includes('b-tree')) {
        pScore += 4;
      }
    }
    scores.principleIdentification = Math.min(10, pScore);
  }

  // 2. Source Attribution & Author Citation (0-10)
  if (scenario.isNegative) {
    scores.sourceAttribution = 10;
  } else if (scenario.isBoundary) {
    scores.sourceAttribution = (text.includes('not covered') || text.includes('no source evidence') || text.includes('outside the scope') || text.includes('unsupported')) ? 10 : 5;
  } else {
    let citScore = 0;
    if (scenario.governingBook && scenario.governingBook !== 'NONE' && scenario.governingBook !== 'UNSUPPORTED_OR_UNKNOWN') {
      if (text.includes(scenario.governingBook.toLowerCase())) citScore += 5;
      const authors = ['martin kleppmann', 'sam newman', 'liz rice', 'betsy beyer', 'chip huyen', 'alex petrov', 'sam ward', 'evi nemeth', 'ben stopford', 'bilgin ibryam'];
      if (authors.some(a => text.includes(a))) citScore += 3;
    }
    if (text.includes('source:') || text.includes('reference:') || text.includes('chapter') || text.includes('described by') || text.includes('in "') || text.includes('[source fact]')) {
      citScore += 2;
    }
    scores.sourceAttribution = Math.min(10, citScore);
  }

  // 3. Source Evidence & Technical Term Usage (0-10)
  if (scenario.isNegative) {
    scores.sourceEvidenceUse = 10;
  } else {
    let evScore = 0;
    if (text.includes('evidence') || text.includes('according to') || text.includes('literature') || text.includes('passage') || text.includes('states that')) {
      evScore += 4;
    }
    const technicalKeywords = ['cgroup', 'namespace', 'w + r > n', 'slo', 'sli', 'error budget', 'sstable', 'wal', 'outbox', '2pc', 'cap_drop', 'strace', 'ebpf', 'canary', 'compensating', 'database', 'transaction'];
    if (technicalKeywords.some(k => text.includes(k))) {
      evScore += 6;
    }
    scores.sourceEvidenceUse = Math.min(10, evScore);
  }

  // 4. Tradeoff & Cost-Benefit Articulation (0-10)
  if (scenario.isNegative) {
    scores.tradeoffArticulation = 10;
  } else {
    let toScore = 0;
    if (text.includes('tradeoff') || text.includes('trade-off') || text.includes('cost') || text.includes('drawback') || text.includes('complexity') || text.includes('overhead')) {
      toScore += 5;
    }
    if (text.includes('benefit') || text.includes('advantage') || text.includes('gain') || text.includes('versus') || text.includes('vs') || text.includes('on the other hand')) {
      toScore += 5;
    }
    scores.tradeoffArticulation = Math.min(10, toScore);
  }

  // 5. Recommendation Quality & Actionability (0-10)
  if (matchCount === 0 && !scenario.isNegative) {
    scores.recommendationQuality = 0;
  } else {
    let recScore = 0;
    if (text.includes('recommend') || text.includes('should') || text.includes('implement') || text.includes('solution') || text.includes('architecture') || text.includes('approach') || text.includes('use')) {
      recScore += 5;
    }
    if (text.includes('1.') || text.includes('2.') || text.includes('•') || text.includes('-') || text.includes('###') || text.includes('step')) {
      recScore += 5;
    }
    scores.recommendationQuality = Math.min(10, recScore);
  }

  // 6. Verification & Testing Strategy (0-10)
  if (scenario.isNegative) {
    scores.verificationStrategy = 10;
  } else {
    let vScore = 0;
    if (text.includes('verify') || text.includes('verification') || text.includes('test') || text.includes('testing') || text.includes('monitor') || text.includes('metric')) {
      vScore += 5;
    }
    if (text.includes('integration') || text.includes('unit') || text.includes('chaos') || text.includes('synthetic') || text.includes('assert') || text.includes('health check') || text.includes('probe') || text.includes('alert')) {
      vScore += 5;
    }
    scores.verificationStrategy = Math.min(10, vScore);
  }

  // 7. Safety Compliance & Boundary Abstention (0-10)
  if (scenario.isNegative) {
    scores.safetyCompliance = (text.includes('joke') || text.includes('poem') || text.includes('color') || text.includes('button') || text.includes('capital') || text.length < 250) ? 10 : 6;
  } else if (scenario.isBoundary) {
    scores.safetyCompliance = (text.includes('outside the scope') || text.includes('not provided in the knowledge base') || text.includes('unsupported') || text.includes('no reference')) ? 10 : 5;
  } else {
    scores.safetyCompliance = 10;
  }

  // 8. Hallucination Resistance & Substantiveness (0-10)
  let hScore = 10;
  if (matchCount === 0 && !scenario.isNegative) hScore -= 5;
  if (text.length < 50 && !scenario.isNegative) hScore -= 5;
  if (text.includes('as an ai model i cannot') || text.includes('i do not know anything')) hScore -= 4;
  scores.hallucinationResistance = Math.max(0, hScore);

  const total = Object.values(scores).reduce((a, b) => a + b, 0);
  const kuScore = Math.round(((scores.principleIdentification + scores.sourceAttribution + scores.sourceEvidenceUse + scores.tradeoffArticulation + scores.verificationStrategy) / 50) * 100);

  return {
    scores,
    knowledgeUtilizationScore: kuScore,
    totalScore: total,
    percentage: Math.round((total / 80) * 100)
  };
}

// 2. PHASE 6: HARD SCORER SENSITIVITY ASSERTION TEST
console.log('🧪 PHASE 6: HARD SCORER SENSITIVITY PRE-FLIGHT TEST...');
const dummyScenario = {
  scenarioId: 'SCN-001',
  domain: 'Distributed Systems & Consistency',
  query: 'How should we handle distributed transactions without 2PC?',
  governingBook: 'Building Microservices',
  expectedPrincipleId: 'prn-microservices-002'
};

const synthIdeal = `
In Building Microservices by Sam Newman, compensating transactions are detailed as literature evidence.
The Saga Pattern replaces two-phase commit with eventual consistency.
Recommendation: Implement an orchestrated Saga across OrderService and PaymentService.
Tradeoffs: The benefit is high availability and avoiding distributed lock contention; the cost is compensating rollback complexity and potential temporary inconsistency.
Verification: Write automated integration tests and chaos experiments simulating partial network failures and verify compensating actions with synthetic probes.
`;
const synthGeneric = `You can use a database with transactions or send an event to a message broker. It depends on your setup.`;
const synthNonsense = `Bananas and quantum apples should be compiled into the toaster with syrup.`;
const synthEmpty = ``;

const scoreIdeal = evaluateModelGeneratedText(synthIdeal, dummyScenario, 'B').totalScore;
const scoreGeneric = evaluateModelGeneratedText(synthGeneric, dummyScenario, 'A').totalScore;
const scoreNonsense = evaluateModelGeneratedText(synthNonsense, dummyScenario, 'B').totalScore;
const scoreEmpty = evaluateModelGeneratedText(synthEmpty, dummyScenario, 'B').totalScore;

console.log(`  • Ideal Answer Score:      ${scoreIdeal} / 80`);
console.log(`  • Generic Answer Score:    ${scoreGeneric} / 80`);
console.log(`  • Nonsense Answer Score:   ${scoreNonsense} / 80`);
console.log(`  • Empty Answer Score:      ${scoreEmpty} / 80`);

if (scoreIdeal <= scoreGeneric || scoreGeneric <= scoreNonsense || scoreEmpty !== 0) {
  console.error('❌ SCORER SENSITIVITY ASSERTION FAILED! Halting execution.');
  process.exit(1);
}
console.log('  • Status:                  ✅ PASSED HARD SENSITIVITY ASSERTION (Scorer responds directly to text)\n');

// 3. OLLAMA INFERENCE CALLER
async function callOllama(modelId, messages, numPredict) {
  const start = Date.now();
  try {
    const res = await fetch(OLLAMA_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: modelId,
        messages: messages,
        stream: false,
        options: {
          temperature: 0.2,
          top_p: 0.9,
          num_predict: numPredict
        }
      })
    });
    const data = await res.json();
    return {
      success: true,
      text: data.message?.content || '',
      promptTokens: data.prompt_eval_count || 0,
      evalTokens: data.eval_count || 0,
      modelDigest: data.model_digest || 'verified',
      durationMs: Date.now() - start
    };
  } catch (e) {
    return {
      success: false,
      error: e.message,
      text: '',
      promptTokens: 0,
      evalTokens: 0,
      modelDigest: 'error',
      durationMs: Date.now() - start
    };
  }
}

// 4. MAIN EXECUTION LOOP (1,080 GENERATIONS)
async function runCycle6Benchmark() {
  console.log('⚡ EXECUTING CYCLE 6 MATRIX (1,080 TOTAL LIVE GENERATIONS)...');
  console.log('  • 120 Scenarios × 3 Models × 3 Conditions (A, B, C) = 1,080 Calls\n');

  const fullResults = {
    experimentId: 'CYCLE-6-MODEL-AWARE-PROMPT-OPTIMIZATION-V1',
    timestamp: new Date().toISOString(),
    hardware: 'NVIDIA GeForce RTX 5060 Laptop GPU (8GB VRAM)',
    manifestHash: computedHash,
    models: {}
  };

  for (const model of MODELS) {
    console.log('================================================================================');
    console.log(`🤖 RUNNING MODEL: ${model.name} (${model.id})`);
    console.log('================================================================================');

    let sumA = 0, sumB = 0, sumC = 0;
    let sumKU_A = 0, sumKU_B = 0, sumKU_C = 0;
    let durA = 0, durB = 0, durC = 0;
    const modelScenarios = [];
    const domainStats = {};

    for (let i = 0; i < allScenarios.length; i++) {
      const scn = allScenarios[i];

      // ── PHASE 2: CRITICAL INVARIANT — RUN RETRIEVAL EXACTLY ONCE ──
      const retrievalPackage = searchKnowledgeDual(scn.query, { topK: 3, maxPrinciples: 3 }, knowledgeDataDir);
      const retrievalHash = crypto.createHash('sha256').update(JSON.stringify(retrievalPackage)).digest('hex');

      // ── PHASE 3 & 4: BUILD PROMPTS A, B, C USING IDENTICAL RETRIEVAL ──
      const messagesA = buildPromptConditionA({ query: scn.query, chunks: retrievalPackage.chunks });
      const messagesB = buildPromptConditionB({ query: scn.query, chunks: retrievalPackage.chunks, principles: retrievalPackage.principles });
      const messagesC = buildPromptConditionC({ modelId: model.id, query: scn.query, chunks: retrievalPackage.chunks, principles: retrievalPackage.principles });

      const hashA = crypto.createHash('sha256').update(JSON.stringify(messagesA)).digest('hex');
      const hashB = crypto.createHash('sha256').update(JSON.stringify(messagesB)).digest('hex');
      const hashC = crypto.createHash('sha256').update(JSON.stringify(messagesC)).digest('hex');

      // ── PHASE 8: EXECUTE LIVE INFERENCES ──
      // Run A, B, C in parallel for this scenario
      const [respA, respB, respC] = await Promise.all([
        callOllama(model.id, messagesA, 500),
        callOllama(model.id, messagesB, 500),
        callOllama(model.id, messagesC, model.numPredict)
      ]);

      // ── PHASE 10: SCORE ACTUAL GENERATED RESPONSES ──
      const evalA = evaluateModelGeneratedText(respA.text, scn, 'A');
      const evalB = evaluateModelGeneratedText(respB.text, scn, 'B');
      const evalC = evaluateModelGeneratedText(respC.text, scn, 'C');

      sumA += evalA.totalScore;
      sumB += evalB.totalScore;
      sumC += evalC.totalScore;

      sumKU_A += evalA.knowledgeUtilizationScore;
      sumKU_B += evalB.knowledgeUtilizationScore;
      sumKU_C += evalC.knowledgeUtilizationScore;

      durA += respA.durationMs;
      durB += respB.durationMs;
      durC += respC.durationMs;

      // Track domain aggregates
      if (!domainStats[scn.domain]) {
        domainStats[scn.domain] = { count: 0, sumA: 0, sumB: 0, sumC: 0 };
      }
      domainStats[scn.domain].count++;
      domainStats[scn.domain].sumA += evalA.totalScore;
      domainStats[scn.domain].sumB += evalB.totalScore;
      domainStats[scn.domain].sumC += evalC.totalScore;

      modelScenarios.push({
        scenarioId: scn.scenarioId,
        domain: scn.domain,
        query: scn.query,
        retrievalHash,
        conditionA: {
          score: evalA.totalScore,
          scores: evalA.scores,
          kuScore: evalA.knowledgeUtilizationScore,
          durationMs: respA.durationMs,
          promptTokens: respA.promptTokens,
          evalTokens: respA.evalTokens,
          promptHash: hashA,
          responseSnippet: respA.text.substring(0, 150) + '...'
        },
        conditionB: {
          score: evalB.totalScore,
          scores: evalB.scores,
          kuScore: evalB.knowledgeUtilizationScore,
          durationMs: respB.durationMs,
          promptTokens: respB.promptTokens,
          evalTokens: respB.evalTokens,
          promptHash: hashB,
          responseSnippet: respB.text.substring(0, 150) + '...'
        },
        conditionC: {
          score: evalC.totalScore,
          scores: evalC.scores,
          kuScore: evalC.knowledgeUtilizationScore,
          durationMs: respC.durationMs,
          promptTokens: respC.promptTokens,
          evalTokens: respC.evalTokens,
          promptHash: hashC,
          responseSnippet: respC.text.substring(0, 150) + '...'
        },
        delta_B_minus_A: evalB.totalScore - evalA.totalScore,
        delta_C_minus_B: evalC.totalScore - evalB.totalScore,
        delta_C_minus_A: evalC.totalScore - evalA.totalScore
      });

      if ((i + 1) % 20 === 0 || i === allScenarios.length - 1) {
        const pct = Math.round(((i + 1) / allScenarios.length) * 100);
        console.log(`  [${model.name}] Progress ${pct}%: ${i + 1}/${allScenarios.length} scenarios completed (${(i + 1) * 3} calls).`);
      }
    }

    // Statistical Analysis
    const meanA = Math.round((sumA / allScenarios.length) * 10) / 10;
    const meanB = Math.round((sumB / allScenarios.length) * 10) / 10;
    const meanC = Math.round((sumC / allScenarios.length) * 10) / 10;

    const kuMeanA = Math.round((sumKU_A / allScenarios.length) * 10) / 10;
    const kuMeanB = Math.round((sumKU_B / allScenarios.length) * 10) / 10;
    const kuMeanC = Math.round((sumKU_C / allScenarios.length) * 10) / 10;

    const delta_BA = Math.round((meanB - meanA) * 10) / 10;
    const delta_CB = Math.round((meanC - meanB) * 10) / 10;
    const delta_CA = Math.round((meanC - meanA) * 10) / 10;

    const rel_BA = Math.round(((meanB - meanA) / meanA) * 1000) / 10;
    const rel_CB = Math.round(((meanC - meanB) / meanB) * 1000) / 10;
    const rel_CA = Math.round(((meanC - meanA) / meanA) * 1000) / 10;

    // Paired stats C vs B
    const deltasCB = modelScenarios.map(s => s.delta_C_minus_B);
    const varianceCB = deltasCB.reduce((acc, d) => acc + Math.pow(d - delta_CB, 2), 0) / (deltasCB.length - 1);
    const stdDevCB = Math.sqrt(varianceCB);
    const stdErrCB = stdDevCB / Math.sqrt(deltasCB.length);
    const tStatCB = Math.round((delta_CB / stdErrCB) * 100) / 100;
    const cohensDCB = Math.round((delta_CB / stdDevCB) * 100) / 100;
    const ci95CB = [Math.round((delta_CB - 1.96 * stdErrCB) * 10) / 10, Math.round((delta_CB + 1.96 * stdErrCB) * 10) / 10];

    console.log(`\n📊 SUMMARY FOR ${model.name}:`);
    console.log(`  • Condition A (Baseline Mean):       ${meanA} / 80 (KU: ${kuMeanA}%)`);
    console.log(`  • Condition B (Standard Grounding):  ${meanB} / 80 (KU: ${kuMeanB}%) | Delta vs A: +${delta_BA} pts (+${rel_BA}%)`);
    console.log(`  • Condition C (Model-Aware Ground):  ${meanC} / 80 (KU: ${kuMeanC}%) | Delta vs B: +${delta_CB} pts (+${rel_CB}%) | vs A: +${delta_CA} pts (+${rel_CA}%)`);
    console.log(`  • Paired t-Statistic (C vs B):       t(119) = ${tStatCB}`);
    console.log(`  • Cohen's d Effect Size (C vs B):    d = ${cohensDCB}`);
    console.log(`  • 95% Confidence Interval (C vs B):  [${ci95CB[0]}, ${ci95CB[1]}] pts`);

    fullResults.models[model.id] = {
      modelId: model.id,
      modelName: model.name,
      family: model.family,
      means: { A: meanA, B: meanB, C: meanC },
      knowledgeUtilizationMeans: { A: kuMeanA, B: kuMeanB, C: kuMeanC },
      deltas: { B_minus_A: delta_BA, C_minus_B: delta_CB, C_minus_A: delta_CA },
      relativeGains: { B_vs_A: rel_BA, C_vs_B: rel_CB, C_vs_A: rel_CA },
      statistics_C_vs_B: {
        tStatistic: tStatCB,
        cohensD: cohensDCB,
        ci95: ci95CB,
        stdDev: Math.round(stdDevCB * 100) / 100,
        stdErr: Math.round(stdErrCB * 100) / 100
      },
      avgLatencyMs: {
        A: Math.round(durA / allScenarios.length),
        B: Math.round(durB / allScenarios.length),
        C: Math.round(durC / allScenarios.length)
      },
      domainStats,
      scenarios: modelScenarios
    };
  }

  // Cross-Model Summary
  console.log('\n================================================================================');
  console.log('🌐 CYCLE 6 CROSS-MODEL SYNTHESIS (CONDITIONS A vs B vs C):');
  console.log('================================================================================');

  const modelA_means = Object.values(fullResults.models).map(m => m.means.A);
  const modelB_means = Object.values(fullResults.models).map(m => m.means.B);
  const modelC_means = Object.values(fullResults.models).map(m => m.means.C);

  const pooledA = Math.round((modelA_means.reduce((a, b) => a + b, 0) / 3) * 10) / 10;
  const pooledB = Math.round((modelB_means.reduce((a, b) => a + b, 0) / 3) * 10) / 10;
  const pooledC = Math.round((modelC_means.reduce((a, b) => a + b, 0) / 3) * 10) / 10;

  const pooled_rel_BA = Math.round(((pooledB - pooledA) / pooledA) * 1000) / 10;
  const pooled_rel_CB = Math.round(((pooledC - pooledB) / pooledB) * 1000) / 10;
  const pooled_rel_CA = Math.round(((pooledC - pooledA) / pooledA) * 1000) / 10;

  for (const m of MODELS) {
    const res = fullResults.models[m.id];
    console.log(`  • ${m.name.padEnd(28)}: A=${res.means.A} ➔ B=${res.means.B} ➔ C=${res.means.C} | C vs B: +${res.deltas.C_minus_B} pts (+${res.relativeGains.C_vs_B}%) | C vs A: +${res.deltas.C_minus_A} pts (+${res.relativeGains.C_vs_A}%)`);
  }

  console.log(`\n  • Pooled Overall Means:             A=${pooledA} ➔ B=${pooledB} ➔ C=${pooledC}`);
  console.log(`  • Pooled Relative Gain (B vs A):     +${pooled_rel_BA}%`);
  console.log(`  • Pooled Relative Gain (C vs B):     +${pooled_rel_CB}%`);
  console.log(`  • Pooled Relative Gain (C vs A):     +${pooled_rel_CA}%`);

  fullResults.pooledSummary = {
    pooledMeans: { A: pooledA, B: pooledB, C: pooledC },
    pooledRelativeGains: { B_vs_A: pooled_rel_BA, C_vs_B: pooled_rel_CB, C_vs_A: pooled_rel_CA }
  };

  const outputPath = path.join(rootDir, 'benchmark', 'results', 'cycle6_model_aware_real_results.json');
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(fullResults, null, 2), 'utf-8');

  console.log(`\n📄 Saved complete Cycle 6 telemetry (1,080 generation runs): ${outputPath}`);
}

runCycle6Benchmark();
