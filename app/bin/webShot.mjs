// Screenshot of Na Terenu's app in a browser (its web build, react-native-web) at iPhone size, with taps, through
// headless Chrome's DevTools protocol. For a LOOK at a screen on a Mac without the iOS Simulator (Xcode 27 has none):
// a picture, not a check. Node 22 (fetch + WebSocket built in), no packages. weAndMe's app/bin/webShot.mjs (its task
// 35, from myTasks'), ported in task 35 (2026-11-20): Na Terenu's port, Croatian first, the same Chrome lookup as
// bin/webPage.mjs. How it sits next to the e2eTaskNNui.sh scripts, and how to run it on a throwaway MySQL (never
// naTerenu_code): app/CLAUDE.md, "Looking at a screen: bin/webShot.mjs".
//
//   node bin/webShot.mjs <out.png> [theme] [tap text ...]
//     theme: 0 system, 1 dark, 2 light (default 2). Sets the stored ThemeID and Chrome's
//            prefers-color-scheme; once signed in, the account's own Theme setting wins, so a
//            shot account keeps Postavke › Tema on Sustav (a new account has it).
//     tap:   the exact text of something to press, in order (e.g. "Prijava", "Postavke"),
//            or the placeholder of a field, which focuses it;
//            @label presses what has that accessibilityLabel;
//            +text types into what has the focus (e.g. "+mama.horvat@naterenu.test");
//            ~ms waits (e.g. ~3000);
//            ^px turns the mouse wheel in the middle of the screen (^-600 scrolls up 600 px, ^600 down);
//            =@label:dy drags what has that label (or =text:dy) by dy px, in small steps;
//            >dx swipes from the screen's left edge dx px to the right (the swipe back: ">250")
//   A confirm() / alert() is accepted and its text printed. appAlert's questions are the app's own dialog on the web
//   (components/AppDialogHost): tap their buttons by their text.
//   env: SHOT_URL (default http://localhost:8095/, `npm run web`; the built preview is http://localhost:4975/),
//        SHOT_H (viewport height, default 852), SHOT_W (viewport width, default 393 = an iPhone; above 600 a desktop
//        browser window at 1x, as the web app in a wide window: task 39), SHOT_WAIT (ms to wait for the first screen, default 120000:
//        Metro's first bundle is slow), SHOT_LANG (the browser's language, default hr: the app starts in it),
//        CHROME (the browser, as bin/webPage.mjs)
//
// The web build must be served first, and the API it calls (5190) answer for anything past the first screen.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [out, theme = '2', ...taps] = process.argv.slice(2);
if (!out || !['0', '1', '2'].includes(theme)) {
    console.error('usage: node bin/webShot.mjs <out.png> [theme 0|1|2] [tap text ...]');
    process.exit(2);
}
const URL_ = process.env.SHOT_URL || 'http://localhost:8095/';
const HEIGHT = Number(process.env.SHOT_H || 852);
const WIDTH = Number(process.env.SHOT_W || 393);
const WIDE = WIDTH > 600;
const FIRST_WAIT = Number(process.env.SHOT_WAIT || 120000);
const LANG = process.env.SHOT_LANG || 'hr';
const CHROME = [
    process.env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
].filter(Boolean).find((p) => existsSync(p));
if (!CHROME) { console.error('webShot: no Chrome found (set CHROME=/path/to/chrome)'); process.exit(2); }
const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), 'webshot-'));
// The app picks its first language from navigator.languages (utils/deviceLanguage.ts): --lang / --accept-lang set it.
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    `--lang=${LANG}`, `--accept-lang=${LANG}`,
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Chrome may still write to its profile for a moment after SIGTERM: retry the delete, never fail on it.
let ending = false;
const done = (code) => {
    if (ending) return;
    ending = true;
    chrome.kill('SIGTERM');
    setTimeout(() => {
        try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { console.error(`left ${profile}`); }
        process.exit(code);
    }, 300);
};
// Whatever goes wrong, Chrome goes too: an error, Ctrl+C, or a page that never answers.
const fail = (msg) => { console.error(msg); done(1); };
process.on('uncaughtException', (e) => fail(`webShot: ${e?.message ?? e}`));
process.on('unhandledRejection', (e) => fail(`webShot: ${e?.message ?? e}`));
process.on('SIGINT', () => fail('webShot: stopped'));
process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch { /* gone */ } });
setTimeout(() => fail('webShot: no screenshot after 5 minutes'), 300000).unref();

