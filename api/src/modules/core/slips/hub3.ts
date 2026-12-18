/**
 * THE HUB3 PAYLOAD of a HUB-3A slip's barcode (task 13; PLAN §4.4 step 2), field by field as HUB's specification says --
 * copied from iZgrada (api/src/modules/core/slips/hub3.ts, read only), where it reproduced HUB's own sample barcode:
 *
 *   "UPUTA o upotrebi PDF417 2D bar koda na papirnatim nalozima za plaćanje u domaćem platnom prometu (obrazac HUB3A) --
 *   Prilog A: FORMAT ZAPISA 2D barkoda prema HUB-3 standardu", VERZIJA 6, rujan 2022., Hrvatska udruga banaka
 *   (https://www.hub.hr/sites/default/files/inline-files/2DBK_EUR_Uputa_1.pdf; RESEARCH §4.4).
 *
 *   - 14 fields in this order, each followed by a Line Feed (0x0A) -- the last one too ("Nakon zadnjeg znaka u polju,
 *     stavlja se graničnik"):
 *        1 Zaglavlje 8 "HRVHUB30"           8 Adresa primatelja (ulica i broj) 25
 *        2 Valuta 3 "EUR"                   9 Adresa primatelja (poštanski broj i mjesto) 27
 *        3 Iznos 15                         10 Broj računa primatelja (IBAN) 21
 *        4 Platitelj (naziv / ime) 30       11 Model kontrole poziva na broj primatelja 4 ("HR01")
 *        5 Adresa platitelja (ulica) 27     12 Poziv na broj primatelja 22
 *        6 Adresa platitelja (mjesto) 27    13 Šifra namjene 4 (ISO 20022)
 *        7 Primatelj (naziv / ime) 25       14 Opis plaćanja 35
 *   - the code page is UTF-8; a length is in CHARACTERS, not bytes (Č č Ć ć Đ đ Š š Ž ž are two bytes each);
 *   - allowed: digits, the 27 letters of the Croatian alphabet and Q W X Y, upper and lower case, space, and , . : - + ? '
 *     / ( ) -- nothing else; A LONGER TEXT IS CUT to the field's length, never wrapped; fields are NOT padded, except the
 *     amount;
 *   - the amount in euro cents, no separator or sign, right-aligned with leading zeros to 15 digits (123,55 EUR ->
 *     000000000012355);
 *   - the model is "HR" + two digits; the reference in groups with hyphens by FINA's rules (task 12's HR01:
 *     "<MemberNo>-<YYYYMM>-<PlanNo><K>", fees/feeReference.ts).
 * Its worked example ("Tekst za konverziju u barkod", page 10) is jest's (hub3.spec.ts); the example's barcode image in
 * the same document still says HRK (a leftover of the kuna version) and otherwise decodes to exactly that text.
 * The PDF417 symbol itself: common/pdf/pdf417.ts.
 */

export const HUB3_HEADER = 'HRVHUB30';
export const HUB3_CURRENCY = 'EUR';
/**
 * THE PURPOSE CODE ("šifra namjene", ISO 20022 ExternalPurpose1Code) of a club's fee: OTHR "Other payment purpose" (PLAN
 * §4.4 step 2's proposal, CHECKED in task 13 against the ISO list). The list (ExternalPurpose1Code, read 2026-11-12) has
 * NO code for a membership, a club, an association, sport or training: the nearest are SCVE "purchase and sale of
 * services", STDY / EDUC "study / tuition" and FEES "payment of fees / charges" (bank and card charges in practice), and
 * choosing a service code would SAY on every slip that a članarina pays for a service -- which is exactly the tax
 * question the plan leaves to the accountant (PLAN §4.3, RESEARCH §4.3). HUB's own list carries OTHR as "Ostalo" (the
 * general fallback), and the field is optional for the payer. The description says what it is.
 */
export const SLIP_PURPOSE_CODE = 'OTHR';

export interface Hub3Fields {
    /** Euro cents (an integer >= 0). */
    amountCents: number;
    payerName: string;
    payerStreet: string;
    payerCity: string;
    recipientName: string;
    recipientStreet: string;
    recipientCity: string;
    iban: string;
    model: string;
    reference: string;
    purpose: string;
    description: string;
    /** Only for the spec's own (kuna) sample image; always EUR otherwise. */
    currency?: string;
}

/** Field lengths (HUB3 Tablica 1). */
export const HUB3_MAX = {
    header: 8, currency: 3, amount: 15, payerName: 30, payerStreet: 27, payerCity: 27, recipientName: 25, recipientStreet: 25,
    recipientCity: 27, iban: 21, model: 4, reference: 22, purpose: 4, description: 35,
} as const;

