/**
 * DevOpsLocalPilot v2.0 — AI Provider Manager
 * 
 * Commercial Invariants:
 * 1. Provider Abstraction: Decoupled from Ollama; supports future providers (vLLM, OpenAI-compatible).
 * 2. Onboarding Lifecycle:
 *    - PROVIDER_OFFLINE (Clean guidance)
 *    - PROVIDER_NO_MODELS (Streaming pull with progress updates)
 *    - PROVIDER_READY (Verified live inference ping)
 * 3. Configuration-Driven: Recommended model and provider are configurable defaults.
 * 4. Strict Readiness Invariant: Daemon alive + Model downloaded + Inference verified = AI_READY.
 */

import http from 'http';

export const PROVIDER_TYPES = {
  OLLAMA: 'ollama',
  OPENAI_COMPATIBLE: 'openai_compatible'
};

export const PROVIDER_STATES = {
  OFFLINE: 'OFFLINE',
  NO_MODELS: 'NO_MODELS',
  MODEL_PULLING: 'MODEL_PULLING',
  VERIFYING: 'VERIFYING',
  READY: 'READY',
  ERROR: 'ERROR'
};

export const DEFAULT_AI_CONFIG = {
  recommendedProvider: PROVIDER_TYPES.OLLAMA,
  recommendedModel: 'qwen2.5-coder:latest',
  fallbackModel: 'llama3.1:8b',
  host: process.env.OLLAMA_HOST || 'http://localhost:11434'
};

/**
 * Low-level HTTP utility
 */
function requestHttp(urlStr, options = {}, postData = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const reqOptions = {
      hostname: url.hostname,
      port: url.port || (url.protocol === 'https:' ? 443 : 80),
      path: url.pathname + url.search,
      method: options.method || 'GET',
      headers: options.headers || {}
    };

    const req = http.request(reqOptions, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        resolve({ statusCode: res.statusCode, body, headers: res.headers });
      });
    });

    req.on('error', reject);
    req.setTimeout(options.timeout || 10000, () => {
      req.destroy();
      reject(new Error('Request timed out'));
    });

    if (postData) {
      req.write(postData);
    }
    req.end();
  });
}

/**
 * Ollama Reference Provider Implementation
 */
export class OllamaProvider {
  constructor(config = {}) {
    this.config = { ...DEFAULT_AI_CONFIG, ...config };
  }

  async checkStatus() {
    try {
      const res = await requestHttp(`${this.config.host}/api/tags`, { timeout: 3000 });
      if (res.statusCode === 200) {
        const data = JSON.parse(res.body);
        const models = (data.models || []).map(m => m.name);
        if (models.length === 0) {
          return {
            state: PROVIDER_STATES.NO_MODELS,
            host: this.config.host,
            models: [],
            recommendedModel: this.config.recommendedModel,
            guidance: 'AI provider is active, but no models are downloaded. Recommended model: ' + this.config.recommendedModel
          };
        }
        return {
          state: PROVIDER_STATES.READY,
          host: this.config.host,
          models: models,
          activeModel: models.includes(this.config.recommendedModel) ? this.config.recommendedModel : models[0]
        };
      }
      return {
        state: PROVIDER_STATES.OFFLINE,
        host: this.config.host,
        guidance: 'Ollama is unreachable at ' + this.config.host + '. Please launch Ollama to enable AI inference.'
      };
    } catch (err) {
      return {
        state: PROVIDER_STATES.OFFLINE,
        host: this.config.host,
        guidance: 'Ollama is offline. Start Ollama with: ollama serve'
      };
    }
  }

  async verifyInference(modelName) {
    const targetModel = modelName || this.config.recommendedModel;
    try {
      const payload = JSON.stringify({
        model: targetModel,
        messages: [{ role: 'user', content: 'Ping: return word PONG' }],
        stream: false,
        options: { temperature: 0.0 }
      });

      const res = await requestHttp(`${this.config.host}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        timeout: 10000
      }, payload);

      if (res.statusCode === 200) {
        const parsed = JSON.parse(res.body);
        const content = parsed.message ? parsed.message.content : '';
        return {
          verified: true,
          model: targetModel,
          responseSnippet: content.slice(0, 50).trim()
        };
      }
      return { verified: false, error: 'Provider returned HTTP ' + res.statusCode };
    } catch (err) {
      return { verified: false, error: err.message };
    }
  }

  async pullModel(modelName, onProgress = null) {
    const targetModel = modelName || this.config.recommendedModel;
    return new Promise((resolve, reject) => {
      const url = new URL(`${this.config.host}/api/pull`);
      const payload = JSON.stringify({ name: targetModel, stream: true });

      const req = http.request({
        hostname: url.hostname,
        port: url.port,
        path: url.pathname,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      }, (res) => {
        let buffer = '';
        res.on('data', (chunk) => {
          buffer += chunk.toString();
          const lines = buffer.split('\n');
          buffer = lines.pop(); // keep last incomplete chunk

          for (const line of lines) {
            if (!line.trim()) continue;
            try {
              const event = JSON.parse(line);
              if (onProgress && typeof onProgress === 'function') {
                onProgress({
                  status: event.status,
                  completed: event.completed || 0,
                  total: event.total || 0,
                  percent: event.total ? Math.round((event.completed / event.total) * 100) : 0
                });
              }
            } catch (e) {}
          }
        });

        res.on('end', () => {
          resolve({ success: true, model: targetModel });
        });
      });

      req.on('error', reject);
      req.write(payload);
      req.end();
    });
  }
}

/**
 * AI Provider Manager Singleton / Factory
 */
export class AIProviderManager {
  constructor(config = {}) {
    this.config = { ...DEFAULT_AI_CONFIG, ...config };
    this.provider = new OllamaProvider(this.config);
  }

  async getOnboardingStatus() {
    const status = await this.provider.checkStatus();
    if (status.state === PROVIDER_STATES.READY) {
      const verify = await this.provider.verifyInference(status.activeModel);
      return {
        ...status,
        inferenceVerified: verify.verified,
        isAiReady: verify.verified
      };
    }
    return {
      ...status,
      inferenceVerified: false,
      isAiReady: false
    };
  }

  async provisionRecommendedModel(onProgress = null) {
    const pullResult = await this.provider.pullModel(this.config.recommendedModel, onProgress);
    const verify = await this.provider.verifyInference(this.config.recommendedModel);
    return {
      ...pullResult,
      verified: verify.verified,
      isAiReady: verify.verified
    };
  }
}
