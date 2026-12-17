# DevOpsLocalPilot — Knowledge Sources & License Manifest

DevOpsLocalPilot operates a **Local-First Knowledge RAG Architecture**.

The public GitHub repository includes the application source code, deterministic control plane engines, and open-source documentation templates. **No copyrighted books, proprietary reference text, or book-derived chunk indexes are redistributed in this repository.**

## Knowledge Source Inventory

| Source Identifier | Source Type | License / Status | Redistribution Allowed | Notes |
| :--- | :--- | :--- | :---: | :--- |
| knowledge/public/ | Open Documentation | MIT / Open Source | 🟢 **Yes** | Built-in open reference guides & templates. |
| knowledge/private/ | User Local Documents | User-Provided | 🔴 **No (Gitignored)** | Private directory for user's own documentation. |
| .agents/skills/ | User Technical Skills | User-Provided | 🔴 **No (Gitignored)** | Private local directory for user's technical reference guides. |
| knowledge/data/ | BM25 Inverted Index | Local Generation | 🔴 **No (Gitignored)** | Local private search index generated on user workstation. |

---

## User-Provided Knowledge Policy

Users may place technical reference material that they are legally authorized to use into .agents/skills/ or knowledge/private/.

DevOpsLocalPilot automatically ingests these files into a **private local BM25 index** stored in knowledge/data/. All ingested data, chunks, and index files remain 100% local to the user's computer.
