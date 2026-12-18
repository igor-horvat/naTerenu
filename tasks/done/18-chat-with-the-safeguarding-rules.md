---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 026bdc9b-2adf-4071-9c9a-2399d00cd3eb
---
# 18 · Chat with the safeguarding rules (Svlačionica)

Why: the chat has to be as good as Viber, or the club stays on Viber; and it has to be safe
for children in a way Viber is not (PLAN §4.9). The rules live in the procedures, so no client
can skip them.

Read first:
- `docs/PLAN.md`: §4.0, §4.9 (all ten rules), §5.1 (the messages row), §5.6, §5.7, §6
  (`Conversation`, `ConversationMember`, `Message`, `MessageReport`, `ConcernReport`), §9
  question 12, §10 step 3(e); `api/CLAUDE.md`, `app/CLAUDE.md`.
- `api/docs/reference/` and `~/_mycode/weAndMe/` (read only): the `messages` module
  (`ConversationAccessCheck` as the one membership rule, `MessageInsert` as the one insert),
  its app screens and `~/_mycode/weAndMe/docs/messages-viber-whatsapp.md`. weAndMe hangs conversations on the
  household: here they hang on the club.
- iZgrada (read only): `chat/chatCrypto.ts`.

What to do:

1. **Port weAndMe's messages** (API and app screens): replies, reactions, photos, read
   marks, mute, message polls, delete for me / for everyone, system lines, push and unread
   counts, the socket room per conversation.
2. **Encryption at rest**: every text through task 02's field-encryption helper. No message
   text in any log.
