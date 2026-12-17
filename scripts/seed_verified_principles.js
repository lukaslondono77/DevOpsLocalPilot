import { savePrinciple, PRINCIPLE_DOMAINS, PRINCIPLE_STATUS, auditPrincipleStore } from '../knowledge/principle_engine.js';

const initialPrinciples = [
  // 1. Building Microservices (Sam Newman)
  {
    principleId: 'prn-microservices-001',
    title: 'Domain-Driven Bounded Context & Database Per Service',
    statement: 'Define microservice boundaries around cohesive business domains rather than technical layers, and enforce a strict private database per service to eliminate direct cross-service database coupling.',
    domain: PRINCIPLE_DOMAINS.ARCHITECTURE,
    sourceDocument: 'Building Microservices (2nd Edition, 2021)',
    author: 'Sam Newman (O\'Reilly Media)',
    chapter: 'Chapter 3: Splitting the Monolith',
    section: '1. Domain-Driven Design & Service Decomposition',
    sourceSkill: 'building-microservices-oreilly',
    sourceChunkId: 'SKILL-chunk-3',
    evidence: 'Bounded Context: Define microservice boundaries around cohesive business domains, not technical layers.\n- **Database per Service**: Every microservice owns its private database. No direct cross-service DB queries permitted!',
    confidence: 0.98,
    status: PRINCIPLE_STATUS.APPROVED,
    appliesTo: ['microservices', 'bounded_context', 'database_per_service', 'service_decomposition'],
    tradeoffs: {
      benefit: 'Prevents shared database deadlocks and allows independent scaling and deployments.',
      cost: 'Requires distributed event synchronization and eventual consistency handling across services.'
    },
    projectDecisions: []
  },
  {
    principleId: 'prn-microservices-002',
    title: 'Saga Pattern for Distributed Compensating Transactions',
    statement: 'Avoid distributed two-phase commit (2PC) transactions across microservices; use Sagas with sequential local transactions and explicit compensating actions for rollback.',
    domain: PRINCIPLE_DOMAINS.DISTRIBUTED_DATA,
    sourceDocument: 'Building Microservices (2nd Edition, 2021)',
    author: 'Sam Newman (O\'Reilly Media)',
    chapter: 'Chapter 6: Distributed Transactions',
    section: '2. Distributed Transactions & Saga Pattern',
    sourceSkill: 'building-microservices-oreilly',
    sourceChunkId: 'SKILL-chunk-4',
    evidence: 'Saga Pattern: Replace distributed 2-Phase Commit (2PC) with a sequence of local transactions.\n  - **Choreography Sagas**: Services listen to domain events and execute local transactions asynchronously.\n  - **Orchestration Sagas**: A central orchestrator service directs participating services to execute transactions and compensates on failure',
    confidence: 0.97,
    status: PRINCIPLE_STATUS.APPROVED,
    appliesTo: ['distributed_transactions', 'saga_pattern', 'compensating_transactions', 'rollback'],
    tradeoffs: {
      benefit: 'Avoids heavy distributed locks and maintains high throughput in microservices architectures.',
      cost: 'Requires designing explicit compensating rollback logic for every step.'
    },
    projectDecisions: []
  },

  // 2. Designing Data-Intensive Applications (Martin Kleppmann)
  {
    principleId: 'prn-ddia-001',
    title: 'Replication Patterns & Quorum Consistency',
    statement: 'Select distributed replication topologies (single-leader, multi-leader, or leaderless) based on write contention and network topology, using quorums (R + W > N) for strong consistency.',
    domain: PRINCIPLE_DOMAINS.DISTRIBUTED_DATA,
    sourceDocument: 'Designing Data-Intensive Applications',
    author: 'Martin Kleppmann (O\'Reilly Media)',
    chapter: 'Chapter 5: Replication',
    section: '2. Replication & Partitioning',
    sourceSkill: 'designing-data-intensive-apps',
    sourceChunkId: 'SKILL-chunk-4',
    evidence: 'Single-Leader (Master-Slave): All writes go to leader, reads scale across followers.\n- **Multi-Leader**: Writes accepted across multiple nodes; requires conflict resolution (LWW or CRDTs).\n- **Leaderless (Dynamo-Style)**: Quorum reads/writes ($R + W > N$).',
    confidence: 0.96,
    status: PRINCIPLE_STATUS.APPROVED,
    appliesTo: ['replication', 'eventual_consistency', 'quorum_consistency', 'distributed_databases'],
    tradeoffs: {
      benefit: 'Prevents data loss during node failures and balances latency against read consistency.',
      cost: 'Requires quorum calculation and conflict resolution handling for multi-master writes.'
    },
    projectDecisions: []
  },
  {
    principleId: 'prn-ddia-002',
    title: 'Distributed Consensus & State Machine Replication (Raft/Paxos)',
    statement: 'Use distributed consensus algorithms like Raft, Paxos, or ZAB for fault-tolerant leader election and linearizable state machine replication across partitioned nodes.',
    domain: PRINCIPLE_DOMAINS.DISTRIBUTED_DATA,
    sourceDocument: 'Designing Data-Intensive Applications',
    author: 'Martin Kleppmann (O\'Reilly Media)',
    chapter: 'Chapter 9: Consistency and Consensus',
    section: '3. Transactions & Consensus',
    sourceSkill: 'designing-data-intensive-apps',
    sourceChunkId: 'SKILL-chunk-5',
    evidence: 'Consensus Algorithms: Raft, Paxos, ZAB (ZooKeeper) for fault-tolerant leader election and state machine replication.',
    confidence: 0.98,
    status: PRINCIPLE_STATUS.APPROVED,
    appliesTo: ['consensus', 'raft', 'paxos', 'fault_tolerance', 'linearizability', 'acid'],
    tradeoffs: {
      benefit: 'Guarantees exact linearizable state across distributed nodes even during network partitions.',
      cost: 'Requires odd number of nodes and consensus network round-trips for every state transition.'
    },
    projectDecisions: []
  },

  // 3. Database Internals (Alex Petrov)
  {
    principleId: 'prn-db-internals-001',
    title: 'B-Tree In-Place Updates vs. LSM-Tree Append-Only Storage',
    statement: 'Use B-Tree storage engines for read-heavy workloads with in-place page updates, and use LSM-Trees with append-only MemTables and immutable SSTables for high-throughput write workloads.',
    domain: PRINCIPLE_DOMAINS.ARCHITECTURE,
    sourceDocument: 'Database Internals',
    author: 'Alex Petrov (O\'Reilly Media)',
    chapter: 'Chapter 2: Storage Engines',
    section: '1. Storage Engines: B-Trees vs. LSM-Trees',
    sourceSkill: 'database-internals-oreilly',
    sourceChunkId: 'SKILL-chunk-3',
    evidence: 'Write Pattern | In-place update (Page rewrites) | Append-only (MemTable',
    confidence: 0.97,
    status: PRINCIPLE_STATUS.APPROVED,
    appliesTo: ['storage_engines', 'lsm_tree', 'b_tree', 'write_amplification', 'sstable'],
    tradeoffs: {
      benefit: 'Achieves maximum sequential write throughput without blocking on disk seeks.',
      cost: 'Introduces compaction overhead and read amplification requiring Bloom filters.'
    },
    projectDecisions: []
  },

  // 4. Container Security (Liz Rice)
  {
    principleId: 'prn-container-sec-001',
    title: 'Linux Isolation Primitives: Namespaces and Cgroups',
    statement: 'Enforce Linux container isolation at the kernel level using Namespaces for process boundary visibility and Control Groups (cgroups v2) for CPU, Memory, and I/O resource allocation limits.',
    domain: PRINCIPLE_DOMAINS.SECURITY,
    sourceDocument: 'Container Security (2nd Edition, 2025)',
    author: 'Liz Rice (O\'Reilly Media)',
    chapter: 'Chapter 2: Linux Isolation Primitives',
    section: '1. Linux Container Isolation Primitives',
    sourceSkill: 'container-security-oreilly',
    sourceChunkId: 'SKILL-chunk-3',
    evidence: 'Containers are not virtual machines; they are isolated Linux processes governed by 3 kernel primitives:\n1. **Linux Namespaces**: Provide process isolation (`PID`, `NET`, `MNT`, `IPC`, `UTS`, `USER`).\n2. **Control Groups (cgroups v2)**: Enforce resource allocation limits (CPU, Memory, I/O).',
    confidence: 0.99,
    status: PRINCIPLE_STATUS.APPROVED,
    appliesTo: ['container_security', 'linux_namespaces', 'cgroups', 'isolation', 'sandboxing'],
    tradeoffs: {
      benefit: 'Prevents container escapes and resource starvation on shared Linux hosts.',
      cost: 'Requires profiling application system calls to avoid breaking legitimate operations.'
    },
    projectDecisions: []
  },
  {
    principleId: 'prn-container-sec-002',
    title: 'Rootless Container Execution & Unprivileged Users',
    statement: 'Never run container workloads as root; explicitly declare and enforce non-root unprivileged users in Dockerfiles and runtime security contexts.',
    domain: PRINCIPLE_DOMAINS.SECURITY,
    sourceDocument: 'Container Security (2nd Edition, 2025)',
    author: 'Liz Rice (O\'Reilly Media)',
    chapter: 'Chapter 4: Hardening Dockerfiles',
    section: '2. Hardening Dockerfiles & Container Runtimes',
    sourceSkill: 'container-security-oreilly',
    sourceChunkId: 'SKILL-chunk-4',
    evidence: 'Run as Non-Root:\n  ```dockerfile\n  RUN adduser -D appuser',
    confidence: 0.99,
    status: PRINCIPLE_STATUS.APPROVED,
    appliesTo: ['docker_hardening', 'rootless', 'least_privilege', 'security_context'],
    tradeoffs: {
      benefit: 'Mitigates zero-day container breakout exploits by denying root privileges.',
      cost: 'Requires ensuring file permissions and port bindings (>1024) work without root.'
    },
    projectDecisions: []
  },

  // 5. Google Site Reliability Engineering (Betsy Beyer et al.)
  {
    principleId: 'prn-sre-001',
    title: 'Embrace Risk, Service Level Objectives (SLOs) & Toil Elimination',
    statement: 'Define Service Level Objectives (SLOs) based on business value rather than 100% uptime, embrace calculated risk with error budgets, and automate manual operations to keep toil below 50% of engineering time.',
    domain: PRINCIPLE_DOMAINS.RELIABILITY,
    sourceDocument: 'Site Reliability Engineering',
    author: 'Betsy Beyer, Chris Jones, Jennifer Petoff, Niall Richard Murphy (Google / O\'Reilly)',
    chapter: 'Chapter 3: Managing Risk and Service Level Objectives',
    section: '1. Core Principles of Google SRE',
    sourceSkill: 'google-sre-book',
    sourceChunkId: 'SKILL-chunk-3',
    evidence: '1. **Embrace Risk**: Unreliability is expensive. Aim for optimal reliability based on business value, not 100% uptime.\n2. **Service Level Objectives (SLOs)**: Target reliability metric agreed upon by engineering and product teams.\n3. **Eliminate Toil**: Automate repetitive, manual, operational work (toil target: < 50% of SRE time).',
    confidence: 0.98,
    status: PRINCIPLE_STATUS.APPROVED,
    appliesTo: ['sre', 'slo', 'error_budget', 'toil_reduction', 'reliability'],
    tradeoffs: {
      benefit: 'Aligns product management and engineering incentives around measurable system stability.',
      cost: 'Requires telemetry instrumentation and team discipline to prioritize automation over manual toil.'
    },
    projectDecisions: []
  },
  {
    principleId: 'prn-sre-002',
    title: 'The 4 Golden Signals of Distributed Systems Monitoring',
    statement: 'Instrument and monitor every production service using the 4 Golden Signals: Latency (successful vs. error), Traffic (demand/QPS), Errors (rate of failures), and Saturation (system fullness).',
    domain: PRINCIPLE_DOMAINS.RELIABILITY,
    sourceDocument: 'Site Reliability Engineering',
    author: 'Betsy Beyer, Chris Jones, Jennifer Petoff, Niall Richard Murphy (Google / O\'Reilly)',
    chapter: 'Chapter 6: Monitoring Distributed Systems',
    section: '3. The 4 Golden Signals of Monitoring',
    sourceSkill: 'google-sre-book',
    sourceChunkId: 'SKILL-chunk-5',
    evidence: '1. **LATENCY**: Time taken to service a request (separate successful requests from error requests).\n2. **TRAFFIC**: Demand placed on system (HTTP req/sec, network I/O, concurrent transactions).\n3. **ERRORS**: Rate of requests that fail (explicit 5xx responses, implicit bad payload responses, timeouts).',
    confidence: 0.99,
    status: PRINCIPLE_STATUS.APPROVED,
    appliesTo: ['golden_signals', 'monitoring', 'latency', 'traffic', 'errors', 'saturation', 'observability'],
    tradeoffs: {
      benefit: 'Provides rapid root-cause diagnosis during major incidents without alert fatigue.',
      cost: 'Requires standardized metrics instrumentation across all service endpoints.'
    },
    projectDecisions: []
  },

  // 6. Agentic Coding with Claude Code (Eden Marco)
  {
    principleId: 'prn-agentic-coding-001',
    title: 'Smallest Viable Diff & API Contract Preservation',
    statement: 'When making AI-driven code edits, generate the smallest viable diff with targeted incremental changes, preserve existing public interfaces and API contracts, and never guess schemas without inspecting source.',
    domain: PRINCIPLE_DOMAINS.DEVOPS,
    sourceDocument: 'Agentic Coding with Claude Code (Eden Marco - Packt 2026)',
    author: 'Eden Marco',
    chapter: 'Chapter 2: Codebase Exploration & Iterative Editing',
    section: '2. Iterative Code Generation & Smallest Viable Diff',
    sourceSkill: 'agentic-coding-marco',
    sourceChunkId: 'SKILL-chunk-4',
    evidence: '- **Smallest Viable Diff**: Make targeted, incremental code edits rather than sweeping full-file rewrites.\n- **Preserve API Contracts**: Maintain existing function signatures, public interfaces, and docstrings unless explicitly requested.\n- **No Guessing**: Never infer schemas, imports, or variable names without inspecting the source file.',
    confidence: 0.98,
    status: PRINCIPLE_STATUS.APPROVED,
    appliesTo: ['agentic_coding', 'smallest_viable_diff', 'api_contracts', 'codebase_stability', 'refactoring'],
    tradeoffs: {
      benefit: 'Prevents regressions, preserves working logic, and maintains codebase stability across AI edits.',
      cost: 'Requires multi-step architectural inspection prior to writing code.'
    },
    projectDecisions: []
  },

  // 7. Designing Multi-Agent Systems (Victor Dibia)
  {
    principleId: 'prn-multi-agent-001',
    title: 'Deterministic Tool Grounding & Fail-Closed Safety Boundaries',
    statement: 'Equip autonomous agents with deterministic tool grounding rather than LLM intuition for state or security operations, enforce fail-closed boundaries on destructive tool calls at the application layer, and execute empirical verification loops.',
    domain: PRINCIPLE_DOMAINS.AI_SYSTEMS,
    sourceDocument: 'Designing Multi-Agent Systems (Victor Dibia - 2025)',
    author: 'Victor Dibia',
    chapter: 'Chapter 5: Multi-Agent Orchestration & Security',
    section: '5. Tool Use, Grounding & Fail-Closed Safety',
    sourceSkill: 'multi-agent-systems-dibia',
    sourceChunkId: 'SKILL-chunk-7',
    evidence: '- **Tool Grounding**: Equipping agents with deterministic functions rather than relying on LLM intuition for math, system state, or security operations.\n- **Fail-Closed Boundary**: Block destructive tool calls (file deletion, database drops, unauthorized network access) at the application layer below the model.\n- **Verification Loops**: Always verify tool execution empirically (OBSERVE -> UNDERSTAND -> PLAN -> ACT -> VERIFY -> LEARN).',
    confidence: 0.99,
    status: PRINCIPLE_STATUS.APPROVED,
    appliesTo: ['multi_agent', 'tool_grounding', 'fail_closed_security', 'verification_loops', 'agent_safety'],
    tradeoffs: {
      benefit: 'Eliminates autonomous hallucinated commands and prevents unauthorized system destruction.',
      cost: 'Requires strict capability schema definitions and human approval escalation workflows.'
    },
    projectDecisions: []
  },

  // 8. Designing Machine Learning Systems (Chip Huyen)
  {
    principleId: 'prn-ml-systems-001',
    title: 'Data Leakage Prevention via Time-Based Splitting & Feature Stores',
    statement: 'Prevent data leakage by using strict time-based train-test splitting (training strictly before test) and feature stores with point-in-time correctness to guarantee train-serve parity.',
    domain: PRINCIPLE_DOMAINS.AI_SYSTEMS,
    sourceDocument: 'Designing Machine Learning Systems (Chip Huyen - O\'Reilly 2022)',
    author: 'Chip Huyen (O\'Reilly Media)',
    chapter: 'Chapter 3: Data Engineering & Feature Management',
    section: '2. Data Engineering & Feature Engineering',
    sourceSkill: 'ml-systems-huyen',
    sourceChunkId: 'SKILL-chunk-4',
    evidence: '- **Data Leakage**: Features accidentally incorporating target information from the future.\n  - *Prevention*: Strict time-based splitting (`train` strictly before `test`), feature stores with point-in-time correctness.\n- **Class Imbalance & Sampling**:',
    confidence: 0.97,
    status: PRINCIPLE_STATUS.APPROVED,
    appliesTo: ['ml_systems', 'data_leakage', 'feature_store', 'point_in_time', 'train_serve_skew'],
    tradeoffs: {
      benefit: 'Guarantees that model evaluation metrics match real-world production inference performance.',
      cost: 'Requires dedicated feature infrastructure and dual offline/online storage backends.'
    },
    projectDecisions: []
  },

  // 9. Cloud FinOps (J.R. Storment & Mike Fuller)
  {
    principleId: 'prn-finops-001',
    title: 'Mandatory Cloud Cost Allocation Tagging Standards',
    statement: 'Enforce mandatory resource tagging (Environment, Owner, CostCenter, Service) at the IaC boundary to achieve 100% cost allocation across engineering teams and services.',
    domain: PRINCIPLE_DOMAINS.FINOPS,
    sourceDocument: 'Cloud FinOps (O\'Reilly Media)',
    author: 'J.R. Storment & Mike Fuller',
    chapter: 'Chapter 4: Cost Allocation & Unit Economics',
    section: '3. Cost Allocation & Tagging Standards',
    sourceSkill: 'cloud-finops-oreilly',
    sourceChunkId: 'SKILL-chunk-6',
    evidence: '- **Mandatory AWS Resource Tags**:\n  - `Environment`: `production` | `staging` | `development`\n  - `Owner`: `team-alpha@company.com`',
    confidence: 0.98,
    status: PRINCIPLE_STATUS.APPROVED,
    appliesTo: ['finops', 'cost_allocation', 'tagging_standards', 'cloud_governance'],
    tradeoffs: {
      benefit: 'Eliminates untracked cloud spend and establishes financial accountability per team.',
      cost: 'Requires CI/CD deployment validation gates to reject untagged resources.'
    },
    projectDecisions: []
  },

  // 10. Kubernetes Patterns (Bilgin Ibryam & Roland Huß)
  {
    principleId: 'prn-k8s-patterns-001',
    title: 'Sidecar & Ambassador Structural Container Patterns',
    statement: 'Use Sidecar containers to extend application pods without changing application code (e.g. Envoy proxy, log shipping), and Ambassador containers to proxy external endpoints to localhost.',
    domain: PRINCIPLE_DOMAINS.ARCHITECTURE,
    sourceDocument: 'Kubernetes Patterns (2nd Edition, 2023)',
    author: 'Bilgin Ibryam & Roland Huß (O\'Reilly Media)',
    chapter: 'Chapter 2: Structural Patterns',
    section: '2. Structural & Behavioral Patterns',
    sourceSkill: 'kubernetes-patterns-oreilly',
    sourceChunkId: 'SKILL-chunk-4',
    evidence: '- **Init Container Pattern**: Run initialization tasks (e.g. database migration, seed data) before main app container starts.\n- **Sidecar Pattern**: Enhance container without changing code (e.g., envoy proxy for service mesh, log shippers).\n- **Ambassador Pattern**: Proxy external service endpoints to localhost for the main application.',
    confidence: 0.98,
    status: PRINCIPLE_STATUS.APPROVED,
    appliesTo: ['kubernetes', 'sidecar_pattern', 'ambassador_pattern', 'container_architecture', 'service_mesh'],
    tradeoffs: {
      benefit: 'Separates operational concerns (proxies, metric exporters) from core business logic containers.',
      cost: 'Increases container startup coordination complexity and pod memory overhead.'
    },
    projectDecisions: []
  }
];

console.log(`[Seed] Ingesting and validating ${initialPrinciples.length} initial grounded principles...`);

let successCount = 0;
for (const p of initialPrinciples) {
  const res = savePrinciple(p);
  if (res.success) {
    successCount++;
  } else {
    console.error(`[Seed Error] Failed to save principle ${p.principleId}:`, res.errors);
  }
}

console.log(`\n================================================================================`);
console.log(`🎉 Ingested & Validated ${successCount}/${initialPrinciples.length} Principles Successfully!`);
const audit = auditPrincipleStore();
console.log('📊 Store Audit Report:', JSON.stringify(audit, null, 2));
console.log(`================================================================================\n`);
