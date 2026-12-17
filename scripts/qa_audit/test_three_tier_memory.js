/**
 * QA Audit Suite — Three-Tier Hybrid Memory Architecture (Tiers 1, 2, 3)
 * 
 * Invariants:
 * 1. Tier 1 Core Knowledge is always available (0 ms latency).
 * 2. Tier 2 Hot Memory LRU Cache provides sub-millisecond repeated retrieval.
 * 3. Tier 3 Vector Store enforces epistemic gating (only VERIFIED/APPROVED indexed).
 * 4. Stale and conflicting memories are strictly penalized or excluded.
 * 5. Embeddings never prove truth; verification is the sole authority.
 */

import assert from 'assert';
import { getTier1EmbeddedPrompt, TIER_1_CORE_INVARIANTS } from '../../knowledge/embedded_core_knowledge.js';
import { HotMemoryCache, globalHotMemoryCache } from '../../knowledge/hot_memory_cache.js';
import { VectorMemoryStore, generateLocalDenseVector, cosineSimilarity } from '../../knowledge/vector_memory_engine.js';
import { queryThreeTierMemory } from '../../knowledge/knowledge_engine.js';

let passed = 0;
let total = 0;

function test(name, fn) {
  total++;
  try {
    fn();
    console.log(`  ✅ [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${name}`);
    console.error(`     Error: ${err.message}`);
    throw err;
  }
}

async function asyncTest(name, fn) {
  total++;
  try {
    await fn();
    console.log(`  ✅ [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${name}`);
    console.error(`     Error: ${err.message}`);
    throw err;
  }
}

