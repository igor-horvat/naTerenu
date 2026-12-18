import { createHash } from 'crypto';

import { categoryLabel } from '../memberRules';
import { type ImportField, contactRelationOf, normHeader } from './importColumns';
import {
    groupKey, isAdultOn, nameKey, parseCategory, parseDay, parseEmail, parseImportPhone, parseMemberNo, parseOib, parseSex, splitAddress,
    splitFullName, splitGroups,
} from './importValues';

/**
 * THE DRY RUN (PLAN §4.1 step 3; task 09) -- the one place the import's rules live. The dry run shows what this says,
 * and "apply" runs it AGAIN on the kept file against the members as they are then, and hands its `write` rows to the
 * proc (the console never sends rows). Pure: no database, no key -- the OIB's keyed hash comes in as a function.
 *
 * Per row:
 *   new        nobody like that in the club
 *   changed    an existing member, and a MAPPED cell that is NOT EMPTY differs (which fields, old -> new). An empty
 *              cell keeps what the club has: an import never clears anything. Never the member number.
 *   duplicate  an existing member with nothing to change (`of: member`), or the same person as an earlier row of the
 *              file (`of: row`)
 *   wrong      refused, with the reasons: no name, the OIB's check digit, an impossible date, a group that does not
 *              exist, a member number that is taken, joined before birth, a former member, several members it could be
 *   skipped    the secretary ticked it off
 * WHO IS THE SAME PERSON: by the OIB's keyed hash; else by the name (folded, word order ignored) and the date of
 * birth -- equal, or missing on one side when that leaves exactly one candidate. Two different OIBs are two people.
 * Warnings never refuse a row (missing data blocks nothing): the value is left out and the row goes in.
 */

export interface ExistingContact { ContactID: number; Name: string; Relation: string; Email: string; Phone: string; IsPayer: number }
export interface ExistingMember {
    MemberID: number; MemberNo: number; Name: string; Surname: string; OibHash: string | null; BirthDate: string | null; Sex: string;
    Address: string; PostalCode: string; City: string; JoinedDate: string | null; Category: string; Note: string; LeftDate: string | null;
    GroupIDs: number[]; Contacts: ExistingContact[];
}
export interface ExistingGroup { GroupID: number; Name: string }

export interface Issue { field: ImportField | 'row'; key: string; value?: string; row?: number; memberNo?: number }
export interface Change { field: string; old: string; new: string }
export interface ContactWrite { id: number; Name: string; Relation: string; Email: string; Phone: string; IsPayer: 0 | 1 }
/** What the proc gets for one row. For a changed row only the fields to set are present. `Oib` is plain HERE ONLY: the controller encrypts it. */
export interface RowWrite {
    r: number; k: 'n' | 'c'; id: number; no: number;
    Name?: string; Surname?: string; Oib?: string; BirthDate?: string; Sex?: string; Address?: string; PostalCode?: string; City?: string;
    JoinedDate?: string; Category?: string; Note?: string; g?: number[]; c?: ContactWrite[];
}
export type RowStatus = 'new' | 'changed' | 'duplicate' | 'wrong' | 'skipped';
export interface CheckedRow {
    /** As the file numbers it: the header is row 1. */
    row: number;
    status: RowStatus;
    MemberNo: number | null; Name: string; Surname: string; BirthDate: string | null;
    MemberID: number | null;
    changes: Change[];
    errors: Issue[];
    warnings: Issue[];
    of?: { kind: 'member' | 'row'; memberNo?: number; row?: number };
    write?: RowWrite;
}
export interface CheckCounts { Rows: number; New: number; Changed: number; Duplicate: number; Wrong: number; Skipped: number; Warnings: number }
export interface CheckResult {
    rows: CheckedRow[];
    counts: CheckCounts;
    missingGroups: Array<{ Name: string; Rows: number }>;
    fingerprint: string;
}
export interface CheckInput {
    headers: readonly string[];
    rows: readonly (readonly string[])[];
    mapping: ReadonlyArray<ImportField | null>;
    members: readonly ExistingMember[];
    groups: readonly ExistingGroup[];
    /** The keyed hash of an OIB in this club's scope (FieldCryptoService.oibHash). */
    oibHash: (oib: string) => string;
    /** 'YYYY-MM-DD' in Zagreb. */
    today: string;
    skip?: ReadonlySet<number>;
}

/** The name a contact gets when the file has a parent's e-mail or phone and no name. */
export const CONTACT_PLACEHOLDER = 'Roditelj';
const MAX_CONTACTS = 6;

