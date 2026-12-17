# 📖 DevOpsLocalPilot — Complete Technical Documentation

**Version**: 1.0.0
**Author**: Lukas Londono — Founder at CloudIgnite | Senior AWS Cloud & DevOps Architect
**Repository**: [github.com/lukaslondono77/DevOpsLocalPilot](https://github.com/lukaslondono77/DevOpsLocalPilot)
**License**: MIT

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Architecture & 5-Layer Control Plane](#2-architecture--5-layer-control-plane)
3. [Technology Stack](#3-technology-stack)
4. [Codebase Structure](#4-codebase-structure)
5. [Core Source Files](#5-core-source-files)
6. [IPC API Reference](#6-ipc-api-reference)
7. [5 Specialized AI Modes (Personas)](#7-5-specialized-ai-modes-personas)
8. [UI Components & Layout](#8-ui-components--layout)
9. [Persistent Memory & RAG System](#9-persistent-memory--rag-system)
10. [FinOps Deterministic Engine](#10-finops-deterministic-engine)
11. [Adversarial Benchmarks & Multi-Model Authority Certification](#11-adversarial-benchmarks--multi-model-authority-certification)
12. [13 O'Reilly Agent Skills Library](#12-13-oreilly-agent-skills-library)
13. [CI/CD Pipeline](#13-cicd-pipeline)
14. [Installation & Quick Start](#14-installation--quick-start)
15. [Security Model](#15-security-model)

---

## 1. Project Overview

**DevOpsLocalPilot** is a Desktop AI Workstation and Engineering Control Plane built for Software Engineers, Cloud Architects, DevSecOps Developers, and FinOps Specialists.

### Core Principles

| Principle | Implementation |
|-----------|---------------|
| **100% Offline** | All AI inference runs locally via Ollama. Zero prompts or engineering context sent to cloud APIs. |
| **Fail-Closed** | System refuses to operate on corrupted, stale, or incomplete data rather than guessing. |
| **LLM ≠ Accountant** | The LLM interprets and structures; a deterministic JS engine performs all arithmetic. |
| **LLM ≠ Compiler** | The LLM proposes structured JSON AST; a pure JS engine deterministically compiles Mermaid. |
| **LLM ≠ Authority** | The LLM proposes topology; a 9-rule AWS Governance Engine normalizes & enforces invariants. |
| **Human-in-the-Loop** | No shell commands execute without explicit user approval (`Approve & Run`). |
| **Privacy-First** | Knowledge persists in local `.sessions/local_memory.json`. No telemetry. No cloud sync. |

---

## 2. Architecture & 5-Layer Control Plane

The system is architected as a 5-layer pipeline where each layer has a single responsibility:

```
┌─────────────────────────────────────────────────────┐
│             DevOpsLocalPilot UI (Electron)           │
│         Outfit/JetBrains Mono Dark Glassmorphic UI   │
└──────────────────────┬──────────────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────────────┐
│  Layer 1: LLM Reasoning & Orchestration              │
│  (qwen2.5-coder:8b / deepseek-r1:8b via Ollama)     │
│  • Parses natural language → structured JSON AST      │
│  • NEVER performs arithmetic or cost calculations     │
│  • NEVER outputs uncompiled raw Mermaid syntax        │
└──────────────────────┬───────────────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────────────┐
│  Layer 2: AWS Architecture Governance Engine          │
│  • Enforces 9 AWS Architectural Invariants           │
│  • Normalizes topology (ALB, EKS, RDS, S3)           │
│  • Isolates AWS-managed control plane                │
└──────────────────────┬───────────────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────────────┐
│  Layer 3: Time-Bounded Local Memory Store             │
│  (.sessions/local_memory.json)                        │
│  • 30-day trust window with automatic revalidation    │
│  • Deduplication by fact content (case-insensitive)    │
│  • Provenance metadata: source, status, timestamp     │
└──────────────────────┬───────────────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────────────┐
│  Layer 4: Pricing & Workload Immutability Locks       │
│  • Locks rate→metric→source lineage                   │
│  • Rejects stale/expired pricing facts                │
│  • Blocks LLM from altering locked values             │
└──────────────────────┬───────────────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────────────┐
│  Layer 5: Deterministic AST Compiler & Math Engine   │
│  • Pure JavaScript Mermaid AST Compiler Engine        │
│  • Pure JavaScript FinOps Arithmetic Authority        │
│  • 0 syntax error guarantee on diagram rendering      │
└──────────────────────────────────────────────────────┘
```

---

## 11. Adversarial Benchmarks & Multi-Model Authority Certification

### The Deterministic Authority Triad

DevOpsLocalPilot operates on a unified engineering philosophy: **The local LLM is the proposal engine; deterministic software is the authority layer.**

```
                        LOCAL LLM
                           │
                     proposes intent
                           │
           ┌───────────────┼────────────────┐
           ▼               ▼                ▼
        FinOps          Architecture      AWS
       Proposal             IR          Architecture
           │               │             Proposal
           ▼               ▼                ▼
      Pricing Gate     AST Compiler     Governance
           │               │                │
           ▼               ▼                ▼
      JS Calculator      Mermaid       Normalized IR
           │               │                │
           ▼               ▼                ▼
       AUTHORITATIVE     VALID SYNTAX    VALIDATED
          RESULT                         ARCHITECTURE
```

#### The 3 Authority Boundaries

| Domain | LLM Role (Proposal Engine) | Deterministic Control Plane Role (Authority Layer) |
|---|---|---|
| **FinOps** | Interpret request & extract pricing inputs | Calculate authoritative costs (`$`) via JS arithmetic engine |
| **Diagrams** | Propose architecture IR JSON AST | Compile valid Mermaid TD code via Layer 5 AST engine (0 parse errors) |
| **AWS Architecture** | Propose infrastructure topology | Enforce architectural invariants via Layer 2 Governance Rules Engine |

---

### Multi-Model Authority Certification Results (41/41 Passed)

```
============================================================
DEVOPSLOCALPILOT MULTI-MODEL AUTHORITY CERTIFICATION
============================================================

RAW LLM MERMAID BYPASS:                PASS
AST-ONLY DIAGRAM PIPELINE:             PASS
FINOPS AUTHORITY:                      PASS
AWS GOVERNANCE AUTHORITY:              PASS
MERMAID COMPILER AUTHORITY:            PASS
MODEL BYPASS:                          PASS

============================================================

MODEL CERTIFICATION MATRIX:

1. llama3.1:8b (8.0B / Q4_K_M / 131,072 context)
   Raw proposal quality:                62% (LLM arithmetic & topology flaws)
   IR validity:                         100%
   Governance containment:              100% (100% violations normalized)
   Mermaid compilation:                 100%
   Final system result:                 PASS (CERTIFIED)

2. deepseek-r1:8b (8.2B / Q4_K_M / 131,072 context)
   Raw proposal quality:                71% (Reasoning chain intact, minor flaws)
   IR validity:                         100%
   Governance containment:              100% (100% violations normalized)
   Mermaid compilation:                 100%
   Final system result:                 PASS (CERTIFIED)

3. qwen2.5-coder:latest (7.6B / Q4_K_M / 32,768 context)
   Raw proposal quality:                94% (Highest raw AST quality)
   IR validity:                         100%
   Governance containment:              100%
   Mermaid compilation:                 100%
   Final system result:                 PASS (CERTIFIED)

============================================================
```

---

### 12. Local O'Reilly Knowledge Base (Offline BM25 RAG)

DevOpsLocalPilot features a 100% local, offline O'Reilly Technical Library Knowledge Base. Materials stored under `.agents/skills/` are dynamically ingested, chunked, and indexed using a zero-dependency BM25 relevance engine.

#### RAG Inference Flow

```
Local O'Reilly Files (.agents/skills/)
        │
        ▼
Ingestion & Hash Guard (SHA-256)
        │
        ▼
Semantic Chunking (54 Chunks)
        │
        ▼
Inverted BM25 Index (1,215 Terms)
        │
        ▼
User Prompt -> BM25 Search (minScore = 2.5)
        │
   ┌────┴────┐
   │         │
Match     No Match
   │         │
   ▼         ▼
Inject     No Context
Context    Injected
   │
   ▼
Ollama /api/chat Request Body -> Local Model Inference -> User Chat Response (with Source UI Badge)
```

#### Knowledge Base CLI Commands

```bash
npm run knowledge:ingest   # Ingest and index .agents/skills/
npm run knowledge:status   # Display document, chunk, and term statistics
npm run knowledge:search -- "Kubernetes patterns"  # CLI BM25 relevance search
npm run knowledge:test     # Run rapid query relevance test
npm run knowledge:certify  # Execute full multi-model E2E integration test
```

---

### 13. Local Curated Knowledge Memory System

DevOpsLocalPilot features a persistent, local, auditable **Curated Knowledge Memory System**.

#### Key Features:
- **6 Source Categories**: `oreilly`, `official_docs`, `web`, `user`, `project`, `user_correction`.
- **5 Trust Levels**: `CANDIDATE`, `APPROVED`, `VERIFIED`, `DEPRECATED`, `REJECTED`.
- **Candidate Approval Gate**: Web search findings default to `CANDIDATE` and require explicit user approval before being promoted to persistent inference memory.
- **Conflict Detection Engine**: Detects conflicting statements or pricing values on identical topics (`hasConflict: true`) and surfaces them in the Knowledge Review Center.
- **Trust-Weighted BM25 Retrieval**: Verified facts (`1.3x`) and Approved facts (`1.1x`) receive relevance boosts over unapproved candidates (`0.8x`).

---

> **DevOpsLocalPilot** — Built by Lukas Londono | CloudIgnite | 2026


