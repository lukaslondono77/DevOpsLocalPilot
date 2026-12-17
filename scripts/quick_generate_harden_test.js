import fs from 'fs';
import path from 'path';

const OLLAMA_URL = 'http://localhost:11434';
const MODELS = ['qwen2.5-coder:latest', 'llama3.1:8b', 'deepseek-r1:8b'];
const DIAGRAM_TYPES = ['flowchart', 'c4', 'erd', 'infrastructure', 'sequence', 'mindmap'];

/**
 * Model-Agnostic Extraction Function for Mermaid Diagrams
 * Extracts clean Mermaid code block from raw LLM output.
 * Handles normal string responses, DeepSeek R1 <think> reasoning blocks,
 * and markdown code fence extraction.
 */
function extractMermaidDiagram(response, expectedType = '') {
  if (!response || typeof response !== 'string' || !response.trim()) {
    return {
      success: false,
      reason: 'Empty or non-string diagram payload',
      code: '',
      hasReasoning: false,
      hasMermaidBlock: false,
      responseLength: response ? response.length : 0
    };
  }

  const rawLength = response.length;
  const hasReasoning = /<think>/i.test(response);

  // 1. Remove DeepSeek R1 <think>...</think> reasoning blocks
  let clean = response.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

  // 2. Locate and extract ```mermaid code block
  const mermaidMatch = clean.match(/```mermaid\s*([\s\S]*?)\s*```/i);
  const hasMermaidBlock = !!mermaidMatch;
  let innerCode = '';

  if (mermaidMatch) {
    innerCode = mermaidMatch[1].trim();
  } else if (clean.startsWith('```')) {
    innerCode = clean.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/i, '').trim();
  } else {
    innerCode = clean;
  }

  if (!innerCode) {
    return {
      success: false,
      reason: 'No code inside Mermaid block',
      code: '',
      hasReasoning,
      hasMermaidBlock,
      responseLength: rawLength
    };
  }

  return {
    success: true,
    code: innerCode,
    cleanText: clean,
    hasReasoning,
    hasMermaidBlock,
    responseLength: rawLength
  };
}

