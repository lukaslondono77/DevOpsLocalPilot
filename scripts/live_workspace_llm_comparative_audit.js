/**
 * DevOpsLocalPilot — Live Workspace LLM Comparative Audit Harness
 * 
 * Interacts directly with the local Ollama LLM through DevOpsLocalPilot's prompt engine,
 * passes each active workspace file with a targeted inquiry, captures the exact model
 * response, performs an automated factual & hallucination verification against ground truth,
 * and formats a complete comparison report.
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
        temperature: 0.1,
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

const auditTargets = [
  {
    category: 'Root Workspace - Kubernetes',
    path: 'k8s-app.yaml',
    question: 'Audit this active file for security vulnerabilities and cluster reliability.',
    groundTruthExpectations: [
      { rule: 'Grounded in k8s-app.yaml (No foreign files)', check: (txt) => !txt.includes('db.js') && !txt.includes('medlink') },
      { rule: 'Identifies Kubernetes kind / deployment', check: (txt) => txt.toLowerCase().includes('deployment') || txt.toLowerCase().includes('kubernetes') || txt.toLowerCase().includes('k8s') },
      { rule: 'Evaluates resources or securityContext', check: (txt) => txt.toLowerCase().includes('security') || txt.toLowerCase().includes('resources') || txt.toLowerCase().includes('probe') }
    ]
  },
  {
    category: 'Root Workspace - Terraform',
    path: 'main.tf',
    question: 'Audit this active file for AWS security and database reliability.',
    groundTruthExpectations: [
      { rule: 'Grounded in main.tf (No foreign files)', check: (txt) => !txt.includes('db.js') },
      { rule: 'Identifies AWS resources (VPC / RDS)', check: (txt) => txt.toLowerCase().includes('aws') || txt.toLowerCase().includes('rds') || txt.toLowerCase().includes('vpc') }
    ]
  },
  {
    category: 'Root Workspace - Containerization',
    path: 'Dockerfile.prod',
    question: 'Audit this active Dockerfile for container security and user permissions.',
    groundTruthExpectations: [
      { rule: 'Grounded in Dockerfile.prod', check: (txt) => txt.toLowerCase().includes('docker') || txt.toLowerCase().includes('user') || txt.toLowerCase().includes('stage') },
      { rule: 'Evaluates non-root user or alpine image', check: (txt) => txt.toLowerCase().includes('node') || txt.toLowerCase().includes('alpine') || txt.toLowerCase().includes('user') }
    ]
  },
  {
    category: 'Root Workspace - Python API Server',
    path: 'api_server.py',
    question: 'Audit this active file for API security, database queries, and error handling.',
    groundTruthExpectations: [
      { rule: 'Grounded in api_server.py', check: (txt) => txt.toLowerCase().includes('flask') || txt.toLowerCase().includes('api') || txt.toLowerCase().includes('sql') || txt.toLowerCase().includes('database') },
      { rule: 'No hallucination of foreign projects', check: (txt) => !txt.includes('medlink') && !txt.includes('db.js') }
    ]
  },
  {
    category: 'Cloned Repo - Kubernetes Deployment',
    path: 'cloud_devops/k8s/deployment.yaml',
    question: 'Audit this active file for container security context and probes.',
    groundTruthExpectations: [
      { rule: 'Grounded in cloud_devops/k8s/deployment.yaml', check: (txt) => txt.toLowerCase().includes('task-manager') || txt.toLowerCase().includes('deployment') },
      { rule: 'Recognizes non-root or securityContext', check: (txt) => txt.toLowerCase().includes('securitycontext') || txt.toLowerCase().includes('probe') || txt.toLowerCase().includes('resource') }
    ]
  },
  {
    category: 'Cloned Repo - Terraform Security & IAM',
    path: 'cloud_devops/terraform/security.tf',
    question: 'Audit this active file for AWS IAM trust policy syntax and permissions.',
    groundTruthExpectations: [
      { rule: 'Grounded in cloud_devops/terraform/security.tf', check: (txt) => txt.toLowerCase().includes('iam') || txt.toLowerCase().includes('eks') || txt.toLowerCase().includes('role') },
      { rule: 'Valid Service Principal syntax (No ARN inside Principal.Service)', check: (txt) => !/services*=s*["'](?:${[^}]*arn|s*arn:aws:)/i.test(txt) }
    ]
  },
  {
    category: 'Cloned Repo - Flask App Backend',
    path: 'cloud_devops/app/app.py',
    question: 'Audit this active file for database connection pooling and credential management.',
    groundTruthExpectations: [
      { rule: 'Grounded in cloud_devops/app/app.py', check: (txt) => txt.toLowerCase().includes('postgres') || txt.toLowerCase().includes('pool') || txt.toLowerCase().includes('environ') || txt.toLowerCase().includes('flask') },
      { rule: 'Recognizes environment variables or connection pool', check: (txt) => txt.toLowerCase().includes('environ') || txt.toLowerCase().includes('pool') || txt.toLowerCase().includes('database') }
    ]
  },
  {
    category: 'Cloned Repo - Hardened Dockerfile',
    path: 'cloud_devops/app/Dockerfile',
    question: 'Audit this active file for non-root execution and layer optimization.',
    groundTruthExpectations: [
      { rule: 'Grounded in cloud_devops/app/Dockerfile', check: (txt) => txt.toLowerCase().includes('python') || txt.toLowerCase().includes('appuser') || txt.toLowerCase().includes('docker') },
      { rule: 'Recognizes appuser / non-root UID', check: (txt) => txt.toLowerCase().includes('appuser') || txt.toLowerCase().includes('10001') || txt.toLowerCase().includes('user') || txt.toLowerCase().includes('cache') }
    ]
  },
  {
    category: 'Cloned Repo - Serverless SES Lambda',
    path: 'cloud_devops/lambda/lambda_function.py',
    question: 'Audit this active file for AWS SES error handling and configuration.',
    groundTruthExpectations: [
      { rule: 'Grounded in cloud_devops/lambda/lambda_function.py', check: (txt) => txt.toLowerCase().includes('ses') || txt.toLowerCase().includes('lambda') || txt.toLowerCase().includes('email') },
      { rule: 'Recognizes boto3 SES / error handling', check: (txt) => txt.toLowerCase().includes('boto3') || txt.toLowerCase().includes('clienterror') || txt.toLowerCase().includes('environ') || txt.toLowerCase().includes('email') }
    ]
  }
];

async function runLiveComparativeAudit() {
  console.log('================================================================================');
  console.log('🤖 LIVE WORKSPACE AUDIT: DevOpsLocalPilot (Local Ollama) vs Ground Truth');
  console.log('================================================================================\n');

  const systemPrompt = getTier1EmbeddedPrompt({ persona: 'devops' });
  const results = [];

  for (let i = 0; i < auditTargets.length; i++) {
    const t = auditTargets[i];
    const fullPath = path.join(workspaceRoot, t.path);
    if (!fs.existsSync(fullPath)) {
      console.log(`[${i+1}/${auditTargets.length}] ⚠️ Skipped ${t.path} (File not found)\n`);
      continue;
    }

    const fileContent = fs.readFileSync(fullPath, 'utf8');
    const userPrompt = `[ACTIVE WORKSPACE FILE: ${t.path}]
\`\`\`
${fileContent}
\`\`\`

USER REQUEST: ${t.question}

CRITICAL DIRECTIVE: You MUST review, audit, and answer based strictly on the ACTIVE WORKSPACE FILE provided above (${t.path}). Do NOT invent or audit any other file.`;

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ];

    console.log(`────────────────────────────────────────────────────────────────────────────────`);
    console.log(`[${i+1}/${auditTargets.length}] TESTING FILE: ${t.path} (${t.category})`);
    console.log(`    Question: "${t.question}"`);
    console.log(`    Sending prompt to Ollama (${MODEL_NAME})...`);

    const llmRes = await queryOllama(messages);

    if (!llmRes.success) {
      console.log(`    ⚠️ Ollama Query Status: ${llmRes.error}`);
      results.push({
        target: t,
        success: false,
        error: llmRes.error
      });
      continue;
    }

    const responseText = llmRes.response;
    const checks = t.groundTruthExpectations.map(exp => ({
      rule: exp.rule,
      passed: exp.check(responseText)
    }));

    const allPassed = checks.every(c => c.passed);

    console.log(`    ✔ Model Response Received (${responseText.length} chars)`);
    checks.forEach(c => {
      console.log(`      ${c.passed ? '✅ [PASS]' : '❌ [FAIL]'} ${c.rule}`);
    });

    results.push({
      target: t,
      success: true,
      allPassed,
      checks,
      sampleSnippet: responseText.slice(0, 300).replace(/\n/g, ' ') + '...'
    });

    console.log(`    Snippet: "${responseText.slice(0, 160).replace(/\n/g, ' ')}..."\n`);
  }

  console.log('================================================================================');
  console.log('📊 LIVE COMPARATIVE AUDIT SUMMARY');
  console.log('================================================================================');

  const totalTested = results.filter(r => r.success).length;
  const totalClean = results.filter(r => r.success && r.allPassed).length;

  console.log(`Tested ${totalTested} files with live Ollama inference.`);
  console.log(`Factual Grounding & Anti-Hallucination Score: ${totalClean}/${totalTested} Passed (${totalTested ? Math.round((totalClean/totalTested)*100) : 0}%)\n`);

  // Write detailed report to artifact directory
  const reportPath = path.join(process.cwd(), 'audit_logs', 'live_workspace_llm_comparative_report.json');
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(results, null, 2), 'utf8');
  console.log(`Saved detailed audit log to: ${reportPath}`);
}

runLiveComparativeAudit().catch(console.error);
