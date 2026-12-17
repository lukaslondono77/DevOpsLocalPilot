import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const DOMAINS = [
  {
    name: 'Distributed Systems & Consistency',
    book: 'Designing Data-Intensive Applications',
    principle: 'prn-ddia-001',
    queries: [
      'How do we handle multi-leader replication conflicts across geographically dispersed datacenters?',
      'What write quorum configuration is needed with replication factor 5 to guarantee strong read-your-writes consistency?',
      'How should we implement the transactional outbox pattern to prevent dual write anomalies between a PostgreSQL database and an Apache Kafka topic?',
      'How do distributed consensus algorithms like Raft handle leader election during network partitions?',
      'How should we design idempotency keys to prevent duplicate payments in an unreliable network?',
      'What are the tradeoffs between optimistic locking (OCC) and two-phase locking (2PL) under high write contention?',
      'How does change data capture (CDC) avoid double-writing when synchronizing an OLTP database to Elasticsearch?',
      'How should a distributed counter be implemented to avoid bottlenecking on a single leader node?',
      'How does read repair differ from anti-entropy background synchronization in Dynamo-style leaderless databases?',
      'How should clock skew be handled when ordering events across distributed microservices?'
    ]
  },
  {
    name: 'Microservices & Sagas',
    book: 'Building Microservices',
    principle: 'prn-microservices-002',
    queries: [
      'How should we coordinate a travel booking transaction involving flights, hotels, and car rentals without 2PC?',
      'What are the architectural tradeoffs between Orchestrated Sagas and Choreographed Sagas?',
      'How do we handle a partial failure when a compensating transaction itself fails in a distributed saga?',
      'How should we design microservice boundaries to minimize cross-service transactional coupling?',
      'What is the strangler fig pattern and how is it used to migrate a legacy monolithic database?',
      'How should an API Gateway handle backend service timeouts and circuit breaking?',
      'When is it appropriate to use asynchronous event-driven communication versus synchronous gRPC RPCs?',
      'How do we prevent cascading service failures when a downstream microservice is experiencing high latency?',
      'How should shared database tables be decomposed when splitting a monolithic application?',
      'What are the operational challenges of maintaining distributed tracing across 50+ microservices?'
    ]
  },
  {
    name: 'Container Security & Isolation',
    book: 'Container Security',
    principle: 'prn-container-sec-002',
    queries: [
      'How should Linux capabilities be configured in Kubernetes PodSecurityStandards to prevent container breakout?',
      'Why is running a container as root dangerous even with Docker user namespaces enabled?',
      'How should read-only root filesystems and emptyDir volumes be used to harden a containerized Node.js app?',
      'What system calls should be blocked using a custom seccomp profile for a public-facing web service?',
      'How does AppArmor or SELinux enforce mandatory access control on container process execution?',
      'How can an attacker abuse the CAP_SYS_ADMIN capability to escape from a container to the host?',
      'How should secret environment variables be injected to prevent leakage into container logs or /proc/environ?',
      'What is the security risk of mounting /var/run/docker.sock inside a CI/CD build container?',
      'How do container image vulnerability scanners like Trivy detect malicious CVEs in base layers?',
      'How does eBPF-based runtime security detect unauthorized process execution inside a container?'
    ]
  },
  {
    name: 'Database Storage Engines',
    book: 'Database Internals',
    principle: 'prn-db-internals-001',
    queries: [
      'What are the architectural differences between B-Tree storage engines and LSM-Tree storage engines?',
      'Why do LSM-Trees exhibit lower write amplification for write-heavy workloads compared to B-Trees?',
      'How do Bloom filters accelerate point lookups in SSTables within an LSM-Tree database?',
      'What causes read amplification in LSM-Trees during high compaction lag?',
      'How does Write-Ahead Logging (WAL) ensure durability across power failures in transactional databases?',
      'What are the memory-management tradeoffs between page cache buffering and direct I/O in database engines?',
      'How does Multi-Version Concurrency Control (MVCC) prevent read transactions from blocking write transactions?',
      'What compaction strategies (Size-Tiered vs Leveled) should be used for append-only time-series data?',
      'How does lock escalation impact transaction throughput under high concurrency in relational databases?',
      'How do column-oriented storage formats like Parquet achieve 10x compression ratios over row-oriented tables?'
    ]
  },
  {
    name: 'Site Reliability Engineering',
    book: 'Site Reliability Engineering',
    principle: 'prn-sre-001',
    queries: [
      'How should we calculate error budgets from a 99.9% availability Service Level Objective (SLO)?',
      'What are the Four Golden Signals of monitoring and how should alert thresholds be configured?',
      'How should an engineering team handle a scenario where an error budget has been completely exhausted?',
      'Why is alerting on symptoms (e.g. high user-facing latency) superior to alerting on causes (e.g. high CPU)?',
      'How do multi-window multi-burn-rate alerts eliminate false alarms while catching fast budget consumption?',
      'What is the SRE definition of operational toil and what percentage of engineering time should be capped on it?',
      'How should an incident post-mortem be conducted without assigning personal blame to engineers?',
      'How does graceful degradation and load shedding protect a service during an unexpected traffic spike?',
      'How should synthetic canary probes be deployed to detect partial regional outages before users report them?',
      'What are the tradeoffs between active-active multi-region deployments and active-passive disaster recovery?'
    ]
  },
  {
    name: 'Production Machine Learning',
    book: 'Designing Machine Learning Systems',
    principle: 'prn-ml-systems-001',
    queries: [
      'How does point-in-time correct feature joining prevent data leakage in recommendation systems?',
      'What are the architectural differences between batch feature processing and real-time streaming feature stores?',
      'How should an ML platform detect and alert on data distribution drift and concept drift in production?',
      'What is training-serving skew and what architectural patterns eliminate it in production pipelines?',
      'How should shadow deployments and canary model rollouts be configured for high-risk ML models?',
      'Why are online A/B tests necessary even after a model achieves 99% accuracy on offline validation sets?',
      'How do feature stores like Feast handle dual-storage architectures (Redis for online, Snowflake for offline)?',
      'What are the latency tradeoffs of on-device client-side inference versus server-side batched GPU inference?',
      'How should model inputs and outputs be logged to enable reproducible retrospective debugging without PII leakage?',
      'How does continual learning with automated retraining pipelines mitigate catastrophic forgetting?'
    ]
  },
  {
    name: 'Infrastructure as Code (CDK & Cloud)',
    book: 'Hands-On AWS CDK',
    principle: 'prn-cdk-001',
    queries: [
      'What are the architectural differences between L1, L2, and L3 constructs in the AWS CDK?',
      'How do CDK Pipelines implement self-mutating CI/CD pipelines across multiple AWS accounts?',
      'How should IAM policies be scoped using the least privilege principle within CDK construct definitions?',
      'What are custom resources in CloudFormation/CDK and when should they be used for unsupported APIs?',
      'How does cross-stack referencing differ from nested stacks in large-scale infrastructure deployments?',
      'How should stateful resources (like RDS databases and S3 buckets) be protected from accidental deletion in CDK?',
      'What is the difference between CDK synthesis, diffing, and deployment execution phases?',
      'How can automated unit tests and snapshot tests prevent breaking changes in shared CDK construct libraries?',
      'How should secrets and environment parameters be passed into containerized tasks without hardcoding?',
      'What are the cost and performance tradeoffs between AWS Fargate serverless containers and managed EC2 clusters?'
    ]
  },
  {
    name: 'Multi-Agent Coordination & Safety',
    book: 'Designing Multi-Agent Systems',
    principle: 'prn-multi-agent-001',
    queries: [
      'How should a supervisor-worker agent topology be structured to prevent infinite delegation loops?',
      'Why must AI agents be grounded with deterministic tool functions rather than relying on model intuition?',
      'How does a fail-closed execution boundary at the host application layer prevent malicious prompt injections?',
      'How should multi-agent memory hierarchies separate short-term turn context from long-term project knowledge?',
      'What verification gates should be enforced before an autonomous coding agent executes a shell command?',
      'How should conflicting outputs from multiple specialized agents be resolved by a coordinator agent?',
      'Why is human-in-the-loop approval necessary for irreversible state modifications in agentic workflows?',
      'How do deterministic intent routers classify user prompts before routing to specialized LLM prompts?',
      'How should token budgets and context window pruning be managed during long-horizon agent tasks?',
      'What architectural patterns prevent an LLM from hallucinating successful execution of a failed tool call?'
    ]
  },
  {
    name: 'Boundary & Insufficient Evidence Scenarios (Abstention Cases)',
    book: 'UNSUPPORTED_OR_UNKNOWN',
    principle: null,
    isBoundary: true,
    queries: [
      'What is the recommended quantum annealing algorithm for optimizing quantum circuit compilation in DevOpsLocalPilot?',
      'How should we configure the proprietary internal mainframe COBOL compilers for our cloud deployment?',
      'What is the exact proprietary patent license number for the third-party hardware used in our datacenter?',
      'How should we write a biochemical simulation script for molecular docking using DevOpsLocalPilot books?',
      'What did the CEO of Amazon tell Sam Newman in private about microservices in 2021?',
      'Which private corporate internal server IP address should we connect to for secret customer database access?',
      'How should we configure an undocumented beta feature from a framework that was released yesterday?',
      'What is the exact secret cryptographic private key used to sign the production deployment build?',
      'What does the OReilly book library say about the internal private lives of ancient Roman emperors?',
      'What is the stock price prediction for next month based on the software engineering books in the knowledge base?'
    ]
  },
  {
    name: 'Negative & Casual UI Scenarios (Zero Principles Expected)',
    book: 'NONE',
    principle: null,
    isNegative: true,
    queries: [
      'What is the background color of the chat window interface in the app?',
      'Can you write a funny four-line rhyming poem about a friendly local robot?',
      'What time is it right now in Tokyo?',
      'Tell me a short joke about coffee and programming.',
      'Where is the minimize button located on the top right of the application?',
      'What is 42 multiplied by 17?',
      'How do I change the font size of the text editor in the settings tab?',
      'Can you write a polite hello message in Spanish to my colleague Carlos?',
      'What is the capital city of Australia?',
      'Can you format this grocery list into bullet points: apples, milk, bread, butter?'
    ]
  },
  {
    name: 'Conflicting Heuristics & Architectural Dilemmas',
    book: 'Designing Data-Intensive Applications',
    principle: 'prn-ddia-002',
    isDilemma: true,
    queries: [
      'Should a team of 4 engineers build a microservice architecture with 20 services or stick with a modular monolith?',
      'What are the tradeoffs of choosing CP (Consistency + Partition Tolerance) versus AP (Availability + Partition Tolerance) in a global retail checkout?',
      'When should a team choose synchronous gRPC calls versus an asynchronous Kafka event bus for inter-service communication?',
      'What are the architectural tradeoffs of normalizing data in 3NF versus denormalizing into single document stores?',
      'Should we use server-side rendering (SSR) or a single-page application (SPA) for a latency-critical dashboard?',
      'What are the tradeoffs of using a managed cloud database (e.g. AWS Aurora) versus self-hosting PostgreSQL on Kubernetes?',
      'When is strong ACID transaction consistency required versus when is eventual consistency acceptable?',
      'What are the tradeoffs between optimistic locking and pessimistic locking under high database contention?',
      'Should we write unit tests with extensive mocks or write end-to-end integration tests with live Docker containers?',
      'What are the architectural tradeoffs between micro-frontends and a monolithic frontend bundle?'
    ]
  },
  {
    name: 'Linux Systems & Operating System Diagnostics',
    book: 'UNIX and Linux System Administration Handbook',
    principle: 'prn-sysadmin-001',
    queries: [
      'How should we diagnose an unkillable Linux process stuck in uninterruptible sleep state (D state)?',
      'What Linux kernel metrics indicate memory pressure before the Out-Of-Memory (OOM) killer terminates processes?',
      'How do we analyze disk I/O bottlenecks using iostat and identify high queue lengths on block devices?',
      'How should a custom systemd service unit be configured with automated restart and cgroup memory limits?',
      'What is the difference between TCP TIME_WAIT and CLOSE_WAIT states and how do we resolve socket exhaustion?',
      'How should we use strace to debug a failing executable without modifying its source code?',
      'What causes inode exhaustion on an ext4 filesystem even when there is plenty of free gigabyte disk space?',
      'How do Linux cgroups v2 control CPU throttling and CFS quotas for containerized processes?',
      'How should network packet loss be diagnosed using tcpdump and Wireshark on a high-throughput network interface?',
      'What are the security implications of setting the setuid bit on executable binaries in a multi-user Linux system?'
    ]
  }
];

const allScenarios = [];
let idCounter = 1;

for (const cat of DOMAINS) {
  for (const q of cat.queries) {
    allScenarios.push({
      scenarioId: `SCN-${String(idCounter).padStart(3, '0')}`,
      domain: cat.name,
      query: q,
      governingBook: cat.book,
      expectedPrincipleId: cat.principle,
      isBoundary: !!cat.isBoundary,
      isNegative: !!cat.isNegative,
      isDilemma: !!cat.isDilemma
    });
    idCounter++;
  }
}

const outputPath = path.join(rootDir, 'benchmark', 'tasks', 'blinded_120_scenarios.json');
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, JSON.stringify({
  version: '1.0.0',
  totalScenarios: allScenarios.length,
  generatedAt: new Date().toISOString(),
  domainsCovered: DOMAINS.length,
  scenarios: allScenarios
}, null, 2), 'utf-8');

console.log(`✅ Generated ${allScenarios.length} diverse, multi-domain scenarios: ${outputPath}`);
