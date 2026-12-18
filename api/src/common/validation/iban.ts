import { Transform } from 'class-transformer';
import { ValidateBy, ValidationOptions } from 'class-validator';

/**
 * A Croatian IBAN (a club's bank account, PLAN §3.1 step 4): HR, two check digits and the 17
 * digits of the bank (7) and the account (10) -- 21 characters -- whose ISO 13616 check
 * (MOD 97 = 1) holds. Typed the way it is printed ("HR12 1001 0051 8630 0016 0"), so spaces
 * are dropped and letters upper-cased before the check; the API stores the 21 characters.
 */
export const HR_IBAN = /^HR\d{19}$/;

/** "hr12 1001 0051 ..." -> "HR1210010051..." (no check). Anything not a string is left alone. */
export function normaliseIban(raw: unknown): unknown {
    return typeof raw === 'string' ? raw.replace(/[\s\u00a0-]/g, '').toUpperCase() : raw;
}

/** MOD 97 of an IBAN (the country and check digits moved to the end, letters as 10..35). */
function mod97(iban: string): number {
    const moved = iban.slice(4) + iban.slice(0, 4);
    let rest = 0;
    for (const ch of moved) {
        const code = ch.charCodeAt(0);
        const digits = code >= 65 && code <= 90 ? String(code - 55) : ch;
        for (const d of digits) rest = (rest * 10 + Number(d)) % 97;
    }
    return rest;
}

export function isValidHrIban(raw: unknown): boolean {
    const v = normaliseIban(raw);
    return typeof v === 'string' && HR_IBAN.test(v) && mod97(v) === 1;
}

/**
 * DTO decorator: normalise (spaces out, upper case), then refuse anything that is not a valid
 * Croatian IBAN with `message` (an error code). Needs the global ValidationPipe's
 * `transform: true`, so the handler receives the 21 characters. Combine with @IsOptional()
 * / @ValidateIf() for an optional field.
 */
export function IsHrIban(options: ValidationOptions): PropertyDecorator {
    const transform = Transform(({ value }: { value: unknown }) => normaliseIban(value));
    const validate = ValidateBy({ name: 'isHrIban', validator: { validate: (value: unknown) => isValidHrIban(value) } }, options);
    return (target: object, key: string | symbol) => {
        transform(target, key);
        validate(target, key);
    };
}
