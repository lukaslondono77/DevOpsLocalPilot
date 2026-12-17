# DevOpsLocalPilot v2.0

[![DevOpsLocalPilot CI](https://github.com/lukaslondono77/DevOpsLocalPilot/actions/workflows/ci.yml/badge.svg)](https://github.com/lukaslondono77/DevOpsLocalPilot/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-20.x%20%7C%2022.x-339933.svg)](package.json)

> **Zero-Trust, Local-First AI Engineering Assistant & Governed Infrastructure Control Plane**

**DevOpsLocalPilot** is an open-source, 100% local-first AI platform engineering workspace designed to architect, diagnose, and remediate AWS, Docker, Kubernetes, and Terraform workflows directly on your workstation — without leaking proprietary code, infrastructure topologies, or secrets to external cloud endpoints.

**Core Architectural Principle:** *The model proposes. Deterministic software evaluates.*

```text
Retrieve ──► Reason ──► Govern ──► Execute ──► Observe ──► Verify ──► Remember
Escalation Policy: ACT ──► INVESTIGATE ──► ASK_HUMAN ──► ABSTAIN
```

---

## Key Capabilities

- **100% Private & Local Inference:** Runs completely offline via [Ollama](https://ollama.com) (`qwen2.5-coder`, `llama3.3`, `deepseek-r1`) with zero external API keys or telemetry calls.
- **Fail-Closed Safety & Remediation Gates:**
  - Read-only diagnostics (`git_status`, `docker_ps`, workspace inspection) execute inside sandboxed subprocesses (`{ shell: false }`).
  - Mutating operations strictly require explicit human approval before execution.
- **Air-Gapped Storage Isolation:** Target repositories remain cleanly separated from local RAG indexes, caches, and runtime audit trails.
- **Encrypted Compiled Knowledge Packs (`.dlpkg`):** Evaluates AES-256-GCM encrypted CIS Kubernetes, AWS, and Terraform standards ephemerally in RAM (`knowledge/SOURCES.md`).
- **Dual-Loop Self-Healing Recovery Engine:** Captures test-runner and IaC (`pytest`, `npm test`, Terraform HCL) failures, isolates stack traces, and generates verified corrective diffs.
- **Deterministic FinOps & Anti-Hallucination Grounding:** Decouples LLM reasoning from arithmetic and explicitly flags missing telemetry (`INFORMATION UNAVAILABLE`) instead of guessing.

![Dual-Loop Self-Healing Recovery Engine](benchmark/results/self_healing_recovery_diagram.jpg)

---

## Repository Structure

| Path | Description |
| :--- | :--- |
| `agents/` | Specialized engineering personas (Solutions Architect, DevOps, Developer, Security) |
| `orchestrator/` | Persistent multi-agent orchestrator and governed execution workflows |
| `knowledge/` | Control plane engines: intent routing, BM25 RAG, safety policies, and `.dlpkg` loader |
| `benchmark/` & `level9/` | Adversarial evaluation harnesses, calibration tests, and red-team suites |
| `scripts/` | 814-assertion zero-trust regression suite, packaging scripts, and public copyright audit |
| `docs/` | Pilot user guide (`docs/PILOT_USER_GUIDE.md`), architecture notes, and security audits |
| `Dockerfile.prod` / `k8s-app.yaml` / `main.tf` | Container, Kubernetes, and Terraform deployment definitions |
| `.github/workflows/ci.yml` | Automated CI matrix across Node.js `20.x` and `22.x` |

---

## Quickstart

### 1. Prerequisites
- **Node.js** `20.x` or `22.x`
- **[Ollama](https://ollama.com)** installed locally with a coding model pulled:

```bash
ollama pull qwen2.5-coder:latest
```

### 2. Run the Desktop Workspace

```bash
git clone https://github.com/lukaslondono77/DevOpsLocalPilot.git
cd DevOpsLocalPilot
npm install
npm start
```

### 3. Run Self-Hosted with Docker Compose

```bash
CUSTOMER_WORKSPACE_PATH=/path/to/your/project docker compose -f docker-compose.self-hosted.yml up -d
```

---

## Testing & Verification

Run the full **814-assertion zero-trust regression suite** (executed automatically in GitHub Actions CI):

```bash
npm test
```

Run the public repository copyright & hygiene audit:

```bash
node scripts/audit_public_knowledge.js
```

For full setup and workflow documentation, see [`docs/PILOT_USER_GUIDE.md`](docs/PILOT_USER_GUIDE.md) and [`knowledge/SOURCES.md`](knowledge/SOURCES.md).

---

## License

Released under the [MIT License](LICENSE). Copyright © 2026 [Lukas Londono](https://www.linkedin.com/in/lukas-londono/).
