/**
 * DevOpsLocalPilot — Tier 2 Hot Verified Memory Cache Engine
 * 
 * Invariant:
 * 1. Bounded in-memory LRU cache (default 32 items, 1 hour TTL).
 * 2. Caches only VERIFIED experiences, negative caution warnings, and curated knowledge.
 * 3. Sub-millisecond O(1) retrieval for recurring verified queries.
 * 4. Automatic cache invalidation upon new experience promotion or SemVer drift.
 */

import crypto from 'crypto';

export class HotMemoryCache {
  constructor(options = {}) {
    this.maxSize = options.maxSize || 32;
    this.ttlMs = options.ttlMs || 60 * 60 * 1000; // 1 hour default
    this.cache = new Map(); // key -> { value, timestamp, hits, stalenessScore }
    this.stats = {
      hits: 0,
      misses: 0,
      evictions: 0,
      invalidations: 0
    };
  }

  /**
   * Generates deterministic cache key from normalized query tokens and persona.
   */
  generateKey(query, persona = 'agent') {
    if (!query || typeof query !== 'string') return null;
    const normalized = query.toLowerCase().replace(/[^\w\s]/g, ' ').split(/\s+/).filter(Boolean).sort().join('_');
    return `${persona}::${normalized}`;
  }

  /**
   * Get cached memory for a query if fresh and within TTL.
   */
  get(query, persona = 'agent') {
    const key = this.generateKey(query, persona);
    if (!key || !this.cache.has(key)) {
      this.stats.misses++;
      return null;
    }

    const entry = this.cache.get(key);
    const now = Date.now();

    // Check TTL
    if (now - entry.timestamp > this.ttlMs) {
      this.cache.delete(key);
      this.stats.misses++;
      this.stats.evictions++;
      return null;
    }

    // Refresh LRU position (delete and re-insert)
    this.cache.delete(key);
    entry.hits++;
    this.cache.set(key, entry);
    this.stats.hits++;

    return entry.value;
  }

  /**
   * Store verified memory results into the hot cache.
   */
  set(query, persona = 'agent', value, options = {}) {
    const key = this.generateKey(query, persona);
    if (!key || !value) return;

    // Enforce max capacity by evicting oldest item
    if (this.cache.size >= this.maxSize) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
      this.stats.evictions++;
    }

    this.cache.set(key, {
      value,
      timestamp: Date.now(),
      hits: 0,
      stalenessScore: options.stalenessScore || 0.0
    });
  }

  /**
   * Invalidate all cache entries or entries matching a specific topic/keyword.
   */
  invalidate(topicFilter = null) {
    if (!topicFilter) {
      this.stats.invalidations += this.cache.size;
      this.cache.clear();
      return;
    }

    const filterLower = topicFilter.toLowerCase();
    for (const [key, entry] of this.cache.entries()) {
      if (key.toLowerCase().includes(filterLower)) {
        this.cache.delete(key);
        this.stats.invalidations++;
      }
    }
  }

  /**
   * Get cache telemetry metrics.
   */
  getMetrics() {
    const totalRequests = this.stats.hits + this.stats.misses;
    const hitRate = totalRequests > 0 ? (this.stats.hits / totalRequests) : 0;
    return {
      size: this.cache.size,
      maxSize: this.maxSize,
      hits: this.stats.hits,
      misses: this.stats.misses,
      hitRate: Math.round(hitRate * 1000) / 1000,
      evictions: this.stats.evictions,
      invalidations: this.stats.invalidations
    };
  }
}

// Global Singleton Instance
export const globalHotMemoryCache = new HotMemoryCache();
