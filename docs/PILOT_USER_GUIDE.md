# 🚀 DevOpsLocalPilot v2.0 — Pilot User Guide & Quickstart

Welcome to **DevOpsLocalPilot v2.0**! This guide is designed for new pilot engineers installing and running the application on a fresh machine.

---

## 1. What is DevOpsLocalPilot?

DevOpsLocalPilot is a local-first, privacy-respecting AI assistant for cloud and infrastructure engineering (Kubernetes, Terraform, Docker, AWS, Git).

- **100% Local & Offline**: Your source code, configurations, and secrets never leave your workstation.
- **Fail-Closed Policy Engine**: The AI cannot execute arbitrary commands; all operational tools are strictly governed and mutating actions require your explicit approval.
- **Pristine Workspace**: The application never pollutes your repository with temporary files, hidden cache directories, or internal state.

---

## 2. Installation Options

### Option A: Desktop Application (Recommended for Laptops / Workstations)
1. Download the installer for your operating system:
   - **Windows**: `DevOpsLocalPilot-Setup-2.0.0.exe`
   - **macOS**: `DevOpsLocalPilot-2.0.0.dmg`
   - **Linux**: `DevOpsLocalPilot-2.0.0.AppImage`
2. Run the installer and launch **DevOpsLocalPilot**.

### Option B: Self-Hosted Docker Runtime (Recommended for Servers / Teams)
1. Clone or download the deployment package containing `docker-compose.self-hosted.yml`.
2. Start the container stack:
   ```bash
   CUSTOMER_WORKSPACE_PATH=/path/to/your/repo docker compose -f docker-compose.self-hosted.yml up -d
   ```
3. Open your browser to `http://localhost:8080`.

---

## 3. First-Run Setup (3 Simple Steps)

### Step 1: AI Provider Connection
- DevOpsLocalPilot automatically looks for a local inference engine (like [Ollama](https://ollama.com) on `http://localhost:11434`).
- **If you already have Ollama installed**:
  - The app will automatically detect your existing models (e.g. `llama3.1`, `deepseek-r1`, `qwen2.5-coder`, `mistral`) and verify inference. **No extra downloads needed.**
- **If Ollama is not running**:
  - Launch Ollama (`ollama serve`) and click **"Refresh AI Provider"**.

### Step 2: Select Your Workspace
- Click **"Select Workspace Folder"** and choose any local Git repository or infrastructure folder (containing your `Dockerfile`, `main.tf`, or `k8s/*.yaml`).
- DevOpsLocalPilot will index your project into your secure local AppData vault without modifying any files in your repository.

### Step 3: Start Investigating
- Select an engineering persona (e.g. **DevOps Engineer**, **Solutions Architect**, or **Incident Responder**).
- Ask questions about your infrastructure, request configuration audits, or check live container and network status.

---

## 4. Understanding Safety & the Human Confirmation Gate

DevOpsLocalPilot divides actions into two strictly governed categories:

| Action Category | Behavior | Example |
|---|---|---|
| **🔍 Read-Only Diagnostics** | Automatically executed to gather verified evidence. | `git status`, `docker ps`, `inspect memory`, `inspect network` |
| **⚡ Mutating Remediation** | **Permanently gated**. The AI proposes the action, and you must review and click **Confirm** before execution. | `git push`, `free port`, `run build` |

> **IMPORTANT**: Destructive operations like `git push --force` or recursive deletes are permanently blocked by policy.

---

## 5. Where Data Is Stored (AppData Vault)

All internal RAG indexes, cryptographic audit logs, and memories are stored in your operating system's standard user data location:
- **Windows**: `%APPDATA%\\DevOpsLocalPilot\\`
- **Linux / Docker**: `~/.config/devopslocalpilot/` (or `/data` in Docker)
- **macOS**: `~/Library/Application Support/DevOpsLocalPilot/`

You can review all executed actions and secret sanitization logs at:
`[AppData]/audit/capability_audit.jsonl`
