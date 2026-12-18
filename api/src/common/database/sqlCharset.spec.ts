import { describe, expect, it } from '@jest/globals';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

/**
 * NO CHARACTER OUTSIDE utf8mb3 IN THE SCHEMA'S SQL (found 2026-12-18, the first dev deploy). MySQL keeps a stored routine's,
 * a view's and a trigger's definition in utf8mb3, and MySQL 8.4 (the server's) refuses one that holds a 4-byte character --
 * an emoji -- with `ERROR 4089: Definition of stored routine '…' contains an invalid utf8mb3 character string`. Its `mysql`
 * client also SENDS the comments inside a statement, so an emoji in a proc's comment is enough: ConversationMuteSet (🔕) and
 * MessageReactionSet (👍😂) failed there. The Mac's MySQL 8.0.34 client strips comments, so the tests, the rehearsal and
 * naTerenu_code never saw it: this spec reads the files instead (no MySQL needed).
 *
 * Checked: mysql/proc/, mysql/tables/, mysql/transform/ -- everything that defines the schema. NOT mysql/defaultData/: rows may
 * hold any character (the columns are utf8mb4). Write an emoji in words ("thumbs up"); the BMP's characters (č, ć, đ, š, ž, €,
 * ❤, ✓, →) are fine.
 */
const MYSQL_DIR = join(__dirname, '../../../mysql');
const CHECKED = ['proc', 'tables', 'transform'];

function sqlFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return sqlFiles(path);
        return name.endsWith('.sql') ? [path] : [];
    });
}

/** Each 4-byte character of a text (above U+FFFF) with its line. */
export function outsideUtf8mb3(text: string): { line: number; char: string }[] {
    const found: { line: number; char: string }[] = [];
    text.split('\n').forEach((line, i) => {
        for (const ch of line) if ((ch.codePointAt(0) ?? 0) > 0xffff) found.push({ line: i + 1, char: ch });
    });
    return found;
}

describe('the schema SQL holds no character outside utf8mb3 (MySQL 8.4: ERROR 4089)', () => {
    it('the rule finds an emoji and passes Croatian, the euro and the BMP symbols', () => {
        expect(outsideUtf8mb3("-- 🔕 FOR ME\nSELECT 1;")).toEqual([{ line: 1, char: '🔕' }]);
        expect(outsideUtf8mb3('-- A REACTION 👍❤️😂').map((f) => f.char)).toEqual(['👍', '😂']);
        expect(outsideUtf8mb3("-- čćđšž € ❤ ✓ → 'Plaćeno'")).toEqual([]);
    });

    it.each(CHECKED)('mysql/%s/', (sub) => {
        const files = sqlFiles(join(MYSQL_DIR, sub));
        expect(files.length).toBeGreaterThan(0);
        const bad = files.flatMap((path) =>
            outsideUtf8mb3(readFileSync(path, 'utf8')).map((f) => `${relative(MYSQL_DIR, path)}:${f.line} ${f.char}`));
        expect(bad).toEqual([]);
    });
});
