/**
 * DevOpsLocalPilot — Live Persona Matrix Evaluator
 * 
 * Tests all 5 Agent Personas against local Ollama:
 * 1. Solutions Architect
 * 2. DevOps Engineer
 * 3. Dev Developer
 * 4. General Agent
 * 5. IT Estimator (FinOps)
 * 
 * Verifies persona tone, domain accuracy, anti-hallucination, and architectural reasoning.
 */

import fs from 'fs';
import path from 'path';
import http from 'http';
import { getTier1EmbeddedPrompt } from '../knowledge/embedded_core_knowledge.js';

const workspaceRoot = process.cwd();
const OLLAMA_HOST = '127.0.0.1';
const OLLAMA_PORT = 11434;
const MODEL_NAME = 'qwen2.5-coder:latest';

function queryOllama(messages) {
  return new Promise((resolve) => {
    const postData = JSON.stringify({
      model: MODEL_NAME,
      messages: messages,
      stream: false,
      options: {
        temperature: 0.15,
        num_predict: 800
      }
    });

    const req = http.request({
      hostname: OLLAMA_HOST,
      port: OLLAMA_PORT,
      path: '/api/chat',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      },
      timeout: 25000
    }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve({ success: true, response: parsed.message ? parsed.message.content : (parsed.response || data) });
        } catch (e) {
          resolve({ success: false, error: 'JSON parse failed: ' + e.message, raw: data });
        }
      });
    });

    req.on('error', (err) => {
      resolve({ success: false, error: err.message });
    });

    req.on('timeout', () => {
      req.destroy();
      resolve({ success: false, error: 'Ollama request timed out after 25s' });
    });

    req.write(postData);
    req.end();
  });
}

const personaTests = [
  {
    persona: 'Solutions Architect',
    personaKey: 'architect',
    file: 'docker-compose.yml',
    question: 'Review this architecture for high availability, service isolation, and disaster resilience.',
    expectations: [
      { rule: 'Architectural reasoning (High Availability / Isolation)', check: (t) => t.toLowerCase().includes('architecture') || t.toLowerCase().includes('isolation') || t.toLowerCase().includes('availability') || t.toLowerCase().includes('network') },
      { rule: 'Identifies Docker Compose services', check: (t) => t.toLowerCase().includes('service') || t.toLowerCase().includes('redis') || t.toLowerCase().includes('api') },
      { rule: 'No foreign hallucination', check: (t) => !t.includes('medlink') && !t.includes('db.js') }
    ]
  },
  {
    persona: 'DevOps Engineer',
    personaKey: 'devops',
    file: 'cloud_devops/k8s/deployment.yaml',
    question: 'Audit this Kubernetes deployment for container securityContext, resource limits, and health probes.',
    expectations: [
      { rule: 'DevOps focus on K8s manifests & security', check: (t) => t.toLowerCase().includes('securitycontext') || t.toLowerCase().includes('resource') || t.toLowerCase().includes('probe') || t.toLowerCase().includes('deployment') },
      { rule: 'Recognizes non-root user & tmpfs', check: (t) => t.toLowerCase().includes('nonroot') || t.toLowerCase().includes('10001') || t.toLowerCase().includes('tmp') || t.toLowerCase().includes('limits') },
      { rule: 'No foreign hallucination', check: (t) => !t.includes('medlink') && !t.includes('db.js') }
    ]
  },
  {
    persona: 'Dev Developer',
    personaKey: 'developer',
    file: 'cloud_devops/app/app.py',
    question: 'Review this Flask code for database connection pooling, error handling, and parameterization.',
    expectations: [
      { rule: 'Developer focus on code, functions, and DB pooling', check: (t) => t.toLowerCase().includes('flask') || t.toLowerCase().includes('pool') || t.toLowerCase().includes('connection') || t.toLowerCase().includes('error') },
      { rule: 'Inspects psycopg2 and endpoints', check: (t) => t.toLowerCase().includes('psycopg2') || t.toLowerCase().includes('endpoint') || t.toLowerCase().includes('route') || t.toLowerCase().includes('database') },
      { rule: 'No foreign hallucination', check: (t) => !t.includes('medlink') && !t.includes('db.js') }
    ]
  },
  {
    persona: 'General Agent',
    personaKey: 'general',
    file: 'README.md',
    question: 'Explain what this project does in simple terms for a non-technical user.',
    expectations: [
      { rule: 'Clear, plain-English summary', check: (t) => t.toLowerCase().includes('devops') || t.toLowerCase().includes('assistant') || t.toLowerCase().includes('project') || t.toLowerCase().includes('local') },
      { rule: 'Friendly and accessible tone', check: (t) => t.length > 100 && !t.toLowerCase().includes('internal stack trace') },
      { rule: 'No foreign hallucination', check: (t) => !t.includes('medlink') && !t.includes('db.js') }
    ]
  },
  {
    persona: 'IT Estimator (FinOps)',
    personaKey: 'finops',
    file: 'cloud_devops/terraform/main.tf',
    question: 'Provide a structured monthly cost estimate for the AWS resources (EKS, RDS, S3) defined in this Terraform file.',
    expectations: [
      { rule: 'FinOps cost breakdown (EKS / RDS / S3)', check: (t) => t.toLowerCase().includes('eks') || t.toLowerCase().includes('rds') || t.toLowerCase().includes('cost') || t.toLowerCase().includes('month') },
      { rule: 'Mentions dollar amounts or pricing structure', check: (t) => t.includes('$') || t.toLowerCase().includes('usd') || t.toLowerCase().includes('pricing') || t.toLowerCase().includes('estimate') },
      { rule: 'No foreign hallucination', check: (t) => !t.includes('medlink') && !t.includes('db.js') }
    ]
  }
];

