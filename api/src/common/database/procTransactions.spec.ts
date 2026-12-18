import { describe, expect, it } from '@jest/globals';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

/**
 * TASK 33 -- NO PROCEDURE LEAVES ITS TRANSACTION OPEN (myMails' task 03 static spec, which is only read). A proc that says START
 * TRANSACTION and then refuses with `LEAVE MyProc` must ROLLBACK (or COMMIT) first: otherwise its pooled connection goes back to
 * the API's pool inside the open transaction, and the next request on that connection runs in it -- autocommit is off until
 * somebody commits, its writes are invisible to every other connection, a row the refusal read FOR UPDATE stays locked, and
 * the next START TRANSACTION on that connection commits whatever was left half-done. Fees, payments and the books depend on
 * a refusal leaving nothing behind. Two procs did that until task 33 (UserSendVerification and UserVerifyEmailToken, the
 * platform's, from weAndMe -- the same two myMails' task 03 found); procTransactions.db.spec.ts proves both on a real MySQL.
 * This reads every file in mysql/proc/, so a new proc is checked too. Needs no MySQL.
 *
 * The rule, per file with comments stripped: from START TRANSACTION until the COMMIT that ends it, every `LEAVE <the proc's
 * own label>` has a ROLLBACK or COMMIT in its own branch -- before it on its line, or on the lines above it, back to the THEN /
 * ELSE / BEGIN that opened the branch. Na Terenu's refinements of myMails' rule: only the proc's own label counts (`LEAVE
 * myloop` ends a loop, not the proc); a THEN or ELSE inside a CASE expression (`CASE x WHEN 'a' THEN 117104 … ELSE 117546 END`,
 * followed by a value) opens no branch, as no proc uses a CASE statement (`END CASE`; held below); the word "leave" in a value
 * (`_Kind = 'leave'`) is not a LEAVE.
 */
const PROC_DIR = join(__dirname, '../../../mysql/proc');

/** THEN / ELSE that open a branch: at the end of the line, or before a statement. BEGIN always. */
const BRANCH = /\b(?:THEN|ELSE)\b(?=\s*$|\s+(?:SELECT|SET|ROLLBACK|COMMIT|LEAVE|ITERATE|CALL|INSERT|UPDATE|DELETE|REPLACE|IF|DO|SIGNAL|RESIGNAL|RETURN|DROP|CREATE|START|OPEN|CLOSE|FETCH|DECLARE)\b)|\bBEGIN\b/gi;
const CLOSES = /\b(?:ROLLBACK|COMMIT)\b/i;

/** The text after the last branch opener of a line, and whether the line has one. */
function afterBranch(line: string): { tail: string; opens: boolean } {
    let last = -1;
    for (const m of line.matchAll(BRANCH)) last = (m.index ?? 0) + m[0].length;
    return last < 0 ? { tail: line, opens: false } : { tail: line.slice(last), opens: true };
}