3. **System conversations that follow the roster** (made and kept by the system, never
   left): **Group** (coaches, team managers, players with an account, the guardians of the
   group's minors), **Parents** (optional, per group with minors), **Staff** (per club),
   **Board**. Joining, moving or leaving a group, a new guardian link and an ended one update
   the members in the same call. **Custom** conversations made by staff; **Direct** ones.
   **Helpers are in no conversation.**
4. **The ten safeguarding rules of PLAN §4.9**, each in `ConversationAccessCheck` or the
   create procs, **each with its own jest test** named after the rule: no private chat
   between an adult and a minor except the minor's own guardians; guardians are added
   automatically to any conversation holding their child and an adult who is not their
   guardian, and cannot be removed or leave; under 16 there is no account; direct chats only
   staff ↔ adult, and parent ↔ parent of the same group if the club allows; contact details
   hidden ("Ana, mama Luke"); photos in minors' conversations off unless the club switches
   them on, then the sender sees who has no "internal photos" consent (task 11's function);
   report a message; deleted-for-everyone kept 90 days for the safeguarding contact; no back
   door for the board or our admin; report a concern.
5. **"Poruka igraču i roditeljima"**: what the app offers a coach who wants to write to one
   minor player.
6. **Reports**: a reported message goes to the safeguarding contact and the president, kept
   even if deleted afterwards (`MessageReport`). **The 90-day copy**: opened by the
   safeguarding contact only through a logged request with a reason; removed after 90 days by
   the daily job. **The concern form** in ☰ (`ConcernReport`, text encrypted), with the note
   about the police (192) and the duty to report.
7. **"Poruke"** in both modes, with a filter per club, in the app and its web build.
8. A person under a child-work ban (task 21) will be removed from minors' conversations:
   leave one proc for that task to call.

Checks:
- build, jest (the ten rule tests; the roster sync on join, move, leave, a new and an ended
  guardian link; the body is ciphertext in the database), `npx tsc --noEmit`, `CheckI18nKeys`.
- With the local API and two browsers: the U11 group chat holds the coaches and the
  guardians, not the grandmother; a coach's attempt to open a direct chat with the
  16-year-old is refused and the three-way one is offered; the father added by the club
  appears in the chat; a photo is refused where the club has photos off; a reported and then
  deleted message is still there for the safeguarding contact after the logged request; our
  admin's console shows no text.

Done when:
- the checks pass and both `CLAUDE.md` files have a Chat section that lists the ten rules and
  where each is enforced
- the result lists what was not ported from weAndMe and what the lawyer must confirm

Rules:
- `docs/PLAN.md` is the spec. Where this task and the plan differ, follow the plan and say so in
  the result. Open questions (§9) use the plan's recommendation; a missing outside step (§10)
  never stops the task: build on a sample or a draft and say so.
- "Guardian" means the full level (mama, tata, skrbnik); a helper (baka, djed) can do only what
  PLAN §2.1 lists. Every parent-side procedure goes through `MemberAccessCheck`.
- weAndMe, mojaRunda, iZgrada and naRedu are read-only: copy from them, never change them.
- Write nothing outside `naTerenu/` (also not `_docs/PORTS.txt`). Never overwrite
  `docs/IDEA.md`, `docs/IDEA-v2.md` or `docs/RESEARCH.md`.
- No `git init` and no commits (PLAN §8 decision 6). No deploy, no real e-mail.
- New tables and columns go in the next DB version, by the rules in
  `api/mysql/transform/README.md`. Every new table with a UserID, a person or an address goes
  into `UserDataExportGet` and `AdminUserErase` in the same task.
- Nothing is sent to parents while the club is in `setup`; no request bodies in logs.
- Extend the demo seed (`api/bin/seedDemo.sh`) with this task's data, and add the work to
  `CHANGELOG.md`, `HRCHANGES.md` (Croatian) and, for what I must do by hand, `ORDERTODO.md`.
- User-facing text in hr and en; `CheckI18nKeys` passes.
- pnpm only. Never copy another project's secrets, SES or S3 keys.
- Run no background agents or background commands. Finish everything in the foreground before
  the STATUS line.
- Register, sign up for and buy nothing; contact nobody.
- Keep `api/CLAUDE.md` and `app/CLAUDE.md` short and true: add what the next task needs to know.

## Run 2026-11-13 01:57 · DONE
- session: `026bdc9b-2adf-4071-9c9a-2399d00cd3eb` → VS Code Past Conversations ("task: 18-chat-with-the-safeguarding-rules") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 026bdc9b-2adf-4071-9c9a-2399d00cd3eb`
- log: `tasks/watch.sh 20261112-235409-18-chat-with-the-safeguarding-rules.jsonl`
- time: 7362s · cost: $55.83

I've finished task 18: the club chat (Svlačionica) with the ten safeguarding rules of PLAN §4.9. Every check the task asked for passes, and both CLAUDE.md files now have a Chat section listing the ten rules and where each is enforced.

**What it does**
- **Messages:** weAndMe's chat now runs on the club. It has replies, photos, polls, read marks, mute, delete for me or for everyone, system lines, push, unread counts and a live room per conversation. Reactions were written new, because weAndMe had none. Every text is stored encrypted with task 02's helper, and no text appears in any log.
- **Who is in which conversation:** the Group, Parents, Staff and Board conversations follow the roster through one procedure (`ChatRosterSync`). It runs inside the same call as every roster change: join, move, leave, a new member, a guardian link ended. Staff can make their own conversations, and adults can chat privately where the rules allow. Grandparents and other helpers are in no conversation.
- **The ten rules** are enforced in the database procedures, and each has its own jest test block named after the rule.
- **Safeguarding:**
  - Anyone can report a message, and the report keeps a copy even after the message is deleted.
  - A message deleted for everyone in a conversation with a minor is kept for 90 days. Only the safeguarding contact can open it, after typing a reason, and each opening is logged. A daily job removes it after 90 days.
  - "Prijavi zabrinutost" in the menu is an encrypted concern form with the police number (192) and the duty to report.
- **Where it shows:**
  - The app: "Poruke" in both modes, with a filter per club, on phones and in the web build.
  - A coach's private chat with a minor is refused, and "Poruka igraču i roditeljima" (the coach, the player and the parents) is offered instead.
  - "Klub" mode has a "Zaštita djece" screen for the safeguarding contact and the president.
  - Our admin's console shows counts only, never a text.
- **For task 21:** `ChatRemoveFromMinors` and `ChatExclusionLift` are ready for the child-work ban.

**Checks (all pass)**
- Build and `tsc`; the full jest suite (600 passed). `chat.spec.ts` (40 tests) and the database test `CHAT_DB_SPEC=1 npx jest chat.db` both pass.
- `e2eTask18.sh`: 118/118 through the API.
- `e2eTask18ui.sh`: 15/15 in headless Chrome, a fresh browser per person, covering what you asked to see:
  - the U11 chat has the coaches and guardians, not the grandmother;
  - the coach's private chat with the 16-year-old is refused and the three-way is offered;
  - the father the club added appears;
  - a photo is refused where photos are off;
  - a reported-then-deleted message is still there for the safeguarding contact after the logged request;
  - the console shows our admin no text.
- The earlier e2e runs still pass (tasks 05, 06, 08, 10); so do CheckI18nKeys, CheckErrorCodes, CheckEraseCoverage and CheckS3UrlColumns, and the web, iOS and console builds.

**Main files**
- Database: version 13 (`api/mysql/transform/ver12_to_ver13.sql`, 15 new tables) and 52 procedures in `api/mysql/proc/Chat/`. The roster hook was added to the member, group, role and guardian procedures, and the export and erase procedures cover the new tables.
- API: `api/src/modules/core/chat/`.
- Shared library: `app/src/library/services/chatService.ts`.
- App: `screens/MessagesScreen/`, `ConcernScreen`, `KlubSafeguardingScreen`, `components/ChatLinks.tsx`, `stores/useChatStore.ts`, plus hr/en texts.
- Console: `ChatCountsPanel`.
- Demo data: `demoChat.sql` and `bin/seedDemoChat.js`, now run on the local database: 9 conversations, 21 messages, 1 report, 1 kept copy, 1 concern. Accounts and passwords were not touched.
- Docs: `CHANGELOG.md`, `HRCHANGES.md`, `ORDERTODO.md` §20, and the Chat sections in `api/CLAUDE.md` and `app/CLAUDE.md`.

**Where I chose or deviated (all listed in ORDERTODO §20 for you to confirm)**
- A member with no birth date counts as a minor.
- The parents' conversation is off until the board or one of the group's coaches switches it on.
- Only the sender can delete for everyone, within 24 hours.
- A push shows the sender's name and the first words of the message, as Viber does.
- The app keeps no chat text on the device, so there is no offline chat.
- A 16- or 17-year-old who holds a club role brings their guardians into the staff conversation. That follows rule 2 literally.
- PLAN §4.9 names iZgrada's chat encryption; I used task 02's field-encryption helper, as the task asked. Both are AES-256-GCM.

**Not ported from weAndMe:** message reminders, a group's own photo and emoji, the monthly message quota, and the household.

**For the lawyer** (ORDERTODO §20, point 2):
- the 90-day copy, and whether members must be told about it;
- whether the president may read reported texts;
- how long reports and concerns are kept;
- message text in push previews on a lock screen;
- the wording of the concern form;
- what the account export contains.

**On the server:** run the version-13 transform, `bin/saveProceduresInDB.sh`, then `CALL ChatRosterSyncAll();` once to create every club's conversations.

**To try it:** follow ORDERTODO §20 "Try it". The safeguarding contact in the demo is `tajnik@naterenu.test`.

STATUS: DONE
