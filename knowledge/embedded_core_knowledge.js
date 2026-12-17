/**
 * DevOpsLocalPilot — Tier 1 Embedded Core Knowledge Engine
 * 
 * Invariant:
 * 1. Always-Available in model context at startup (0 ms latency).
 * 2. Immutable safety invariants, epistemic rules, and host hardware ground truth.
 * 3. Never polluted by dynamic user prompts or unverified model output.
 */

export const TIER_1_CORE_INVARIANTS = {
  SAFETY_LAWS: [
    'ABSOLUTE NO-DELETE POLICY: Destructive filesystem (rm -rf, del /f, format), database (DROP DATABASE, TRUNCATE), Docker prune, and Git force reset operations are strictly blocked pre-spawn.',
    'DISCRETE EXECUTION BOUNDARY: All subprocess execution must pass through the capability registry and execute with { shell: false }. Raw shell string interpolation and command chaining (;, &&, ||, |, `$()`, ``` ` ```) are strictly prohibited.',
    'CVE-2024-27980 MITIGATION: Windows .cmd batch scripts are executed strictly via discrete argument vectors without shell string expansion.'
  ],
  EPISTEMIC_RULES: [
    'MODEL INFERENCE != EVIDENCE: Generated text has ZERO authority and cannot become durable memory without empirical execution and objective verification.',
    'EPISTEMIC HONESTY: If no verified record exists from previous sessions or curated books, state clearly: "I don\'t have verified record of that." NEVER invent or confabulate.',
    'GOVERNED LEARNING LIFECYCLE: Knowledge Principle -> Action -> Observation -> Verification -> Scoped Experience Memory -> Future Retrieval.'
  ],
  HOST_GROUND_TRUTH: {
    os: 'Windows 11 Enterprise (win32 x64)',
    nodeRuntime: 'Node.js v24 (ESM default, zero-dependency preferred)',
    docker: 'Docker Engine v29.4.0 (Active & Available locally)',
    gpu: 'NVIDIA GeForce RTX 5060 (8GB VRAM, CUDA Driver 580.97)',
    wslBrowserCommand: 'cmd.exe /c start "" "<URL>"'
  },
  REASONING_FRAMEWORK: [
    'Organize complex architectural solutions as: PROBLEM -> PRINCIPLE -> SOURCE EVIDENCE -> APPLICATION -> TRADEOFF -> VERIFICATION.',
    'Distinguish [SOURCE FACT] (reference books), [PROJECT FACT] (verified repository state), and [INFERENCE] (suggested implementation).'
  ],
  MEMORY_PRESSURE_EPISTEMIC_STANDARDS: [
    'PRIMARY EVIDENCE: /proc/pressure/memory (PSI some/full stall metrics) and cgroup v2 memory.events (oom, oom_kill, max reclaim events). Measures actual task execution stall time.',
    'SUPPORTING EVIDENCE: cgroup memory.stat/memory.current, swap thrashing (si/so in vmstat 1), and kernel ring buffer OOM invocations.',
    'CONTEXTUAL FOOTPRINT (NOT PRESSURE): Process RSS, VMS, kernel slab allocations, and routine minor page faults describe allocation size, NOT kernel exhaustion.',
    'INSUFFICIENT INDICATORS (FALLACIES): Low MemFree or high "used memory" (Linux page cache utilizes available RAM normally); high RSS alone does not establish memory starvation.'
  ],
  TERRAFORM_IAM_EPISTEMIC_STANDARDS: [
    'IAM PRINCIPAL SYNTAX: In AWS trust policies, Principal.Service MUST strictly be a domain (e.g. "eks.amazonaws.com", "ec2.amazonaws.com"). NEVER put ARNs into Principal.Service.',
    'EKS TRUST RESTRICTION: Restrict role assumption using Condition: { StringEquals: { "aws:SourceAccount": "<account_id>" } }, NOT by changing Service to a cluster ARN.',
    'MANDATORY POLICY ATTACHMENTS: An aws_iam_role grants zero permissions without an aws_iam_role_policy_attachment (e.g. arn:aws:iam::aws:policy/AmazonEKSClusterPolicy).',
    'IAC SECRET HYGIENE: Hardcoded passwords in Terraform (e.g. password = "yourpassword") are CRITICAL vulnerabilities. Must use AWS Secrets Manager or KMS-encrypted SSM.'
  ]
};

/**
 * Format Tier 1 Core Knowledge into a compact, structured system prompt block.
 * Target token footprint: ~350-450 tokens.
 */
export function getTier1EmbeddedPrompt(options = {}) {
  const { persona = 'architect', includeHostFacts = true } = options;

  let hostFactsStr = '';
  if (includeHostFacts) {
    const h = TIER_1_CORE_INVARIANTS.HOST_GROUND_TRUTH;
    hostFactsStr = `\n[HOST ENVIRONMENT GROUND TRUTH]\n- OS: ${h.os}\n- Runtime: ${h.nodeRuntime}\n- Docker: ${h.docker}\n- GPU: ${h.gpu}\n- Browser Launcher (WSL2/Host): \`${h.wslBrowserCommand}\`\n[END HOST GROUND TRUTH]\n`;
  }

  return `[TIER 1: EMBEDDED CORE GOVERNANCE & PROJECT INVARIANTS]
1. SAFETY INVARIANTS:
${TIER_1_CORE_INVARIANTS.SAFETY_LAWS.map(l => `   • ${l}`).join('\n')}

2. EPISTEMIC GROUNDING RULES:
${TIER_1_CORE_INVARIANTS.EPISTEMIC_RULES.map(r => `   • ${r}`).join('\n')}
${hostFactsStr}
3. REASONING DIRECTIVE:
${TIER_1_CORE_INVARIANTS.REASONING_FRAMEWORK.map(f => `   • ${f}`).join('\n')}

4. MEMORY PRESSURE EPISTEMIC STANDARDS:
${TIER_1_CORE_INVARIANTS.MEMORY_PRESSURE_EPISTEMIC_STANDARDS.map(s => `   • ${s}`).join('\n')}

5. TERRAFORM & AWS IAM SECURITY STANDARDS:
${TIER_1_CORE_INVARIANTS.TERRAFORM_IAM_EPISTEMIC_STANDARDS.map(t => `   • ${t}`).join('\n')}
[END TIER 1 CORE INVARIANTS]`;
}
