#!/usr/bin/env node
// ---------------------------------------------------------------------------------------------------------------------------
// THE SOCKET'S SIGN-IN, FROM OUTSIDE (task 32; bin/rehearsal.sh R0 and R25 use it). Speaks Socket.IO v4 by hand over Node's
// own WebSocket (Node >= 22: no client package needed): opens the Engine.IO connection, asks for the /realtime namespace
// the way the apps do, and prints ONE word:
//   accepted  the namespace connected and the server kept it for WAIT ms (default 1500)
//   refused   the server dropped it (a DISCONNECT packet, an error packet or the connection closed)
//   error     no answer at all (the API is not there)
//
//   node bin/socketCheck.js <api base, e.g. http://localhost:5190> auth  <token>   # auth: { token }  (what the apps send)
//   node bin/socketCheck.js <api base>                              query <token>   # ?token=<token> in the URL (must be refused)
//   node bin/socketCheck.js <api base>                              none            # no token at all
//
// The token is passed as an argument and never printed.
// ---------------------------------------------------------------------------------------------------------------------------
'use strict';

const [base, mode, token] = process.argv.slice(2);
const WAIT = Number(process.env.WAIT || 1500);
if (!base || !['auth', 'query', 'none'].includes(mode) || (mode !== 'none' && !token)) {
    console.error('usage: node bin/socketCheck.js <api base> auth|query|none [token]');
    process.exit(2);
}
if (typeof WebSocket !== 'function') { console.error('Node >= 22 is needed (a global WebSocket)'); process.exit(2); }

const url = new URL('/socket.io/', base.replace(/^http/, 'ws'));
url.searchParams.set('EIO', '4');
url.searchParams.set('transport', 'websocket');
if (mode === 'query') url.searchParams.set('token', token);

let settled = false;
let timer = null;
const done = (word) => {
    if (settled) return;
    settled = true;
    if (timer) clearTimeout(timer);
    console.log(word);
    try { ws.close(); } catch { /* closing anyway */ }
    setTimeout(() => process.exit(0), 50);
};

const ws = new WebSocket(url);
ws.addEventListener('message', (ev) => {
    const msg = String(ev.data);
    if (msg.startsWith('0')) {                         // Engine.IO OPEN: now the namespace, with or without the auth payload
        ws.send(mode === 'auth' ? `40/realtime,${JSON.stringify({ token })}` : '40/realtime,');
    } else if (msg === '2') {                          // ping
        ws.send('3');
    } else if (msg.startsWith('40/realtime')) {        // CONNECT acknowledged: the gateway may still drop it (handleConnection)
        timer = setTimeout(() => done('accepted'), WAIT);
    } else if (msg.startsWith('41/realtime') || msg.startsWith('44/realtime')) {
        done('refused');                               // DISCONNECT, or CONNECT_ERROR
    }
});
ws.addEventListener('close', () => done('refused'));
ws.addEventListener('error', () => done(settled ? 'refused' : 'error'));
setTimeout(() => done('error'), WAIT + 8000);
