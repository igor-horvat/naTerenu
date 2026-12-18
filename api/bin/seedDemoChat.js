#!/usr/bin/env node
// ---------------------------------------------------------------------------
// The MESSAGES of the demo club's chat (task 18), as SQL on stdout -- called by bin/seedDemo.sh after
// mysql/defaultData/demoChat.sql made the conversations, and piped into the LOCAL database. A message's text is stored only
// ENCRYPTED with the API's key (FIELD_ENCRYPTION_KEY in .env; PLAN §5.7), for its conversation ('chat:<ConversationID>'), so
// plain SQL cannot seed one: this script uses THE API'S OWN HELPER (dist/common/crypto/fieldCrypto.js -- `npm run build`
// first) and writes only ciphertext. The procedures it calls are the real ones (MessageInsert, MessagePollCreate,
// MessagePollVote, MessageReactionSet, MessageReportCreate, MessageDelete, ConcernReportCreate).
//
//   node bin/seedDemoChat.js <ClubID> u11=<id> u11p=<id> u13=<id> staff=<id> board=<id> player=<id> turnir=<id> direct=<id>
//
// What it writes (all MADE UP): a week of the U11, U11-parents, U13, staff and board conversations; the three-way of the U13
// coach with Dino and his mother; "Turnir Poreč"; a private chat of the U11 coach with Luka's mother; reactions; a poll with
// votes; Ivan Horvat's message REPORTED by Petra Kovač (rule 7); Marko Kovač's message with a phone number DELETED FOR
// EVERYONE -- kept 90 days for the safeguarding contact (rule 8); Sanja Babić's CONCERN (rule 10).
// ---------------------------------------------------------------------------
const fs = require('fs');
const path = require('path');

const home = path.resolve(__dirname, '..');
const clubID = Number(process.argv[2]);
const conv = {};
for (const a of process.argv.slice(3)) {
    const [k, v] = a.split('=');
    if (k && Number(v) > 0) conv[k] = Number(v);
}
const NEED = ['u11', 'u11p', 'u13', 'staff', 'board', 'player', 'turnir', 'direct'];
if (!Number.isInteger(clubID) || clubID < 1 || NEED.some((k) => !conv[k])) {
    console.error(`usage: node bin/seedDemoChat.js <ClubID> ${NEED.map((k) => `${k}=<ConversationID>`).join(' ')}`);
    process.exit(2);
}
const envFile = path.join(home, '.env');
if (fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
        const m = /^\s*(FIELD_ENCRYPTION_KEY|FIELD_ENCRYPTION_KEY_ID|FIELD_ENCRYPTION_KEYS_OLD|FIELD_HASH_KEY)=(.*)$/.exec(line);
        if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
}
// The helpers from dist/ (`npm run build` first), or with SEED_FROM_SRC=1 from src/ through ts-node (task 33: the throwaway
// MySQL of `pnpm test` seeds the demo with no build, from the code the specs run).
const code = process.env.SEED_FROM_SRC === '1' ? (require('ts-node').register({ transpileOnly: true }), 'src') : 'dist';
let crypto; let rules;
try {
    crypto = require(path.join(home, code, 'common/crypto/fieldCrypto'));
    rules = require(path.join(home, code, 'modules/core/chat/chatRules'));
} catch (err) {
    if (code === 'src') { console.error(`seedDemoChat: src/ did not load through ts-node: ${err && err.message}`); process.exit(3); }
    console.error('seedDemoChat: the API is not built (dist/ is missing): run `npm run build`, then bin/seedDemo.sh again.');
    process.exit(3);
}
const keys = crypto.loadFieldKeys();
if (!crypto.fieldKeysReady(keys)) {
    console.error('seedDemoChat: no FIELD_ENCRYPTION_KEY in .env (bin/ensureSecrets.sh makes one): the chat is left without messages.');
    process.exit(4);
}
const q = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
const seal = (c, text) => q(crypto.encryptField(keys, rules.chatContext(c), text));
const user = (email) => `(SELECT UserID FROM Users WHERE Email = ${q(`${email}@naterenu.test`)})`;
const U = {
    t1: user('trener1'), t2: user('trener2'), dino: user('dino.maric'), ana: user('mama.horvat'), petra: user('mama.kovac'),
    sanja: user('mama.babic'), ivana: user('mama.maric'), zoran: user('predsjednik'), tanja: user('tajnik'), ivan: user('tata.horvat'),
    marko: user('tata.kovac'), blazenka: user('blagajnik'),
};
const out = [];
let n = 0;
/** A message through the one insert, its time moved back `minutesAgo`; @m<n> holds its id. */
const msg = (c, who, text, minutesAgo, replyTo = null) => {
    n += 1;
    out.push(`CALL MessageInsert(${c}, ${clubID}, ${U[who]}, 'text', ${seal(c, text)}, ${replyTo ? `@m${replyTo}` : 'NULL'}, @m${n});`);
    out.push(`UPDATE Messages SET SentAt = NOW() - INTERVAL ${minutesAgo} MINUTE WHERE MessageID = @m${n};`);
    return n;
};
const react = (m, who, emoji) => out.push(`CALL MessageReactionSet(@m${m}, ${U[who]}, ${q(emoji)});`);

