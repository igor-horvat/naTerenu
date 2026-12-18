#!/usr/bin/env node
/**
 * `npm run preview:web`: serves the web export (dist/, `npm run build:web`) on 4975 (PLAN §1.3),
 * the way Apache will with public/.htaccess (task 06; naRedu's):
 *   - a real file is served as it is (apple-app-site-association as JSON);
 *   - a missing file under /.well-known/, /_expo/ or /assets/ is a 404;
 *   - every other path is index.html, so each route cold-loads (/k/<slug>/upis, /p/<code>,
 *     /raspored, /klub/…, /prijava…);
 *   - hashed bundles cached for a year, the rest `no-cache`.
 * Node only, no packages. HOST=0.0.0.0 (npm run preview:web:lan) opens it to the LAN.
 * The coding build talks to the API on this page's host, port 5190 (the API's CORS allows
 * http://localhost:4975).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || 4975);
const HOST = process.env.HOST || 'localhost';
const ROOT = path.resolve(__dirname, '..', process.argv[2] || 'dist');

const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json',
    '.map': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.ttf': 'font/ttf',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.txt': 'text/plain; charset=utf-8',
};

if (!fs.existsSync(path.join(ROOT, 'index.html'))) {
    console.error(`previewWeb: ${ROOT}/index.html is missing -- run npm run build:web first.`);
    process.exit(1);
}

const send = (res, status, file, urlPath) => {
    const base = path.basename(file);
    const type = base === 'apple-app-site-association' ? 'application/json' : (TYPES[path.extname(file)] || 'application/octet-stream');
    const immutable = /^\/(_expo\/static|assets)\//.test(urlPath);
    res.writeHead(status, {
        'Content-Type': type,
        'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
        // A local preview is never for search engines.
        'X-Robots-Tag': 'noindex, nofollow',
    });
    fs.createReadStream(file).pipe(res);
};

http.createServer((req, res) => {
    let urlPath;
    try {
        urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch {
        res.writeHead(400).end();
        return;
    }
    const file = path.join(ROOT, urlPath);
    // Never outside dist/.
    if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
        res.writeHead(403).end();
        return;
    }
    fs.stat(file, (err, st) => {
        if (!err && st.isFile()) return send(res, 200, file, urlPath);
        if (!err && st.isDirectory() && fs.existsSync(path.join(file, 'index.html'))) {
            return send(res, 200, path.join(file, 'index.html'), urlPath);
        }
        if (/^\/(\.well-known|_expo|assets)\//.test(urlPath)) {
            res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found\n');
            return;
        }
        // A route of the app.
        send(res, 200, path.join(ROOT, 'index.html'), urlPath);
    });
}).listen(PORT, HOST, () => {
    console.log(`Na Terenu web app (${path.relative(process.cwd(), ROOT) || '.'}) on http://${HOST === '0.0.0.0' ? '<this Mac>' : HOST}:${PORT}`);
});