export function leavesInsideATransaction(sql: string): number[] {
    const lines = sql.split('\n').map((l) => l.replace(/(^|\s)--(\s.*)?$/, '').replace(/^\s*#.*$/, ''));
    const label = /^\s*(\w+)\s*:\s*BEGIN\b/im.exec(lines.join('\n'))?.[1] ?? 'MyProc';
    const leave = new RegExp(`\\bLEAVE\\s+${label}\\b`, 'i');
    const found: number[] = [];
    let inTransaction = false;
    lines.forEach((line, i) => {
        if (/\bSTART\s+TRANSACTION\b/i.test(line)) inTransaction = true;
        const m = leave.exec(line);
        if (inTransaction && m) {
            let closed = false;
            for (const seg of [line.slice(0, m.index), ...lines.slice(0, i).reverse()]) {
                const { tail, opens } = afterBranch(seg);
                if (CLOSES.test(tail)) { closed = true; break; }
                if (opens) break;
            }
            if (!closed) found.push(i + 1);
        }
        // The COMMIT that ends the transaction (not one inside a refusal's branch, which LEAVEs right after).
        if (inTransaction && /^\s*COMMIT\s*;/i.test(line) && !leave.test(lines.slice(i + 1, i + 3).join(' '))) inTransaction = false;
    });
    return found;
}

describe('no procedure LEAVEs with its transaction open', () => {
    it('the rule catches the old UserSendVerification and passes the refusal that rolls back', () => {
        const old = 'MyProc:BEGIN\nSTART TRANSACTION;\nSELECT 1 INTO x FROM Users;\nIF x = 0\nTHEN\n  SELECT 102701 AS exit_code;\n  LEAVE MyProc;\nEND IF;\nCOMMIT;\nEND';
        expect(leavesInsideATransaction(old)).toEqual([7]);
        expect(leavesInsideATransaction(old.replace('  LEAVE', '  ROLLBACK;\n  LEAVE'))).toEqual([]);
        // the same on one line, both ways
        expect(leavesInsideATransaction('MyProc:BEGIN\nSTART TRANSACTION;\nIF x THEN SELECT 1 AS exit_code; LEAVE MyProc; END IF;\nCOMMIT;\nEND')).toEqual([3]);
        expect(leavesInsideATransaction('MyProc:BEGIN\nSTART TRANSACTION;\nIF x THEN ROLLBACK; SELECT 1 AS exit_code; LEAVE MyProc; END IF;\nCOMMIT;\nEND')).toEqual([]);
        // a LEAVE before the transaction starts, or after it ended, is fine
        expect(leavesInsideATransaction('MyProc:BEGIN\nIF x THEN\n  LEAVE MyProc;\nEND IF;\nSTART TRANSACTION;\nUPDATE t SET a = 1;\nCOMMIT;\nEND')).toEqual([]);
    });

    it('Na Terenu\'s refinements: a loop\'s LEAVE, a CASE expression after the ROLLBACK, "leave" as a value', () => {
        // ClubSlipsSend: the cursor loop is left inside the transaction, the proc is not
        expect(leavesInsideATransaction('MyProc:BEGIN\nSTART TRANSACTION;\nmyloop: LOOP\n  FETCH c INTO x;\n  IF mydone = 1 THEN\n    LEAVE myloop;\n  END IF;\nEND LOOP;\nCOMMIT;\nEND')).toEqual([]);
        // ClubMemberInviteOne: ROLLBACK, then a CASE expression spread over two lines, then the LEAVE
        const invite = "MyProc:BEGIN\nSTART TRANSACTION;\nIF myskip <> '' THEN\n    ROLLBACK;\n    SELECT CASE myskip WHEN 'noEmail' THEN 117104 WHEN 'left' THEN 117541\n"
            + "                       WHEN 'adult' THEN 117544 ELSE 117546 END AS exit_code;\n    LEAVE MyProc;\nEND IF;\nCOMMIT;\nEND";
        expect(leavesInsideATransaction(invite)).toEqual([]);
        expect(leavesInsideATransaction(invite.replace('    ROLLBACK;\n', ''))).toEqual([6]);
        // MemberRequestCreate: "_Kind = 'leave'" right after the COMMIT does not keep the transaction open
        expect(leavesInsideATransaction("MyProc:BEGIN\nSTART TRANSACTION;\nINSERT INTO t VALUES (1);\nCOMMIT;\nSELECT IF(_Kind = 'leave', 1, 0);\nIF x THEN\n  SELECT 1 AS exit_code; LEAVE MyProc;\nEND IF;\nEND")).toEqual([]);
    });

    it('every file in mysql/proc/ (and no proc uses a CASE statement, which the rule reads as an expression)', () => {
        const offenders: string[] = [];
        const caseStatements: string[] = [];
        let withTransaction = 0;
        for (const dir of readdirSync(PROC_DIR).filter((d) => !d.includes('NOT'))) {
            for (const file of readdirSync(join(PROC_DIR, dir)).filter((f) => f.endsWith('.sql'))) {
                const text = readFileSync(join(PROC_DIR, dir, file), 'utf8');
                if (/\bSTART\s+TRANSACTION\b/i.test(text)) withTransaction += 1;
                if (/\bEND\s+CASE\b/i.test(text)) caseStatements.push(`${dir}/${file}`);
                const at = leavesInsideATransaction(text);
                if (at.length) offenders.push(`${dir}/${file}: line ${at.join(', ')}`);
            }
        }
        expect(withTransaction).toBeGreaterThan(100);
        expect(caseStatements).toEqual([]);
        expect(offenders).toEqual([]);
    });
});