let targets;
for (let i = 0; i < 50 && !targets; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(200); }
}
if (!targets) { fail('Chrome did not start'); await new Promise(() => {}); }
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const pending = new Map();
ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === 'Page.javascriptDialogOpening') {
        console.log(`${m.params.type}: ${m.params.message.replace(/\n+/g, ' | ')} -> accepted`);
        ws.send(JSON.stringify({ id: ++id, method: 'Page.handleJavaScriptDialog', params: { accept: true } }));
    }
});
const send = (method, params = {}) => new Promise((r) => {
    const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params }));
});
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
/** Until the app has drawn something (the first bundle from Metro takes a while). */
const waitForApp = async (ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(500)) {
        if (await evaluate(`(document.getElementById('root')?.innerText ?? '').trim().length > 0`)) return;
    }
    fail(`nothing drawn at ${URL_} after ${ms / 1000} s: is \`npm run web\` (8095) running, or the preview (4975, SHOT_URL)?`);
    await new Promise(() => {});
};

await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: WIDE ? 1 : 2, mobile: !WIDE });
// ThemeID 0 (System) follows this; 1 / 2 say it outright.
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme === '1' ? 'dark' : 'light' }] });
await send('Page.enable');
await send('Page.navigate', { url: URL_ });
await waitForApp(FIRST_WAIT);
// useUserSettingsStore persists to localStorage on the web ('user-settings', zustand's { state, version }).
await evaluate(`(() => { const k = 'user-settings'; let v; try { v = JSON.parse(localStorage.getItem(k)); } catch { v = null; }
    if (!v || typeof v !== 'object' || !v.state) v = { state: {}, version: 0 };
    v.state.ThemeID = ${Number(theme)}; localStorage.setItem(k, JSON.stringify(v)); })()`);
await send('Page.reload');
await sleep(500);
await waitForApp(30000);
await sleep(2500);

// A real mouse press: react-native-web ignores a scripted element.click().
for (const text of taps) {
    if (text.startsWith('~')) { await sleep(Number(text.slice(1))); continue; }
    if (text.startsWith('+')) { await send('Input.insertText', { text: text.slice(1) }); await sleep(300); continue; }
    if (text.startsWith('^')) {
        await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: WIDTH / 2, y: HEIGHT / 2, deltaX: 0, deltaY: Number(text.slice(1)) });
        await sleep(800);
        continue;
    }
    if (/^>\d+$/.test(text)) {
        // the swipe back: press 8 px from the left edge half way down, move right in steps, let go
        const [x, y, dx] = [8, Math.round(HEIGHT / 2), Number(text.slice(1))];
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
        for (let i = 1; i <= 12; i++) {
            await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + (dx * i) / 12, y, button: 'left', buttons: 1 });
            await sleep(30);
        }
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + dx, y, button: 'left', buttons: 0, clickCount: 1 });
        await sleep(1200);
        continue;
    }
    let dragBy = null;
    let what = text;
    if (text.startsWith('=')) {
        const m = /^=(.*):(-?\d+)$/.exec(text);
        if (!m) { console.error(`not a drag: ${text}`); continue; }
        [what, dragBy] = [m[1], Number(m[2])];
    }
    // The last match in the document is the one on top (a pushed screen is drawn after the one under it).
    const p = await evaluate(`(() => { const want = ${JSON.stringify(what.startsWith('@') ? what.slice(1) : what)};
        const el = ${what.startsWith('@')}
            ? [...document.querySelectorAll('[aria-label]')].reverse().find((d) => d.getAttribute('aria-label') === want)
            : [...document.querySelectorAll('div, span')].reverse().find((d) => d.textContent === want && d.children.length === 0)
              ?? [...document.querySelectorAll('input, textarea')].reverse().find((d) => d.getAttribute('placeholder') === want);
        if (!el) return null; const b = el.getBoundingClientRect();
        return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
    if (!p) { console.error(`not on screen: ${what}`); continue; }
    if (dragBy !== null) {
        // press, move in steps (a pan responder wants several moves), let go
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', buttons: 1, clickCount: 1 });
        for (let i = 1; i <= 12; i++) {
            await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y + (dragBy * i) / 12, button: 'left', buttons: 1 });
            await sleep(30);
        }
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y + dragBy, button: 'left', buttons: 0, clickCount: 1 });
        await sleep(1000);
        continue;
    }
    for (const type of ['mousePressed', 'mouseReleased']) {
        await send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 });
    }
    await sleep(1500);
}

const shot = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
console.log(`wrote ${out}`);
ws.close();
done(0);
