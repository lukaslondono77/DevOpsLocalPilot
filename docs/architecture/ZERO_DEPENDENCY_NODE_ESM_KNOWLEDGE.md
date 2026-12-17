# 🧠 NODE.JS ZERO-DEPENDENCY & ES MODULE (ESM) CODE GENERATION RULES

> **System Directive for DevOpsLocalPilot Dev Developer Mode:**
> Retrieve and enforce these Node.js code generation rules when building web applications, servers, or microservices.

---

## 🛑 1. FORBIDDEN ANTI-PATTERNS (NEVER DO THIS)

1. **NEVER Combine `npm install` and Script Execution:**
   - ❌ **FORBIDDEN:** `npm install express node server.js`
   - ✅ **CORRECT:** Keep package installation on its own line, or eliminate `npm install` entirely by using standard library modules.

2. **NEVER Use `require()` in ES Module (`"type": "module"`) Context:**
   - ❌ **FORBIDDEN:** `const express = require('express');` or `const http = require('http');`
   - ✅ **CORRECT:** Always use ES Module `import` syntax:
     ```javascript
     import http from 'http';
     import fs from 'fs';
     import path from 'path';
     ```

3. **NEVER Force Unnecessary `npm install` when File Locks (`EBUSY`) Exist:**
   - If `npm install` fails with `EBUSY`, use Node's built-in `http`, `fs`, and `path` modules to serve HTML/CSS/JS without any external npm packages.

---

## ⚡ 2. ZERO-DEPENDENCY NODE.JS ES MODULE SERVER TEMPLATE (`server.js`)

When generating a Node.js web server or microservice, default to this production-ready, zero-dependency ES Module template:

```javascript
import http from 'http';
import fs from 'fs';
import path from 'path';

const PORT = 8090;

const server = http.createServer((req, res) => {
    let filePath = '.' + req.url;
    if (filePath === './' || filePath === './index.html') {
        filePath = './index.html';
    }

    const extname = String(path.extname(filePath)).toLowerCase();
    const mimeTypes = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpg',
        '.svg': 'image/svg+xml'
    };

    const contentType = mimeTypes[extname] || 'text/html';

    fs.readFile(filePath, (error, content) => {
        if (error) {
            if (error.code === 'ENOENT') {
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'File Not Found' }));
            } else {
                res.writeHead(500);
                res.end('Server Error: ' + error.code);
            }
        } else {
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content, 'utf-8');
        }
    });
});

server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
```

---

## 🛠️ 3. EXECUTION RULE FOR DEVOPSLOCALPILOT
Always provide a clean single execute code block:
```bash
node server.js
```