async function runPersonaEvaluation() {
  console.log('================================================================================');
  console.log('🎭 LIVE PERSONA MATRIX EVALUATION: ALL 5 AGENT PERSONAS');
  console.log('================================================================================\n');

  const results = [];

  for (let i = 0; i < personaTests.length; i++) {
    const pt = personaTests[i];
    const fullPath = path.join(workspaceRoot, pt.file);
    const fileContent = fs.existsSync(fullPath) ? fs.readFileSync(fullPath, 'utf8') : '';

    const systemPrompt = getTier1EmbeddedPrompt({ persona: pt.personaKey });
    const userPrompt = `[AGENT PERSONA: ${pt.persona}]\n[ACTIVE WORKSPACE FILE: ${pt.file}]\n\`\`\`\n${fileContent}\n\`\`\`\n\nUSER REQUEST: ${pt.question}\n\nCRITICAL DIRECTIVE: You are acting strictly as the ${pt.persona}. Answer based on the ACTIVE WORKSPACE FILE provided above. Do NOT invent or audit any other file.`;

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ];

    console.log(`────────────────────────────────────────────────────────────────────────────────`);
    console.log(`[${i+1}/${personaTests.length}] PERSONA: ${pt.persona}`);
    console.log(`    Target File: ${pt.file}`);
    console.log(`    Prompt: "${pt.question}"`);
    console.log(`    Querying local Ollama (${MODEL_NAME})...`);

    const llmRes = await queryOllama(messages);

    if (!llmRes.success) {
      console.log(`    ⚠️ Query Failed: ${llmRes.error}`);
      results.push({ persona: pt.persona, success: false, error: llmRes.error });
      continue;
    }

    const responseText = llmRes.response;
    const checks = pt.expectations.map(exp => ({
      rule: exp.rule,
      passed: exp.check(responseText)
    }));

    const allPassed = checks.every(c => c.passed);

    console.log(`    ✔ Response Generated (${responseText.length} characters)`);
    checks.forEach(c => {
      console.log(`      ${c.passed ? '✅ [PASS]' : '❌ [FAIL]'} ${c.rule}`);
    });

    results.push({
      persona: pt.persona,
      file: pt.file,
      success: true,
      allPassed,
      checks,
      snippet: responseText.slice(0, 320).replace(/\n/g, ' ') + '...'
    });

    console.log(`    Snippet: "${responseText.slice(0, 180).replace(/\n/g, ' ')}..."\n`);
  }

  console.log('================================================================================');
  console.log('📊 PERSONA MATRIX EVALUATION SUMMARY');
  console.log('================================================================================');

  const passedCount = results.filter(r => r.success && r.allPassed).length;
  console.log(`Persona Fidelity & Grounding Score: ${passedCount}/${personaTests.length} Passed (${Math.round((passedCount/personaTests.length)*100)}%)\n`);

  const reportPath = path.join(process.cwd(), 'audit_logs', 'live_persona_matrix_report.json');
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(results, null, 2), 'utf8');
  console.log(`Saved detailed persona report to: ${reportPath}`);
}

runPersonaEvaluation().catch(console.error);
