# 🧠 NODE.JS ZERO-DEPENDENCY, EBUSY PREVENTION & PORT MANAGEMENT RULES

> **Master System Directive for DevOpsLocalPilot Local AI (qwen2.5-coder & DeepSeek R1):**
> Retrieve and strictly enforce these engineering rules when generating Node.js web servers, microservices, or full-stack web applications.

---

## 🛑 1. ROOT CAUSES & FORBIDDEN ANTI-PATTERNS

1. **NEVER Require `express` or Force `npm install` in Workspace Root:**
   - ❌ **PROBLEM:** Running `npm install express` in the Electron workspace directory causes Windows `EBUSY` file lock errors on `node_modules/electron/dist/icudtl.dat`.
   - ✅ **SOLUTION:** Always generate zero-dependency servers using Node's native built-in `http`, `fs`, and `path` modules.

2. **NEVER Use `require()` in ES Module (`"type": "module"`) Context:**
   - ❌ **PROBLEM:** Writing `const express = require('express')` when `package.json` contains `"type": "module"` causes `ReferenceError: require is not defined`.
   - ✅ **SOLUTION:** Always use ES Module `import` syntax:
     ```javascript
     import http from 'http';
     import fs from 'fs';
     import path from 'path';
     ```

3. **NEVER Output Destructive `rm -rf` Commands to Fix `npm install` Failures:**
   - ❌ **PROBLEM:** Outputting `rm -rf node_modules` triggers the Absolute No-Delete Safety Policy block (`Category: FOLDER_DELETION`).
   - ✅ **SOLUTION:** Fall back immediately to zero-dependency standard library code.

4. **NEVER Reuse Ports Without Handling `EADDRINUSE`:**
   - ✅ **SOLUTION:** Use clean, non-conflicting ports like `8098` or `8099`, or handle server error events cleanly.

---

## ⚡ 2. MANDATORY ZERO-DEPENDENCY ES MODULE SERVER TEMPLATE (`server.js`)

```javascript
import http from 'http';
import fs from 'fs';
import path from 'path';

const PORT = process.env.PORT || 8098;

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
    console.log(`==========================================================================`);
    console.log(`  DEV DEVELOPER MODE - MODULAR E-COMMERCE PLATFORM`);
    console.log(`  Serving on: http://localhost:${PORT}`);
    console.log(`==========================================================================\n`);
});
```

---

## 🛠️ 3. EXECUTION COMMAND
Always output a clean single execution code block:
```bash
node server.js
```