function sanitizeMermaidCode(code) {
  if (!code) return '';

  // 1. Strip HTTP/HTTPS URLs
  code = code.replace(/\(?https?:\/\/[^\s\)\|\"\']+\)?/gi, '');

  // 2. Strip FontAwesome icons inside node labels e.g. /fa\:fa-server or "fa:fa-cloud Label" -> "Label"
  code = code.replace(/\/fa\\?:fa-[a-z\-]+/gi, '');
  code = code.replace(/"fa:fa-[a-z\-]+\s*/g, '"');
  code = code.replace(/\[fa:fa-[a-z\-]+\s+([^\]\n]+)\]/g, '["$1"]');

  // 3. Normalize multi-character arrow overruns e.g. -.--> or -.-----> → -.-> , -----> → -->
  code = code.replace(/-\.-+>/g, '-.->');
  code = code.replace(/--+>/g, '-->');
  code = code.replace(/==+>/g, '==>');
  code = code.replace(/--\)\|/g, '-->');

  // 4. Clean up unclosed or malformed subgraphs
  code = code.replace(/subgraph\s+"([^"\[\n]+)\["[^"]+"\]"/gi, 'subgraph "$1"');

  // 5. Strip hallucinated "...Diagram end" tags e.g. "classDiagram end"
  code = code.replace(/^\s*(?:classDiagram|erDiagram|sequenceDiagram|flowchart|graph)\s+end\s*$/gmi, '');

  // 6. Diagram Type Isolation: If LLM output concatenates multiple diagram headers
  const diagramHeaders = ['erDiagram', 'classDiagram', 'sequenceDiagram', 'flowchart', 'graph TD', 'graph LR', 'graph', 'gantt', 'mindmap', 'pie', 'stateDiagram'];
  const rawHeaderMatches = [];
  for (const h of diagramHeaders) {
    const rx = new RegExp(`^\\s*${h.replace(/\\s+/, '\\s+')}\\b`, 'gmi');
    let m;
    while ((m = rx.exec(code)) !== null) {
      rawHeaderMatches.push({ header: h, index: m.index, length: h.length });
    }
  }

  // Deduplicate overlapping matches at the exact same start index (keep longest match e.g. 'graph TD' over 'graph')
  const headerMatches = [];
  rawHeaderMatches.sort((a, b) => a.index - b.index || b.length - a.length);
  for (const m of rawHeaderMatches) {
    if (!headerMatches.some(existing => existing.index === m.index)) {
      headerMatches.push(m);
    }
  }

  if (headerMatches.length > 1) {
    code = code.substring(headerMatches[0].index, headerMatches[1].index);
  }

  // 7. Fix class/entity diagram trailing dangling visibility modifiers
  code = code.replace(/^(\s*[+\-#~]?\s*\w+(?::\s*[\w<>]+)?)\s+[+\-#~]\s*$/gm, '$1');

  // 8. Fix unquoted arrow strings ONLY in sequence diagrams
  if (/^\s*sequenceDiagram\b/mi.test(code)) {
    code = code.replace(/(\s*-->>?\s+\w+)\s+\(([^"\n]+)\)/g, '$1: "($2)"');
    code = code.replace(/:\s*\(([^"\n]*--[^"\n]*)\)/g, ': "($1)"');
  }

  let lines = code.split('\n');
  let openSubgraphs = 0;
  let fixedSubgraphs = [];
  for (let l of lines) {
    const trimmed = l.trim();
    if (/^subgraph\b/i.test(trimmed)) {
      openSubgraphs++;
    } else if (/^end\s*$/i.test(trimmed)) {
      openSubgraphs = Math.max(0, openSubgraphs - 1);
    }
    fixedSubgraphs.push(l);
  }
  while (openSubgraphs > 0) {
    fixedSubgraphs.push('    end');
    openSubgraphs--;
  }

  return fixedSubgraphs.join('\n');
}

function validateMermaidDiagramType(code, expectedType) {
  const extracted = extractMermaidDiagram(code, expectedType);
  if (!extracted.success) {
    return { valid: false, reason: extracted.reason, diagnostic: extracted };
  }

  const innerCode = sanitizeMermaidCode(extracted.code);

  // 1. Check for multiple ```mermaid code blocks in raw response
  const mermaidBlocks = (extracted.cleanText.match(/```mermaid/gi) || []).length;
  if (mermaidBlocks > 1) {
    return { valid: false, reason: `Multiple Mermaid code blocks detected (${mermaidBlocks} blocks found)` };
  }

  // 2. Identify top-level diagram headers present in inner code
  const ALL_HEADERS = [
    { type: 'erd', regex: /^\s*erDiagram\b/mi },
    { type: 'class', regex: /^\s*classDiagram\b/mi },
    { type: 'sequence', regex: /^\s*sequenceDiagram\b/mi },
    { type: 'mindmap', regex: /^\s*mindmap\b/mi },
    { type: 'c4', regex: /^\s*(C4Context|C4Container|C4Component|C4Deployment)\b/mi },
    { type: 'flowchart', regex: /^\s*(flowchart|graph)\b/mi }
  ];

  const presentTypes = [];
  for (const h of ALL_HEADERS) {
    if (h.regex.test(innerCode)) {
      presentTypes.push(h.type);
    }
  }

  if (presentTypes.length === 0) {
    return { valid: false, reason: 'No valid Mermaid diagram declaration header found' };
  }

  // 3. Reject competing/mixed diagram declarations
  if (presentTypes.length > 1) {
    return { valid: false, reason: `Mixed/competing diagram declarations detected: [${presentTypes.join(', ')}]` };
  }

  // 4. Verify match with expected type
  const actualType = presentTypes[0];
  const ALLOWED_MAPPINGS = {
    flowchart: ['flowchart'],
    c4: ['c4', 'flowchart'],
    erd: ['erd'],
    infrastructure: ['flowchart'],
    sequence: ['sequence'],
    mindmap: ['mindmap']
  };

  const allowedTypes = ALLOWED_MAPPINGS[expectedType] || [expectedType];
  if (!allowedTypes.includes(actualType)) {
    return { valid: false, reason: `Diagram type mismatch: expected '${expectedType}', but got '${actualType}'` };
  }

  // 5. ERD Specific Strict Assertions
  if (expectedType === 'erd') {
    if (/classDiagram/i.test(innerCode)) {
      return { valid: false, reason: 'ERD diagram contains prohibited classDiagram declaration' };
    }
    if (/classDiagram\s+end/i.test(innerCode)) {
      return { valid: false, reason: 'ERD diagram contains prohibited classDiagram end tag' };
    }
    if (/^\s*class\s+[A-Z]\w*\s*\{/mi.test(innerCode)) {
      return { valid: false, reason: 'ERD contains UML class syntax instead of erDiagram syntax' };
    }
  }

  return { valid: true, diagramType: actualType, code: innerCode, diagnostic: extracted };
}

async function ollamaChat(model, prompt) {
  const body = {
    model,
    messages: [
      { role: 'system', content: 'You are a precise Mermaid diagram generator. Output ONLY ONE valid diagram.' },
      { role: 'user', content: prompt }
    ],
    stream: false
  };

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 120000); // 120s timeout per call

    const res = await fetch(OLLAMA_URL + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    const data = await res.json();
    return data.message?.content || '';
  } catch (e) {
    return '';
  }
}

async function runTests() {
  console.log('============================================================');
  console.log('🛡️ DEVOPSLOCALPILOT — QUICK GENERATE HARDENING & AUDIT TEST');
  console.log('============================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(testName, condition, detail = '') {
    if (condition) {
      console.log('  🟢 [PASS] ' + testName + ' — ' + detail);
      passed++;
    } else {
      console.log('  🔴 [FAIL] ' + testName + ' — ' + detail);
      failed++;
    }
  }

  console.log('--- PHASE 1: UNIT & NEGATIVE ASSERTION TESTS ---');

  const neg1 = validateMermaidDiagramType('erDiagram\n  USERS ||--o{ PROJECTS : owns\n\nclassDiagram\n  class User { +id: int }', 'erd');
  assert('Negative 1: erDiagram + classDiagram Rejected', neg1.valid === false, neg1.reason);

  const neg2 = validateMermaidDiagramType('graph TD\n  A --> B\n\nsequenceDiagram\n  Alice->>Bob: Hello', 'flowchart');
  assert('Negative 2: flowchart + sequenceDiagram Rejected', neg2.valid === false, neg2.reason);

  const neg3 = validateMermaidDiagramType('```mermaid\ngraph TD\n  A --> B\n```\n```mermaid\nerDiagram\n  A ||--o{ B : has\n```', 'flowchart');
  assert('Negative 3: Multiple Mermaid Blocks Rejected', neg3.valid === false, neg3.reason);

  const neg4 = validateMermaidDiagramType('classDiagram\n  class User { +id: int }', 'erd');
  assert('Negative 4: Wrong Diagram Type Rejected', neg4.valid === false, neg4.reason);

  const neg5 = validateMermaidDiagramType('', 'erd');
  assert('Negative 5: Empty Output Rejected', neg5.valid === false, neg5.reason);

  const neg6 = validateMermaidDiagramType('Here is a diagram showing the user login flow in your system.', 'sequence');
  assert('Negative 6: Plain English Rejected', neg6.valid === false, neg6.reason);

  const neg7 = validateMermaidDiagramType('```mermaid\n  A -> B -> C\n```', 'flowchart');
  assert('Negative 7: Malformed Header Rejected', neg7.valid === false, neg7.reason);

  const neg8 = validateMermaidDiagramType('erDiagram\n  USERS ||--o{ PROJECTS : owns\n\nclass Users {\n  +id: integer\n}', 'erd');
  assert('Negative 8: ERD with UML Class Syntax Rejected', neg8.valid === false, neg8.reason);

  // Phase 1 Additional Assertion: Flowchart / Infrastructure Sanitizer Non-Destruction Test
  const sampleFlowchart = `graph TD\n  A[User Browser] --> B{Frontend}\n  B --> C(React/Next.js App)\n  C --> D(API Gateway)\n  D --> E[Backend API]\n  E --> F(Database: RDS PostgreSQL)\n  F -.-> G(Cache Layer: Redis)\n  E --> H{External Services}\n  H --> I[AWS Lambda]\n  H --> J[S3 Storage]`;
  const sanitizedFlowchart = sanitizeMermaidCode(sampleFlowchart);
  const valFlowchart = validateMermaidDiagramType(sampleFlowchart, 'flowchart');
  assert('Sanitizer Test: Flowchart Code Preserved Non-Destructively', sanitizedFlowchart.length > 50 && valFlowchart.valid === true, `Length: ${sanitizedFlowchart.length} chars | Valid header: ${valFlowchart.diagramType}`);

  const sampleInfra = `graph TD\n  subgraph Public_Zone ["Public Zone"]\n    ALB[Application Load Balancer]\n  end\n  subgraph App_Zone ["App Zone"]\n    ECS[ECS Service]\n  end\n  ALB --> ECS`;
  const sanitizedInfra = sanitizeMermaidCode(sampleInfra);
  const valInfra = validateMermaidDiagramType(sampleInfra, 'infrastructure');
  assert('Sanitizer Test: Infrastructure Code Preserved Non-Destructively', sanitizedInfra.length > 50 && valInfra.valid === true, `Length: ${sanitizedInfra.length} chars | Valid header: ${valInfra.diagramType}`);

  console.log('\n--- PHASE 2: LIVE MODEL BENCHMARK (3 MODELS × 6 DIAGRAM TYPES) ---');

  const prompts = {
    flowchart: `Generate a Mermaid flowchart diagram for a modern web application with a frontend, backend API, database, cache layer, and external services.
CRITICAL INSTRUCTIONS:
- Start with 'graph TD' or 'flowchart TD' header inside ONE \`\`\`mermaid code block.
- Generate EXACTLY ONE diagram. Do NOT include any second diagram, classDiagram, or mixed syntax.`,

    c4: `Generate a C4 Architecture diagram using Mermaid C4Context syntax.
Show: users/actors, main system, external systems, and key relationships.
Example structure:
\`\`\`mermaid
C4Context
  title E-Commerce Platform
  Person(customer, "Customer", "Buys products")
  System(app, "Web App", "Main system")
  System_Ext(stripe, "Stripe", "Payments")
  Rel(customer, app, "Uses", "HTTPS")
  Rel(app, stripe, "Processes", "API")
\`\`\`
CRITICAL INSTRUCTIONS:
- Use ONLY 'C4Context' header.
- Generate EXACTLY ONE diagram inside ONE \`\`\`mermaid code block.
- Do NOT mix with C4Container, classDiagram, or any secondary diagram type.`,

    erd: `Generate a Mermaid ERD (Entity Relationship Diagram) for a SaaS database schema.
Entities required: USERS, ORGANIZATIONS, PROJECTS, TASKS, COMMENTS, ATTACHMENTS, AUDIT_LOGS.
Example structure:
\`\`\`mermaid
erDiagram
  USERS ||--o{ PROJECTS : owns
  PROJECTS ||--|{ TASKS : contains
  TASKS ||--o{ COMMENTS : has
\`\`\`
CRITICAL INSTRUCTIONS:
- Start with 'erDiagram' header.
- Generate EXACTLY ONE Mermaid diagram inside ONE \`\`\`mermaid code block.
- ABSOLUTE PROHIBITION: Do NOT use classDiagram, do NOT use "class", do NOT use "classDiagram end", and do NOT mix syntaxes.`,

    infrastructure: `Generate a Mermaid infrastructure diagram for a production AWS cloud deployment (Route53, CloudFront, ALB, ECS/EC2 cluster, RDS Primary + Replica, ElastiCache Redis, S3, CloudWatch).
CRITICAL INSTRUCTIONS:
- Use ONLY 'graph TD' layout with subgraphs for Public Zone, Private App Zone, Data Zone, Observability Zone.
- Generate EXACTLY ONE Mermaid diagram inside ONE \`\`\`mermaid code block.
- Do NOT mix diagram types or include secondary diagrams.`,

    sequence: `Generate a Mermaid sequence diagram showing the request lifecycle for a user login flow with JWT authentication (Browser, API Gateway, Auth Service, User Database, Token Service, Redis Cache).
Example structure:
\`\`\`mermaid
sequenceDiagram
  autonumber
  Browser->>API Gateway: POST /api/login
  API Gateway->>Auth Service: Validate Credentials
  Auth Service->>User Database: Query User
  User Database-->>Auth Service: User Record
  Auth Service-->>Browser: JWT Token
\`\`\`
CRITICAL INSTRUCTIONS:
- Start with 'sequenceDiagram' header.
- Generate EXACTLY ONE Mermaid diagram inside ONE \`\`\`mermaid code block.
- Do NOT mix diagram types or include secondary diagrams.`,

    mindmap: `Generate a Mermaid mindmap diagram for a modern DevOps toolchain (Root: DevOps Toolchain; Branches: CI/CD, Infrastructure, Containers, Monitoring, Security).
Example structure:
\`\`\`mermaid
mindmap
  root((DevOps Toolchain))
    CI/CD
      GitHub Actions
      ArgoCD
    Infrastructure
      Terraform
      Pulumi
\`\`\`
CRITICAL INSTRUCTIONS:
- Start with 'mindmap' header.
- Generate EXACTLY ONE Mermaid diagram inside ONE \`\`\`mermaid code block.
- Do NOT use graph TD or flowchart. Use ONLY mindmap syntax.`
  };

  for (const model of MODELS) {
    console.log('\n  Testing Model: ' + model);
    for (const dt of DIAGRAM_TYPES) {
      // 1.5s pause between live Ollama calls to ensure GPU memory lock release
      await new Promise(r => setTimeout(r, 1500));

      let response = await ollamaChat(model, prompts[dt]);
      let val = validateMermaidDiagramType(response, dt);

      // Controlled Retry: At most 1 retry if validation fails
      if (!val.valid) {
        console.log(`    ⚠️ Model [${model}] -> Quick [${dt}] initial attempt failed (${val.reason}). Executing 1 controlled retry...`);
        const retryPrompt = `CORRECT DIAGRAM REQUIRED: Your previous diagram output was invalid for type "${dt}". Reason: ${val.reason}. Please generate EXACTLY ONE valid Mermaid diagram using ONLY ${dt} syntax starting with the '${dt === 'c4' ? 'C4Context' : dt === 'erd' ? 'erDiagram' : dt}' header inside a single \`\`\`mermaid code block. Do NOT mix syntaxes and do NOT generate a flowchart when ${dt} is requested.`;
        await new Promise(r => setTimeout(r, 1000));
        response = await ollamaChat(model, retryPrompt);
        val = validateMermaidDiagramType(response, dt);
      }

      assert(`Model [${model}] -> Quick [${dt}]`, val.valid === true, val.valid ? `Valid single ${val.diagramType} diagram (${val.code.length} chars)` : val.reason);
    }
  }

  console.log('\n============================================================');
  console.log(`RESULTS SUMMARY: Passed ${passed} assertions, Failed ${failed} assertions.`);
  console.log('============================================================');

  if (failed > 0) {
    console.log(`\n🟡 REVIEW REQUIRED: ${failed} assertion(s) failed.`);
    process.exit(1);
  } else {
    console.log('\n🟢 QUICK GENERATE FULLY VERIFIED: All tests passed.');
    process.exit(0);
  }
}

runTests();
