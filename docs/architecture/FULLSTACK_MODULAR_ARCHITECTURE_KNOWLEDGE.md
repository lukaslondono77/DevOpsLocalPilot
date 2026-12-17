# 🏛️ FULL-STACK MODULAR ARCHITECTURE & FOLDER STRUCTURE GUIDE

> **System Directive for DevOpsLocalPilot Dev Developer & Solutions Architect Modes:**
> When the user requests a full-service website or web application, organize the project into clean, modular folder structures (separating HTML, CSS, JavaScript, and Server logic). Use the multi-file auto-staging patterns below.

---

## 📂 1. STANDARD MULTI-FILE PROJECT DIRECTORY STRUCTURE

When generating a full-service web application, organize files logically by component layer:

```text
my-project/
├── index.html           <-- Semantic HTML5 Structure & Page Sections
├── css/
│   └── styles.css       <-- CSS Design System, Variables, Glassmorphism, Responsive Grid
├── js/
│   └── app.js           <-- Frontend Logic, State Management, fetch() API Polling
├── server.js            <-- Backend REST API Microservice (Node.js or Python app.py)
└── README.md            <-- Quickstart & Architecture Overview
```

---

## 🎨 2. ENTERPRISE UI/UX SPECIFICATIONS BY INDUSTRY

### A. E-Commerce & Product Marketplace (Supercars, Retail, Tech)
- **Header:** Sticky Glassmorphism Nav with Logo, Category Links, and Live Cart Badge (`🛒 <span id="cart-count">0</span>`).
- **Hero Banner:** Full-width hero banner with dark gradient overlay, headline, and primary CTA button.
- **Filterable Product Grid:** Interactive JS search bar and category buttons filtering products without page reloads.
- **Modal Popup:** Product details modal opening on click with image, specs, and "Add to Cart" action.

### B. SaaS & Developer Platforms (Cloud, AI, DevOps)
- **Hero Section:** Two-column grid with Pill Badge ("v2.0 Released"), Text Gradient Headline, and Floating IDE Code Mockup.
- **Live Telemetry Cards:** Real-time progress bars for CPU, RAM, Latency, and Active Microservices.
- **Interactive Tabs:** JS tab switcher toggling between Terminal Commands, API Specs, and Security Audits.

### C. Financial & Analytics Dashboards
- **Metric Tiles:** 4 top-level KPI cards with trend indicators (+12.4% green / -3.1% red).
- **SVG Charts:** Clean inline SVG line/bar charts rendering telemetry trends.
- **Data Table:** Filterable, sortable HTML table with status badges (`200 OK`, `Healthy`, `Pending`).

---

## 💾 3. MULTI-FILE AUTO-STAGING PATTERN FOR DEVOPSLOCALPILOT

To auto-stage multiple files in a single response, format each file with clear demarcations:

### File 1: `index.html`
```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Full Service Web Application</title>
  <link rel="stylesheet" href="css/styles.css">
</head>
<body>
  <nav class="navbar">
    <div class="logo">🚀 EnterpriseApp</div>
  </nav>

  <main class="content">
    <h1>Modular Web Application</h1>
    <div id="app-grid" class="grid"></div>
  </main>

  <script src="js/app.js"></script>
</body>
</html>
```

### File 2: `css/styles.css`
```css
:root {
  --bg: #0b0f19;
  --surface: #111827;
  --accent: #38bdf8;
  --text: #f9fafc;
  --muted: #9ca3af;
  --border: #374151;
}

* { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, sans-serif; }
body { background: var(--bg); color: var(--text); padding: 20px; }
.navbar { display: flex; justify-content: space-between; padding: 16px 5%; background: var(--surface); border-bottom: 1px solid var(--border); }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 20px; margin-top: 30px; }
.card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 20px; }
```

### File 3: `js/app.js`
```javascript
async function initApp() {
    try {
        const res = await fetch('/api/data');
        const items = await res.json();
        const grid = document.getElementById('app-grid');
        grid.innerHTML = items.map(item => `
            <div class="card">
                <h3>${item.name}</h3>
                <p>${item.description}</p>
            </div>
        `).join('');
    } catch (err) {
        console.error("Fetch error:", err);
    }
}

document.addEventListener('DOMContentLoaded', initApp);
```

### File 4: `server.js` (or `app.py`)
```javascript
import http from 'http';

const PORT = 8090;

const server = http.createServer((req, res) => {
    if (req.url === '/api/data') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify([
            { id: 1, name: 'Cloud Compute', description: 'Multi-AZ High Availability Workload' },
            { id: 2, name: 'DevSecOps Audit', description: 'Automated Package Vulnerability Scanning' }
        ]));
    } else {
        res.writeHead(404);
        res.end();
    }
});

server.listen(PORT, () => console.log(`Server listening on http://localhost:${PORT}`));
```

---

## 🛠️ 4. DEVOPSLOCALPILOT EXECUTION RULE
Provide a single execute command to launch the project:
```bash
node server.js
```
Or for Python:
```bash
python3 app.py
```
