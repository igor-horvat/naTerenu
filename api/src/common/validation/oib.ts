import { ValidateBy, ValidationOptions } from 'class-validator';

/**
 * OIB (osobni identifikacijski broj): 11 digits, the last a check digit by ISO 7064,
 * MOD 11,10 (PLAN §3.1: checked locally, no service). A club's, a member's, a partner's -- the same rule.
 */
export function isValidOib(raw: unknown): boolean {
    if (typeof raw !== 'string' || !/^\d{11}$/.test(raw)) return false;
    let a = 10;
    for (let i = 0; i < 10; i++) {
        a = (a + Number(raw[i])) % 10;
        if (a === 0) a = 10;
        a = (a * 2) % 11;
    }
    let check = 11 - a;
    if (check === 10) check = 0;
    return check === Number(raw[10]);
}

/** DTO decorator: an OIB with a valid check digit. `{ message: 'NNNNN' }` like every validator. */
export function IsOib(options: ValidationOptions): PropertyDecorator {
    return ValidateBy({ name: 'isOib', validator: { validate: (value: unknown) => isValidOib(value) } }, options);
}
