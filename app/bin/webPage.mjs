#!/usr/bin/env node
/**
 * Drive ONE page in headless Chrome and report what it shows: a cold load of a route, a form
 * filled and sent. No dependency: Chrome's DevTools protocol over Node's own WebSocket (Node 22+).
 * Written for task 04 (api/bin/e2eTask04.sh uses it for the site's token pages); later tasks
 * can use it for /k/<slug> and /u/<token>.
 *
 *   node bin/webPage.mjs '<steps as JSON>'      -> prints { ok, <name>: <text>, errors: [...] }
 *
 * Steps, run in order (every selector is a CSS selector):
 *   { "goto": "http://localhost:4974/terms" }       a cold load in a NEW browser profile
 *   { "wait": "[data-testid=draft-mark]", "timeout": 8000 }
 *   { "fill": "#inv-name", "value": "Ana" }         types into a React-controlled input
 *   { "check": "#inv-privacy" }                     ticks a checkbox
 *   { "click": "button[type=submit]" }
 *   { "text": "h1", "as": "title" }                 result.title = the element's text (null if absent)
 *   { "eval": "document.title", "as": "docTitle" }  result.docTitle = the expression's value
 *   { "shot": "/tmp/page.png", "width": 390, "height": 844 }   a PNG of the page at that size (a phone by default)
 *   { "ua": "Mozilla/5.0 (iPhone; …" }              the browser introduces itself so from here on (task 06: the get-the-app bar)
 *   { "size": [1280, 800] }                          the window's size from here on (a desktop width)
 *   { "upload": "input[type=file]", "files": ["/abs/file.xml"] }   puts files into a file input (task 14: a statement)
 *   { "network": "offline" }  /  { "network": "online" }           the browser loses / gets back its connection (task 17:
 *                                                                   the attendance outbox); the page's own requests fail
 *
 * Exit 0 when every step ran (a `wait` that times out is exit 1, with result.failed naming it).
 * CHROME=/path/to/chrome overrides the browser; LANG_HEADER=en sets the browser's language.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = [
    process.env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
].filter(Boolean);
const chromePath = CANDIDATES.find((p) => existsSync(p));
if (!chromePath) { console.error('webPage: no Chrome found (set CHROME=/path/to/chrome)'); process.exit(2); }

let steps;
try { steps = JSON.parse(process.argv[2] ?? ''); } catch { console.error('webPage: the first argument must be the steps as JSON'); process.exit(2); }

const profile = mkdtempSync(join(tmpdir(), 'ntweb-'));
const chrome = spawn(chromePath, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--disable-extensions',
    `--lang=${process.env.LANG_HEADER ?? 'hr'}`, `--accept-lang=${process.env.LANG_HEADER ?? 'hr'}`,
    'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });

const cleanup = () => { try { chrome.kill('SIGKILL'); } catch { /* gone */ } try { rmSync(profile, { recursive: true, force: true }); } catch { /* busy */ } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const wsUrl = await new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => reject(new Error('Chrome did not start')), 15000);
    chrome.stderr.on('data', (chunk) => {
        buffer += String(chunk);
        const match = buffer.match(/DevTools listening on (ws:\/\/\S+)/);
        if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    chrome.on('exit', () => reject(new Error('Chrome exited')));
}).catch((e) => { console.error(`webPage: ${e.message}`); cleanup(); process.exit(2); });

const ws = new WebSocket(wsUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });

let nextId = 1;
const pending = new Map();
const errors = [];
ws.onmessage = (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
        errors.push(`exception: ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        errors.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300)}`);
    }
};
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Page.enable', {}, sessionId);
await send('Runtime.enable', {}, sessionId);

const evaluate = async (expression) => {
    const out = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
    if (out.exceptionDetails) throw new Error(out.exceptionDetails.exception?.description ?? out.exceptionDetails.text);
    return out.result.value;
};
const q = (selector) => `document.querySelector(${JSON.stringify(selector)})`;
const waitFor = async (selector, timeout = 8000) => {
    const until = Date.now() + timeout;
    while (Date.now() < until) {
        if (await evaluate(`!!${q(selector)}`).catch(() => false)) return true;
        await sleep(100);
    }
    return false;
};

const result = { ok: true };
try {
    for (const step of steps) {
        if (step.goto) {
            await send('Page.navigate', { url: step.goto }, sessionId);
            await sleep(150);
        } else if (step.wait) {
            if (!(await waitFor(step.wait, step.timeout))) { result.ok = false; result.failed = `wait ${step.wait}`; break; }
        } else if (step.fill) {
            // React tracks the value itself: set it through the element's own setter (an <input>'s, a <textarea>'s or -- task 69 --
            // a <select>'s, by an option's value), then say so: 'input' for a field, 'change' for a select (React reads only that there).
            await evaluate(`(() => { const el = ${q(step.fill)}; if (!el) throw new Error('no ${step.fill}');
                Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, ${JSON.stringify(step.value)});
                el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); })()`);
        } else if (step.check) {
            await evaluate(`(() => { const el = ${q(step.check)}; if (!el) throw new Error('no ${step.check}'); if (!el.checked) el.click(); })()`);
        } else if (step.click) {
            await evaluate(`(() => { const el = ${q(step.click)}; if (!el) throw new Error('no ${step.click}'); el.click(); })()`);
        } else if (step.text) {
            result[step.as ?? step.text] = await evaluate(`(() => { const el = ${q(step.text)}; return el ? el.textContent.trim() : null; })()`);
        } else if (step.shot) {
            await send('Emulation.setDeviceMetricsOverride', { width: step.width ?? 390, height: step.height ?? 844, deviceScaleFactor: 2, mobile: false }, sessionId);
            await sleep(400);
            const { data } = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
            writeFileSync(step.shot, Buffer.from(data, 'base64'));
        } else if (step.ua) {
            await send('Emulation.setUserAgentOverride', { userAgent: step.ua }, sessionId);
        } else if (step.size) {
            await send('Emulation.setDeviceMetricsOverride', { width: step.size[0], height: step.size[1], deviceScaleFactor: 1, mobile: false }, sessionId);
        } else if (step.upload) {
            // DOM.setFileInputFiles fires the input's change event, as a person picking the file would
            await send('DOM.enable', {}, sessionId);
            const { root } = await send('DOM.getDocument', { depth: -1 }, sessionId);
            const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: step.upload }, sessionId);
            if (!nodeId) throw new Error(`no ${step.upload}`);
            await send('DOM.setFileInputFiles', { nodeId, files: step.files ?? [] }, sessionId);
        } else if (step.network) {
            // DevTools' network emulation: offline fails every request of the page (and says so to navigator.onLine)
            await send('Network.enable', {}, sessionId);
            await send('Network.emulateNetworkConditions', { offline: step.network === 'offline', latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, sessionId);
        } else if (step.eval) {
            result[step.as ?? 'eval'] = await evaluate(step.eval);
        }
    }
} catch (e) {
    result.ok = false;
    result.failed = e.message;
}
result.errors = errors;
console.log(JSON.stringify(result));
ws.close();
cleanup();
process.exit(result.ok ? 0 : 1);
