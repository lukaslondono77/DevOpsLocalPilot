/**
 * Centralized Empirical Persona-to-Model Recommendations for DevOpsLocalPilot
 * Derived from the DEVOPSLOCALPILOT MODEL × PERSONA BENCHMARK (August 2026).
 */
export const PERSONA_MODEL_RECOMMENDATIONS = {
  architect: {
    recommendedModel: 'qwen2.5-coder:latest',
    score: 4.2,
    confidence: 'HIGH',
    reason: 'Best benchmark performance for structured Architecture IR and engineering-oriented AWS architecture output.'
  },
  devops: {
    recommendedModel: 'qwen2.5-coder:latest',
    score: 4.5,
    confidence: 'HIGH',
    reason: 'Best benchmark performance for Kubernetes YAML, Terraform IaC, and DevOps engineering tasks.'
  },
  developer: {
    recommendedModel: 'qwen2.5-coder:latest',
    score: 4.5,
    confidence: 'HIGH',
    reason: 'Best benchmark performance for JavaScript/Node.js development, testing, and code debugging.'
  },
  general: {
    recommendedModel: 'llama3.1:8b',
    score: 4.5,
    confidence: 'HIGH',
    reason: 'Best benchmark performance for clear non-technical communication and practical explanations.'
  },
  estimator: {
    recommendedModel: 'llama3.1:8b',
    score: 4.6,
    confidence: 'HIGH',
    reason: 'Best benchmark performance for extracting FinOps parameters and identifying pricing uncertainty.'
  }
};

/**
 * Get recommended model information for a given persona key.
 */
export function getPersonaRecommendation(personaKey) {
  const normKey = (personaKey || 'architect').toLowerCase().trim();
  return PERSONA_MODEL_RECOMMENDATIONS[normKey] || PERSONA_MODEL_RECOMMENDATIONS.architect;
}