/** A stored phone as the file's are read (E.164), for comparing: "091 234 5678" is "+385912345678". */
const e164 = (p: string): string => parseImportPhone(p) || p.replace(/[^\d+]/g, '');
const contactText = (c: { Name: string; Email: string; Phone: string }): string => [c.Name, c.Email, c.Phone].filter(Boolean).join(', ');

/**
 * A second look at a GUESSED "kategorija": in a sports club's list that word often heads the age group (U11), not the
 * statute's membership category. When no value of the column is a category word and no other column is the group,
 * the guess becomes Group. A remembered or hand-set mapping is never touched (`guessed` says which columns were guessed).
 */
export function refineMapping(
    mapping: ReadonlyArray<ImportField | null>, rows: readonly (readonly string[])[], guessed: readonly boolean[],
): Array<ImportField | null> {
    const out = [...mapping];
    const col = out.indexOf('Category');
    if (col < 0 || !guessed[col] || out.includes('Group')) return out;
    const values = rows.map((r) => r[col] ?? '').filter((v) => v.trim() !== '').slice(0, 200);
    if (values.length > 0 && values.every((v) => parseCategory(v) === undefined)) out[col] = 'Group';
    return out;
}

export function checkRows(input: CheckInput): CheckResult {
    const { headers, mapping, members, groups, today } = input;
    const colOf = (f: ImportField): number => mapping.indexOf(f);
    const has = (f: ImportField): boolean => colOf(f) >= 0;
    const thisYear = Number(today.slice(0, 4));

    const byHash = new Map<string, ExistingMember>();
    const byName = new Map<string, ExistingMember[]>();
    const takenNo = new Set<number>();
    for (const m of members) {
        if (m.OibHash) byHash.set(m.OibHash, m);
        const k = nameKey(m.Name, m.Surname);
        byName.set(k, [...(byName.get(k) ?? []), m]);
        takenNo.add(m.MemberNo);
    }
    const groupByKey = new Map<string, ExistingGroup>();
    for (const g of groups) groupByKey.set(groupKey(g.Name), g);
    const groupName = (id: number): string => groups.find((g) => g.GroupID === id)?.Name ?? `#${String(id)}`;

    const seenOib = new Map<string, number>();
    const seenName = new Map<string, Array<{ row: number; hash: string | null }>>();
    const seenMember = new Map<number, number>();
    const seenNo = new Map<number, number>();
    const missing = new Map<string, { Name: string; Rows: number }>();

    // Who a contact slot is about, from its columns' headers.
    const slotRelation = (fields: ImportField[]): string | null => {
        for (const f of fields) {
            const rel = has(f) ? contactRelationOf(headers[colOf(f)]) : null;
            if (rel) return rel;
        }
        return null;
    };
    const slots: Array<{ name: ImportField; email: ImportField; phone: ImportField; relation: string | null }> = [
        { name: 'ContactName', email: 'ContactEmail', phone: 'ContactPhone', relation: slotRelation(['ContactName', 'ContactEmail', 'ContactPhone']) },
        { name: 'Contact2Name', email: 'Contact2Email', phone: 'Contact2Phone', relation: slotRelation(['Contact2Name', 'Contact2Email', 'Contact2Phone']) },
    ];
    const splitAddr = has('Address') && !has('PostalCode') && !has('City');

    const out: CheckedRow[] = input.rows.map((cells, index) => {
        const rowNo = index + 2;
        const get = (f: ImportField): string => (has(f) ? (cells[colOf(f)] ?? '').trim() : '');
        const errors: Issue[] = [];
        const warnings: Issue[] = [];

        // ---- the cells into values
        const merged = has('FullName') || has('SurnameName');
        let name = get('Name').replace(/\s+/g, ' ');
        let surname = get('Surname').replace(/\s+/g, ' ');
        if (merged) ({ name, surname } = splitFullName(get(has('FullName') ? 'FullName' : 'SurnameName'), has('SurnameName')));
        const base: CheckedRow = { row: rowNo, status: 'wrong', MemberNo: null, Name: name, Surname: surname, BirthDate: null, MemberID: null, changes: [], errors, warnings };
        if (input.skip?.has(rowNo)) return { ...base, status: 'skipped' };
        if (name === '') errors.push({ field: merged ? (has('FullName') ? 'FullName' : 'SurnameName') : 'Name', key: 'noName' });
        else if (name.length > 50 || surname.length > 50) errors.push({ field: 'Name', key: 'nameTooLong' });

        const oibRead = parseOib(get('Oib'));
        const oib = oibRead && 'oib' in oibRead ? oibRead.oib : null;
        if (oibRead && 'bad' in oibRead) errors.push({ field: 'Oib', key: 'oibBad', value: get('Oib') });
        const hash = oib ? input.oibHash(oib) : null;

        const day = (f: 'BirthDate' | 'JoinedDate'): string | null => {
            const d = parseDay(get(f), thisYear);
            if (!d) return null;
            const which = f === 'BirthDate' ? 'birth' : 'joined';
            if ('bad' in d) { errors.push({ field: f, key: `${which}Bad`, value: get(f) }); return null; }
            if ('yearOnly' in d) { warnings.push({ field: f, key: `${which}YearOnly`, value: get(f) }); return null; }
            if (d.day > today) { errors.push({ field: f, key: `${which}Future`, value: get(f) }); return null; }
            return d.day;
        };
        const birth = day('BirthDate');
        const joined = day('JoinedDate');
        base.BirthDate = birth;

        const sexRead = parseSex(get('Sex'));
        if (sexRead === undefined) warnings.push({ field: 'Sex', key: 'sexUnknown', value: get('Sex') });
        const sex = sexRead ?? '';
        const catRead = parseCategory(get('Category'));
        if (catRead === undefined) warnings.push({ field: 'Category', key: 'categoryUnknown', value: get('Category') });
        const category = catRead ?? '';

        const noRead = parseMemberNo(get('MemberNo'));
        if (noRead === undefined) warnings.push({ field: 'MemberNo', key: 'memberNoBad', value: get('MemberNo') });
        const memberNo = noRead ?? 0;
        base.MemberNo = memberNo || null;

        let address = get('Address').replace(/\s+/g, ' ');
        let postalCode = get('PostalCode');
        let city = get('City').replace(/\s+/g, ' ');
        if (splitAddr && address) ({ address, postalCode, city } = splitAddress(address));
        const cut = (v: string, max: number, f: ImportField): string => {
            if (v.length <= max) return v;
            warnings.push({ field: f, key: 'truncated' });
            return v.slice(0, max);
        };
        address = cut(address, 200, 'Address'); postalCode = cut(postalCode, 10, 'PostalCode'); city = cut(city, 80, 'City');
        const note = cut(get('Note'), 1000, 'Note');

        const groupIDs: number[] = [];
        for (const g of splitGroups(get('Group'))) {
            const found = groupByKey.get(groupKey(g));
            if (found) { if (!groupIDs.includes(found.GroupID)) groupIDs.push(found.GroupID); continue; }
            errors.push({ field: 'Group', key: 'groupMissing', value: g });
            const k = groupKey(g);
            missing.set(k, { Name: missing.get(k)?.Name ?? g, Rows: (missing.get(k)?.Rows ?? 0) + 1 });
        }
        groupIDs.sort((a, b) => a - b);

        const adult = isAdultOn(birth, today);
        const fileContacts: Array<{ Name: string; named: boolean; Relation: string; hinted: boolean; Email: string; Phone: string }> = [];
        for (const s of slots) {
            const cName = cut(get(s.name).replace(/\s+/g, ' '), 100, s.name);
            const mail = parseEmail(get(s.email));
            if (mail === undefined) warnings.push({ field: s.email, key: 'emailBad', value: get(s.email) });
            const phone = parseImportPhone(get(s.phone));
            if (phone === undefined) warnings.push({ field: s.phone, key: 'phoneBad', value: get(s.phone) });
            if (!cName && !mail && !phone) continue;
            // No name and nobody named by the header: an adult member's own contact, otherwise "a parent".
            const self = !cName && !s.relation && adult;
            fileContacts.push({
                Name: cName || (self ? `${name} ${surname}`.trim().slice(0, 100) : CONTACT_PLACEHOLDER), named: cName !== '',
                Relation: s.relation ?? (self ? 'self' : 'other'), hinted: s.relation !== null, Email: mail ?? '', Phone: phone ?? '',
            });
        }

        if (errors.length > 0) return base;

        // ---- the same person as an earlier row of the file?
        const nk = nameKey(name, surname);
        const nameSlot = `${nk}|${birth ?? ''}`;
        const dupRow = (hash ? seenOib.get(hash) : undefined)
            ?? seenName.get(nameSlot)?.find((e) => !(e.hash && hash && e.hash !== hash))?.row;
        if (dupRow !== undefined) return { ...base, status: 'duplicate', of: { kind: 'row', row: dupRow } };

        // ---- an existing member?
        let member: ExistingMember | null = hash ? byHash.get(hash) ?? null : null;
        if (!member) {
            const scored = (byName.get(nk) ?? [])
                .filter((m) => !(hash && m.OibHash))
                .map((m) => ({ m, score: m.BirthDate === birth ? 2 : (m.BirthDate && birth ? 0 : 1) }))
                .filter((c) => c.score > 0);
            const best = Math.max(0, ...scored.map((c) => c.score));
            const candidates = scored.filter((c) => c.score === best);
            if (candidates.length > 1) {
                errors.push({ field: 'row', key: 'ambiguous', value: candidates.map((c) => String(c.m.MemberNo)).join(', ') });
                return base;
            }
            member = candidates[0]?.m ?? null;
        }
        if (member) {
            const earlier = seenMember.get(member.MemberID);
            if (earlier !== undefined) return { ...base, status: 'duplicate', of: { kind: 'row', row: earlier } };
        }
        const remember = (): void => {
            if (hash) seenOib.set(hash, rowNo);
            seenName.set(nameSlot, [...(seenName.get(nameSlot) ?? []), { row: rowNo, hash }]);
            if (member) seenMember.set(member.MemberID, rowNo);
        };

        // ---- a new member
        if (!member) {
            if (birth && joined && joined < birth) errors.push({ field: 'JoinedDate', key: 'joinedBeforeBirth', value: get('JoinedDate') });
            if (memberNo && takenNo.has(memberNo)) errors.push({ field: 'MemberNo', key: 'memberNoTaken', value: String(memberNo) });
            else if (memberNo && seenNo.has(memberNo)) errors.push({ field: 'MemberNo', key: 'memberNoTwice', value: String(memberNo), row: seenNo.get(memberNo) });
            if (errors.length > 0) return base;
            if (memberNo) seenNo.set(memberNo, rowNo);
            remember();
            const write: RowWrite = { r: rowNo, k: 'n', id: 0, no: memberNo, Name: name, Surname: surname };
            if (oib) write.Oib = oib;
            if (birth) write.BirthDate = birth;
            if (sex) write.Sex = sex;
            if (address) write.Address = address;
            if (postalCode) write.PostalCode = postalCode;
            if (city) write.City = city;
            if (joined) write.JoinedDate = joined;
            if (category) write.Category = category;
            if (note) write.Note = note;
            if (groupIDs.length > 0) write.g = groupIDs;
            if (fileContacts.length > 0) {
                write.c = fileContacts.slice(0, MAX_CONTACTS).map((c, i) => ({ id: 0, Name: c.Name, Relation: c.Relation, Email: c.Email, Phone: c.Phone, IsPayer: i === 0 ? 1 : 0 }));
            }
            return { ...base, status: 'new', write };
        }

        // ---- an existing member: what would change
        base.MemberID = member.MemberID;
        base.MemberNo = member.MemberNo;
        if (member.LeftDate) {
            errors.push({ field: 'row', key: 'memberLeft', memberNo: member.MemberNo });
            return base;
        }
        const changes: Change[] = [];
        const write: RowWrite = { r: rowNo, k: 'c', id: member.MemberID, no: 0 };
        if (merged) {
            if (nk !== nameKey(member.Name, member.Surname)) {
                changes.push({ field: 'Name', old: `${member.Name} ${member.Surname}`.trim(), new: `${name} ${surname}`.trim() });
                write.Name = name; write.Surname = surname;
            }
        } else {
            if (name !== member.Name) { changes.push({ field: 'Name', old: member.Name, new: name }); write.Name = name; }
            if (surname && surname !== member.Surname) { changes.push({ field: 'Surname', old: member.Surname, new: surname }); write.Surname = surname; }
        }
        if (oib && hash !== member.OibHash) { changes.push({ field: 'Oib', old: '', new: oib }); write.Oib = oib; }
        const set = (field: 'BirthDate' | 'Sex' | 'Address' | 'PostalCode' | 'City' | 'JoinedDate' | 'Category' | 'Note', value: string, old: string | null): void => {
            if (!value || value === (old ?? '')) return;
            changes.push(field === 'Category'
                ? { field, old: categoryLabel(old ?? '', 'hr'), new: categoryLabel(value, 'hr') }
                : { field, old: old ?? '', new: value });
            write[field] = value;
        };
        set('BirthDate', birth ?? '', member.BirthDate);
        set('Sex', sex, member.Sex);
        set('Address', address, member.Address);
        set('PostalCode', postalCode, member.PostalCode);
        set('City', city, member.City);
        set('JoinedDate', joined ?? '', member.JoinedDate);
        set('Category', category, member.Category);
        set('Note', note, member.Note);
        const nowBirth = birth ?? member.BirthDate;
        const nowJoined = joined ?? member.JoinedDate;
        if (nowBirth && nowJoined && nowJoined < nowBirth) {
            errors.push({ field: 'JoinedDate', key: 'joinedBeforeBirth', value: get('JoinedDate') });
            return base;
        }
        const current = [...member.GroupIDs].sort((a, b) => a - b);
        if (groupIDs.length > 0 && groupIDs.join(',') !== current.join(',')) {
            changes.push({ field: 'Group', old: current.map(groupName).join(', '), new: groupIDs.map(groupName).join(', ') });
            write.g = groupIDs;
        }
        const contactWrites: ContactWrite[] = [];
        let hasPayer = member.Contacts.some((c) => Number(c.IsPayer) === 1);
        let count = member.Contacts.length;
        const used = new Set<number>();
        for (const fc of fileContacts) {
            const free = member.Contacts.filter((c) => !used.has(c.ContactID));
            const same = (fc.Email ? free.find((c) => c.Email.toLowerCase() === fc.Email) : undefined)
                ?? (fc.Phone ? free.find((c) => e164(c.Phone) === fc.Phone) : undefined)
                ?? (fc.named ? free.find((c) => nameKey(c.Name, '') === nameKey(fc.Name, '')) : undefined);
            if (same) {
                used.add(same.ContactID);
                const next = {
                    Name: fc.named ? fc.Name : same.Name, Email: fc.Email || same.Email, Phone: fc.Phone || same.Phone,
                    Relation: fc.hinted && same.Relation === 'other' ? fc.Relation : same.Relation,
                };
                const samePhone = e164(next.Phone) === e164(same.Phone);
                if (next.Name === same.Name && next.Email === same.Email && samePhone && next.Relation === same.Relation) continue;
                changes.push({ field: 'Contact', old: contactText(same), new: contactText(next) });
                contactWrites.push({ id: same.ContactID, ...next, Phone: samePhone ? same.Phone : next.Phone, IsPayer: Number(same.IsPayer) === 1 ? 1 : 0 });
            } else if (count >= MAX_CONTACTS) {
                warnings.push({ field: 'ContactName', key: 'contactsFull' });
            } else {
                changes.push({ field: 'Contact', old: '', new: contactText(fc) });
                contactWrites.push({ id: 0, Name: fc.Name, Relation: fc.Relation, Email: fc.Email, Phone: fc.Phone, IsPayer: hasPayer ? 0 : 1 });
                hasPayer = true;
                count++;
            }
        }
        if (contactWrites.length > 0) write.c = contactWrites;
        remember();
        if (changes.length === 0) return { ...base, status: 'duplicate', of: { kind: 'member', memberNo: member.MemberNo } };
        return { ...base, status: 'changed', changes, write };
    });

    const n = (s: RowStatus): number => out.filter((r) => r.status === s).length;
    const counts: CheckCounts = {
        Rows: out.length, New: n('new'), Changed: n('changed'), Duplicate: n('duplicate'), Wrong: n('wrong'), Skipped: n('skipped'),
        Warnings: out.filter((r) => r.warnings.length > 0 && r.status !== 'wrong' && r.status !== 'skipped').length,
    };
    const fingerprint = createHash('sha256').update(JSON.stringify(out.map((r) => [r.row, r.status, r.write ?? null]))).digest('hex');
    return { rows: out, counts, missingGroups: [...missing.values()], fingerprint };
}

/** What the batch keeps of the rows that did not simply go in: the row number, why, never a cell (the file has those). */
export interface RefusedRow { r: number; s: 'wrong' | 'duplicate' | 'warning'; e: string[] }
export function refusedRows(result: CheckResult): RefusedRow[] {
    const out: RefusedRow[] = [];
    for (const r of result.rows) {
        if (r.status === 'wrong') out.push({ r: r.row, s: 'wrong', e: r.errors.map((e) => e.key) });
        else if (r.status === 'duplicate' && r.of?.kind === 'row') out.push({ r: r.row, s: 'duplicate', e: [`duplicateRow:${String(r.of.row ?? 0)}`] });
        else if ((r.status === 'new' || r.status === 'changed' || r.status === 'duplicate') && r.warnings.length > 0) out.push({ r: r.row, s: 'warning', e: r.warnings.map((w) => w.key) });
    }
    return out;
}

/** The headers a mapping leaves out: nothing of those columns is read. */
export const unmappedHeaders = (headers: readonly string[], mapping: ReadonlyArray<ImportField | null>): string[] =>
    headers.filter((_, i) => !mapping[i]).filter((h) => normHeader(h) !== '');