/** One character the barcode may carry (HUB3: digits, Croatian letters + Q W X Y, space and , . : - + ? ' / ( )). */
const ALLOWED = /[0-9A-Za-zČčĆćĐđŠšŽž ,.:\-+?'/()]/;

/** What a character not allowed becomes (before the generic folding of other accents). */
const REPLACE: Record<string, string> = {
    '·': ',', '•': ',', ';': ',', '–': '-', '—': '-', '‒': '-', '_': '-', '"': "'", '„': "'", '“': "'", '”': "'", '‘': "'",
    '’': "'", '`': "'", '«': "'", '»': "'", '&': '+', '\t': ' ', '\n': ' ', '\r': ' ', 'ß': 'ss', 'Æ': 'AE', 'æ': 'ae',
    'Ø': 'O', 'ø': 'o', 'Ł': 'L', 'ł': 'l', 'Œ': 'OE', 'œ': 'oe', '[': '(', ']': ')', '{': '(', '}': ')', '\\': '/', '|': '/',
};

/**
 * A text as a HUB3 field: characters the spec does not allow replaced (· -> ,  – -> -  "" -> ''  é -> e ...) or dropped,
 * spaces collapsed, then CUT to `max` characters (the spec's rule for a longer text).
 */
export function hub3Text(text: string | null | undefined, max: number): string {
    let out = '';
    for (const ch of String(text ?? '')) {
        if (ALLOWED.test(ch)) { out += ch; continue; }
        if (REPLACE[ch] !== undefined) { out += REPLACE[ch]; continue; }
        // Another accented Latin letter (é, ü, ő ...): its base letter, if that is allowed.
        const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
        if (base.length > 0 && [...base].every((b) => ALLOWED.test(b))) { out += base; continue; }
        out += ' ';
    }
    out = out.replace(/ {2,}/g, ' ').replace(/ ,/g, ',').trim();
    return [...out].slice(0, max).join('').trimEnd();
}

/** Euro cents as HUB3's amount: 15 digits, leading zeros. */
export function hub3Amount(cents: number): string {
    if (!Number.isInteger(cents) || cents < 0 || cents > 999_999_999_999_999) throw new Error('hub3Amount: cents 0..10^15-1');
    return String(cents).padStart(HUB3_MAX.amount, '0');
}

/** EUR as a decimal (12.34, '12.34') -> cents, exact (no float drift). */
export function euroToCents(v: number | string): number {
    const s = typeof v === 'number' ? v.toFixed(2) : String(v).trim();
    const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(s);
    if (!m) throw new Error(`euroToCents: ${s}`);
    const cents = Number(m[2]) * 100 + Number((m[3] ?? '').padEnd(2, '0'));
    return m[1] === '-' ? -cents : cents;
}

/** The 14 fields, in order, as the barcode carries them. */
export function hub3FieldValues(f: Hub3Fields): string[] {
    return [
        HUB3_HEADER,
        f.currency ?? HUB3_CURRENCY,
        hub3Amount(f.amountCents),
        hub3Text(f.payerName, HUB3_MAX.payerName),
        hub3Text(f.payerStreet, HUB3_MAX.payerStreet),
        hub3Text(f.payerCity, HUB3_MAX.payerCity),
        hub3Text(f.recipientName, HUB3_MAX.recipientName),
        hub3Text(f.recipientStreet, HUB3_MAX.recipientStreet),
        hub3Text(f.recipientCity, HUB3_MAX.recipientCity),
        f.iban.replace(/\s/g, '').toUpperCase().slice(0, HUB3_MAX.iban),
        f.model.toUpperCase().slice(0, HUB3_MAX.model),
        hub3Text(f.reference, HUB3_MAX.reference),
        f.purpose.toUpperCase().slice(0, HUB3_MAX.purpose),
        hub3Text(f.description, HUB3_MAX.description),
    ];
}

/** The payload text: every field followed by LF. */
export function hub3Payload(f: Hub3Fields): string {
    return hub3FieldValues(f).map((v) => `${v}\n`).join('');
}

/** The bytes the PDF417 symbol encodes (UTF-8, HUB3's code page). */
export function hub3Bytes(payload: string): Uint8Array {
    return new Uint8Array(Buffer.from(payload, 'utf8'));
}

/** A payload read back (jest, bin/decodeSlipPdf): the 14 values, or null when malformed. */
export function hub3Split(payload: string): string[] | null {
    if (!payload.endsWith('\n')) return null;
    const parts = payload.slice(0, -1).split('\n');
    return parts.length === 14 && parts[0] === HUB3_HEADER ? parts : null;
}
