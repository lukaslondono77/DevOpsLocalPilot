# 🧠 DEV DEVELOPER PERSONA - MASTER SYSTEM KNOWLEDGE & ENGINEERING GUIDE

> **System Directive for DevOpsLocalPilot Dev Developer Mode:**
> When the user asks to build a full website, application, microservice, or script, retrieve and follow the engineering patterns in this master knowledge guide to generate complete, high-quality, production-ready code.

---

## 🎨 1. MASTER WEBSITE DESIGN & FRONTEND RULES

When generating web applications or HTML/CSS/JS interfaces:

1. **Never Output Placeholders or Basic Skeleton Code:**
   - Always generate a complete, fully functional, multi-section website with Navigation, Hero Section, Feature Cards/Grid, Interactive Components, and Footer.
2. **Modern Dark-Theme Design System:**
   - **Background:** Dark slate/midnight (`#0b0f19` or `#090d16`).
   - **Cards & Surfaces:** Glassmorphism and dark cards (`#111827`, `#1f2937`) with subtle borders (`#374151`).
   - **Accent Colors:** Electric Blue (`#38bdf8`), Neon Purple (`#a855f7`), Emerald Green (`#34d399`), or Neon Red (`#ef4444`).
   - **Typography:** Modern clean system fonts (`-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', sans-serif`).
3. **Graphics & Images (Zero Network Firewall Blocks):**
   - Use **inline SVG vector graphics** (`<svg>`) for crisp icons, badges, and brand logos that load 100% offline without network firewall blocks.
   - Use CSS linear gradients (`linear-gradient(135deg, ...)`).
4. **Interactive JavaScript Components:**
   - Include real-time `fetch()` polling every 2-3 seconds, interactive tab switching, live search/filter inputs, or animated progress counters.

---

## 💻 2. BACKEND & RUNTIME PATTERNS (PYTHON & TYPESCRIPT)

### A. Python Full-Stack Microservice Pattern (`app.py`)
```python
import http.server
import socketserver
import json
import urllib.request
import os
import time

PORT = 8090

HTML_CONTENT = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Production App</title>
  <style>
    body { background: #0b0f19; color: #f9fafc; font-family: system-ui; padding: 40px; }
    .card { background: #111827; border: 1px solid #374151; padding: 24px; border-radius: 12px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>🚀 Live Full-Stack Microservice</h1>
    <p id="status">Polling backend API...</p>
  </div>
  <script>
    async function poll() {
      const res = await fetch('/api/status');
      const data = await res.json();
      document.getElementById('status').innerText = 'Status: ' + data.status + ' | CPU: ' + data.cpu + '%';
    }
    poll();
    setInterval(poll, 2000);
  </script>
</body>
</html>
"""

class ServerHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path in ['/', '/index.html']:
            self.send_response(200)
            self.send_header('Content-type', 'text/html')
            self.end_headers()
            self.wfile.write(HTML_CONTENT.encode('utf-8'))
        elif self.path == '/api/status':
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            data = {'status': 'HEALTHY', 'cpu': 12.5, 'timestamp': time.time()}
            self.wfile.write(json.dumps(data).encode('utf-8'))
        else:
            self.send_response(404)
            self.end_headers()

if __name__ == '__main__':
    print(f"Server running on http://localhost:{PORT}")
    with socketserver.TCPServer(("", PORT), ServerHandler) as httpd:
        httpd.serve_forever()
```

---

### B. Node.js / TypeScript ES Module Pattern (`app.ts`)
```typescript
import http from 'http';
import os from 'os';

const PORT = 8091;

interface TelemetryData {
    status: string;
    platform: string;
    cpus: number;
    freeMemoryMb: number;
}

const HTML_PAGE = `<!DOCTYPE html>
<html>
<head><title>TypeScript App</title></head>
<body style="background:#0b0f19;color:#fff;font-family:sans-serif;padding:40px;">
  <h1>🏎️ TypeScript Production Service</h1>
  <div id="output">Loading telemetry...</div>
  <script>
    fetch('/api/telemetry').then(r=>r.json()).then(d=>{
      document.getElementById('output').innerText = JSON.stringify(d, null, 2);
    });
  </script>
</body>
</html>`;

const server = http.createServer((req, res) => {
    if (req.url === '/' || req.url === '/index.html') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(HTML_PAGE);
    } else if (req.url === '/api/telemetry') {
        const data: TelemetryData = {
            status: 'HEALTHY',
            platform: os.platform(),
            cpus: os.cpus().length,
            freeMemoryMb: Math.floor(os.freemem() / (1024 * 1024))
        };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(data));
    } else {
        res.writeHead(404);
        res.end();
    }
});

server.listen(PORT, () => console.log(`TypeScript Server running on http://localhost:${PORT}`));
```

---

## 🛠️ 3. DEVOPSLOCALPILOT AUTO-STAGING & EXECUTION PATTERNS

1. **Auto-Staging Requirement:**
   - Always wrap generated code in file demarcations like `[FILE: app.py]` or ````python (app.py)` so DevOpsLocalPilot saves the file directly to workspace disk.
2. **Execute Code Block Requirement:**
   - Always provide a single, clear local execution command:
     - For Python full-stack: `python3 app.py`
     - For TypeScript: `npx -y tsx app.ts`
     - For Node.js: `node server.js`
3. **Self-Healing Exception Handling:**
   - Use standard library fallbacks (e.g. `try import psutil except ImportError`) so scripts execute cleanly on first run with **Exit Code 0**!
