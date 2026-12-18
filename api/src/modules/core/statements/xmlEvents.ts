import { StatementFileError } from './statementRules';

/**
 * A SMALL, SAFE XML READER for a bank statement (PLAN §5.5 "no external entities, a size limit, never rendered"; task 14):
 * SAX style -- one pass over the text, an event per start tag, end tag and text, NO DOCUMENT TREE is built and nothing in
 * the file is ever obeyed. It REFUSES (117644) a document type declaration and every other markup declaration (`<!DOCTYPE`,
 * `<!ENTITY`, ...): with no DTD there is no external entity to fetch and no entity to expand (no "billion laughs"); and an
 * entity reference other than the five XML predefines it and numeric character references. It refuses a file that is not
 * well formed (117643): a stray '<' or '&', an unclosed or mismatched element, text outside the root, more than 64 levels.
 * The declaration and processing instructions are skipped, comments too; CDATA is text. Names are LOCAL (the namespace
 * prefix dropped): camt.053 is read by element names, whatever its namespace version.
 */

export type XmlEvent =
    | { type: 'open'; name: string; attrs: Record<string, string> }
    | { type: 'close'; name: string }
    | { type: 'text'; text: string };

const MAX_DEPTH = 64;
const PREDEFINED: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: '\'' };

const notWellFormed = (): never => { throw new StatementFileError('117643'); };

/** Text with its references decoded; anything but the predefined and numeric ones is refused. */
export function decodeXmlText(s: string): string {
    if (!s.includes('&')) return s;
    let out = '';
    let i = 0;
    while (i < s.length) {
        const amp = s.indexOf('&', i);
        if (amp < 0) { out += s.slice(i); break; }
        out += s.slice(i, amp);
        const semi = s.indexOf(';', amp);
        if (semi < 0 || semi - amp > 12) notWellFormed();
        const ref = s.slice(amp + 1, semi);
        if (/^#\d{1,7}$/.test(ref) || /^#x[0-9a-fA-F]{1,6}$/.test(ref)) {
            const cp = ref[1] === 'x' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
            if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) notWellFormed();
            out += String.fromCodePoint(cp);
        } else if (Object.prototype.hasOwnProperty.call(PREDEFINED, ref)) {
            out += PREDEFINED[ref];
        } else {
            // an entity the file would have to declare: never expanded, never fetched
            throw new StatementFileError('117644');
        }
        i = semi + 1;
    }
    return out;
}

const local = (qname: string): string => {
    const c = qname.indexOf(':');
    return c >= 0 ? qname.slice(c + 1) : qname;
};

const NAME = /^[A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?/;
const ATTR = /([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/g;

/** The events of a document, in order. Throws StatementFileError (117643 / 117644) on what it refuses. */
export function* xmlEvents(xml: string): Generator<XmlEvent> {
    const n = xml.length;
    const stack: string[] = [];
    let i = xml.charCodeAt(0) === 0xfeff ? 1 : 0;
    let rootDone = false;
    while (i < n) {
        const lt = xml.indexOf('<', i);
        const end = lt < 0 ? n : lt;
        if (end > i) {
            const raw = xml.slice(i, end);
            if (stack.length === 0) {
                if (raw.trim() !== '') notWellFormed();
            } else {
                if (raw.includes('>') && raw.includes(']]>')) notWellFormed();
                yield { type: 'text', text: decodeXmlText(raw) };
            }
        }
        if (lt < 0) break;
        if (xml.startsWith('<!--', lt)) {
            const e = xml.indexOf('-->', lt + 4);
            if (e < 0) notWellFormed();
            i = e + 3;
            continue;
        }
        if (xml.startsWith('<![CDATA[', lt)) {
            if (stack.length === 0) notWellFormed();
            const e = xml.indexOf(']]>', lt + 9);
            if (e < 0) notWellFormed();
            yield { type: 'text', text: xml.slice(lt + 9, e) };
            i = e + 3;
            continue;
        }
        if (xml.startsWith('<!', lt)) {
            // <!DOCTYPE, <!ENTITY, <!ELEMENT ...: a statement has none, and a DTD is how an entity gets in
            throw new StatementFileError('117644');
        }
        if (xml.startsWith('<?', lt)) {
            const e = xml.indexOf('?>', lt + 2);
            if (e < 0) notWellFormed();
            i = e + 2;
            continue;
        }
        if (xml.startsWith('</', lt)) {
            const e = xml.indexOf('>', lt + 2);
            if (e < 0) notWellFormed();
            const name = xml.slice(lt + 2, e).trim();
            if (!NAME.test(name) || stack.pop() !== local(name)) notWellFormed();
            yield { type: 'close', name: local(name) };
            if (stack.length === 0) rootDone = true;
            i = e + 1;
            continue;
        }
        // a start tag: its end is the first '>' outside quotes
        let j = lt + 1;
        let quote = '';
        while (j < n) {
            const c = xml[j];
            if (quote) { if (c === quote) quote = ''; } else if (c === '"' || c === '\'') quote = c;
            else if (c === '>') break;
            else if (c === '<') notWellFormed();
            j++;
        }
        if (j >= n) notWellFormed();
        let body = xml.slice(lt + 1, j);
        const selfClosing = body.endsWith('/');
        if (selfClosing) body = body.slice(0, -1);
        const m = NAME.exec(body);
        if (!m) notWellFormed();
        if (stack.length === 0 && rootDone) notWellFormed();
        const name = local(m![0]);
        const attrs: Record<string, string> = {};
        const rest = body.slice(m![0].length);
        if (rest.trim() !== '') {
            if (!/^\s/.test(rest)) notWellFormed();
            ATTR.lastIndex = 0;
            let consumed = rest;
            for (let a = ATTR.exec(rest); a; a = ATTR.exec(rest)) {
                attrs[local(a[1])] = decodeXmlText(a[2] ?? a[3] ?? '');
                consumed = consumed.replace(a[0], '');
            }
            if (consumed.trim() !== '') notWellFormed();
        }
        yield { type: 'open', name, attrs };
        if (selfClosing) {
            yield { type: 'close', name };
            if (stack.length === 0) rootDone = true;
        } else {
            stack.push(name);
            if (stack.length > MAX_DEPTH) notWellFormed();
        }
        i = j + 1;
    }
    if (stack.length > 0 || !rootDone) notWellFormed();
}