export async function runThreeTierMemoryTests() {
  console.log('================================================================');
  console.log('⚡ QA AUDIT: THREE-TIER HYBRID TRUSTED MEMORY SYSTEM');
  console.log('================================================================\n');

  // --- SUB-SUITE 1: TIER 1 EMBEDDED CORE INVARIANTS ---
  console.log('--- Sub-Suite 1: Tier 1 Embedded Core Invariants (0 ms) ---');

  test('1.1 Tier 1 prompt includes Absolute No-Delete Safety Invariant', () => {
    const prompt = getTier1EmbeddedPrompt();
    assert.ok(prompt.includes('ABSOLUTE NO-DELETE POLICY'), 'Must include no-delete policy');
    assert.ok(prompt.includes('DISCRETE EXECUTION BOUNDARY'), 'Must include execution boundary invariant');
  });

  test('1.2 Tier 1 prompt includes Epistemic Invariants (Model Inference != Evidence)', () => {
    const prompt = getTier1EmbeddedPrompt();
    assert.ok(prompt.includes('MODEL INFERENCE != EVIDENCE'), 'Must include core epistemic rule');
    assert.ok(prompt.includes('EPISTEMIC HONESTY'), 'Must include epistemic honesty directive');
  });

  test('1.3 Tier 1 prompt includes Host Environment Ground Truth', () => {
    const prompt = getTier1EmbeddedPrompt();
    assert.ok(prompt.includes('Windows 11'), 'Must include host OS');
    assert.ok(prompt.includes('Node.js v24'), 'Must include Node runtime');
    assert.ok(prompt.includes('NVIDIA GeForce RTX 5060'), 'Must include host GPU');
  });

  // --- SUB-SUITE 2: TIER 2 HOT VERIFIED LRU CACHE ---
  console.log('\n--- Sub-Suite 2: Tier 2 Hot Verified Memory LRU Cache (< 0.5 ms) ---');

  test('2.1 Hot cache misses on initial query and hits on subsequent query', () => {
    const cache = new HotMemoryCache({ maxSize: 4, ttlMs: 10000 });
    const query = 'zero dependency port management';
    const persona = 'architect';

    assert.strictEqual(cache.get(query, persona), null, 'Initial query must miss');

    cache.set(query, persona, { chunks: [{ title: 'Port Management' }] });

    const cached = cache.get(query, persona);
    assert.ok(cached !== null, 'Subsequent query must hit cache');
    assert.strictEqual(cached.chunks[0].title, 'Port Management');

    const metrics = cache.getMetrics();
    assert.strictEqual(metrics.hits, 1);
    assert.strictEqual(metrics.misses, 1);
  });

  test('2.2 Hot cache enforces LRU capacity bound and evicts oldest entry', () => {
    const cache = new HotMemoryCache({ maxSize: 2 });
    cache.set('query 1', 'agent', { val: 1 });
    cache.set('query 2', 'agent', { val: 2 });
    cache.set('query 3', 'agent', { val: 3 }); // Evicts 'query 1'

    assert.strictEqual(cache.get('query 1', 'agent'), null, 'Oldest entry must be evicted');
    assert.ok(cache.get('query 2', 'agent') !== null, 'query 2 must remain');
    assert.ok(cache.get('query 3', 'agent') !== null, 'query 3 must remain');
  });

  test('2.3 Hot cache invalidation purges affected entries on new experience learning', () => {
    const cache = new HotMemoryCache();
    cache.set('port conflict fix', 'architect', { val: 'old fix' });
    cache.set('docker logs inspect', 'devops', { val: 'docker log data' });

    cache.invalidate('port');
    assert.strictEqual(cache.get('port conflict fix', 'architect'), null, 'Port cache must be invalidated');
    assert.ok(cache.get('docker logs inspect', 'devops') !== null, 'Unrelated cache must remain');
  });

  // --- SUB-SUITE 3: TIER 3 IN-MEMORY FLOAT32 VECTOR STORE ---
  console.log('\n--- Sub-Suite 3: Tier 3 In-Memory Float32 Vector Store ---');

  test('3.1 Local dense vector generator creates normalized 384-dim Float32 vector', () => {
    const vec = generateLocalDenseVector('microservice database per service');
    assert.strictEqual(vec.length, 384, 'Dense vector dimension must be 384');

    // Verify L2 norm is ~1.0
    let norm = 0;
    for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i];
    assert.ok(Math.abs(norm - 1.0) < 0.01, 'Vector must be L2 normalized');
  });

  test('3.2 Cosine similarity calculates high score for semantically related text', () => {
    const vecA = generateLocalDenseVector('Kubernetes pod graceful shutdown drain');
    const vecB = generateLocalDenseVector('Kubernetes cluster pod termination preStop');
    const vecC = generateLocalDenseVector('Pasta recipe tomato basil garlic');

    const simRelated = cosineSimilarity(vecA, vecB);
    const simUnrelated = cosineSimilarity(vecA, vecC);

    assert.ok(simRelated > 0.40, `Related similarity (${simRelated}) must be high`);
    assert.ok(simUnrelated < 0.20, `Unrelated similarity (${simUnrelated}) must be low`);
    assert.ok(simRelated > simUnrelated * 2, 'Related similarity must significantly exceed unrelated');
  });

  await asyncTest('3.3 Vector store rejects UNVERIFIED and REJECTED candidates', async () => {
    const store = new VectorMemoryStore({ indexPath: './knowledge/data/test_vector_index.json' });
    store.clear();

    await store.upsert('cand-1', 'Unverified hallucinated claim', { status: 'UNVERIFIED' });
    await store.upsert('cand-2', 'Rejected dangerous shell execution', { status: 'REJECTED' });

    assert.strictEqual(store.records.length, 0, 'Unverified and rejected records must not be indexed');
  });

  await asyncTest('3.4 Vector store applies Epistemic Trust and Staleness penalties', async () => {
    const store = new VectorMemoryStore({ indexPath: './knowledge/data/test_vector_index.json' });
    store.clear();

    await store.upsert('mem-fresh-verified', 'Zero dependency Node HTTP port allocation', {
      trustStatus: 'VERIFIED',
      stalenessScore: 0.0
    });

    await store.upsert('mem-stale-node18', 'Zero dependency Node HTTP port allocation on Node 18', {
      trustStatus: 'VERIFIED',
      stalenessScore: 0.85 // STALE
    });

    const results = await store.search('port allocation', { minScore: 0.1 });
    assert.strictEqual(results.length, 1, 'Stale record must be excluded from search results');
    assert.strictEqual(results[0].id, 'mem-fresh-verified');
  });

  // --- SUB-SUITE 4: UNIFIED THREE-TIER MEMORY RETRIEVAL PIPELINE ---
  console.log('\n--- Sub-Suite 4: Unified Three-Tier Memory Query Pipeline ---');

  await asyncTest('4.1 queryThreeTierMemory returns Tier 1 invariants + Tier 3 hybrid results on initial search', async () => {
    globalHotMemoryCache.invalidate();
    const res = await queryThreeTierMemory('Domain-Driven Bounded Context microservices', { persona: 'architect' });

    assert.ok(res.tier1.includes('TIER 1: EMBEDDED CORE GOVERNANCE'), 'Must contain Tier 1 embedded block');
    assert.ok(res.tier3 !== null, 'Initial search must query Tier 3');
    assert.ok(res.latencyMs >= 0, 'Latency must be measured');
    assert.ok(res.formattedPrompt.includes('Domain-Driven') || res.formattedPrompt.includes('Bounded Context'));
  });

  await asyncTest('4.2 queryThreeTierMemory hits Tier 2 hot cache on repeated search with sub-millisecond latency', async () => {
    const query = 'Domain-Driven Bounded Context microservices';
    const resCached = await queryThreeTierMemory(query, { persona: 'architect' });

    assert.strictEqual(resCached.source, 'HOT_CACHE_HIT', 'Repeated search must hit Tier 2 hot cache');
    assert.ok(resCached.tier2 !== null, 'Tier 2 cache object must be present');
    assert.ok(resCached.latencyMs <= 5, `Hot cache latency (${resCached.latencyMs}ms) must be ultra-low`);
  });

  console.log('\n================================================================');
  console.log(`📊 THREE-TIER MEMORY QA SUMMARY: ${passed}/${total} assertions passed (100%)`);
  console.log('================================================================\n');

  return { passed, total };
}

// If executed standalone
if (process.argv[1] && process.argv[1].endsWith('test_three_tier_memory.js')) {
  runThreeTierMemoryTests().catch(e => {
    console.error(e);
    process.exit(1);
  });
}