// U11: the coach, the guardians of Luka and Ema (not the grandmother)
const a = msg(conv.u11, 't1', 'Dobar dan svima! Trening u srijedu je u 17:00 na glavnom terenu, okupljanje u 16:45.', 4300);
react(a, 'ana', '👍'); react(a, 'petra', '👍'); react(a, 'ivan', '⚽');
msg(conv.u11, 'ana', 'Hvala! Luka dolazi.', 4290, a);
msg(conv.u11, 'petra', 'Ema je malo prehlađena, javit ću do utorka dolazi li.', 4250);
// a poll: the question and the options sealed for the conversation
out.push(`CALL MessagePollCreate(${conv.u11}, ${U.t2}, ${seal(conv.u11, 'Tko ide na turnir u Poreč 6. 12.?')}, ${q(JSON.stringify(['Da', 'Ne', 'Još ne znam'].map((o) => crypto.encryptField(keys, rules.chatContext(conv.u11), o))))}, 0, NULL);`);
out.push(`SET @poll = (SELECT pl.PollID FROM MessagePolls pl INNER JOIN Messages m ON m.MessageID = pl.MessageID WHERE m.ConversationID = ${conv.u11} ORDER BY pl.PollID DESC LIMIT 1);`);
out.push(`UPDATE Messages m INNER JOIN MessagePolls pl ON pl.MessageID = m.MessageID SET m.SentAt = NOW() - INTERVAL 2900 MINUTE WHERE pl.PollID = @poll;`);
const vote = (who, idx) => out.push(`CALL MessagePollVote(@poll, ${U[who]}, JSON_ARRAY((SELECT OptionID FROM MessagePollOptions WHERE PollID = @poll AND SortOrder = ${idx})));`);
vote('ana', 0); vote('ivan', 0); vote('petra', 2);
const rep = msg(conv.u11, 'ivan', 'Treći put ovaj mjesec trening kasni, ovo je sramota za klub.', 1500);
out.push(`CALL MessageReportCreate(@m${rep}, ${U.petra}, 'inappropriate', NULL);`);
const del = msg(conv.u11, 'marko', 'Može li netko povesti Emu u srijedu? Zovite me na 091 000 0000.', 600);
// deleted for everyone by its sender: a conversation with minors -> the copy is kept 90 days (rule 8)
out.push(`CALL MessageDelete(@m${del}, ${U.marko}, 1);`);
msg(conv.u11, 't1', 'Podsjetnik: ponesite bočice s vodom, najavljena je vrućina.', 120);

// U11 parents (switched on by the coach)
const p1 = msg(conv.u11p, 'ana', 'Roditelji, tko može voziti u subotu na utakmicu?', 2000);
msg(conv.u11p, 'petra', 'Ja mogu povesti dvoje djece.', 1980, p1);
react(p1, 'marko', '🙏');

// U13: the coach, Dino (16, his own account), the guardians of the minors
const u1 = msg(conv.u13, 't2', 'U13: subota utakmica protiv NK Uzorak, polazak u 9:00 ispred kluba.', 3000);
msg(conv.u13, 'dino', 'Dolazim!', 2990);
msg(conv.u13, 'ivana', 'Dino nosi i dresove za pranje 🙂', 2900);
react(u1, 'sanja', '👍');

// staff and board
msg(conv.staff, 'zoran', 'Sastanak stožera u ponedjeljak u 19:00 u klubu.', 5000);
msg(conv.staff, 't1', 'Može, dolazim.', 4980);
msg(conv.board, 'blazenka', 'Izvadak za listopad je uvezen: svi su platili osim troje.', 1700);
msg(conv.board, 'tanja', 'Hvala! Popis članova za savez šaljem do petka.', 1650);

// "Poruka igraču i roditeljima": the U13 coach, Dino, his mother
msg(conv.player, 't2', 'Dino, za turnir trebamo kopiju liječničkog do petka.', 900);
msg(conv.player, 'ivana', 'Donijet ćemo u četvrtak, hvala na podsjetniku.', 880);

// "Turnir Poreč" (made by the U13 coach): Dino, Tomislav, Dino's mother by rule 2
msg(conv.turnir, 't2', 'Popis za Poreč: putujemo kombijem u 7:00 ispred kluba.', 700);

// staff <-> a parent, privately
const d1 = msg(conv.direct, 't1', 'Gospođo Horvat, Luka je odlično odigrao u subotu!', 400);
msg(conv.direct, 'ana', 'Hvala, bit će sretan kad mu kažem.', 390, d1);

// rule 10: a concern from ☰, to the safeguarding contact (encrypted for the club)
out.push(`CALL ConcernReportCreate(${U.sanja}, ${clubID}, ${q(crypto.encryptField(keys, rules.concernContext(clubID), 'Nika se požalila da je stariji dečki u svlačionici zadirkuju. Molim da se provjeri.'))});`);

// everybody has read up to their own last look (an hour ago); the last messages stay unread for the parents
out.push(`UPDATE Conversations c SET c.LastMessageAt = (SELECT MAX(m.SentAt) FROM Messages m WHERE m.ConversationID = c.ConversationID) WHERE c.ClubID = ${clubID};`);
process.stdout.write(`${out.join('\n')}\n`);
