import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { IsPhone, normalisePhone } from './phone';

describe('normalisePhone', () => {
    it('turns the usual Croatian spellings into E.164', () => {
        for (const raw of ['+385 91 234 5678', '00385 91 234 5678', '091 234 5678', '(091) 234-5678',
            '091/234-5678', '091.234.5678', '+385 (0)91 234 5678', '+3850912345678', ' +385912345678 ']) {
            expect(normalisePhone(raw)).toBe('+385912345678');
        }
    });

    it('keeps a Zagreb landline and a foreign number', () => {
        expect(normalisePhone('01 234 5678')).toBe('+38512345678');
        expect(normalisePhone('+49 30 1234567')).toBe('+49301234567');
        expect(normalisePhone('0049 30 1234567')).toBe('+49301234567');
    });

    it('refuses what cannot be a number', () => {
        for (const raw of ['', '   ', 'abc', '12345', '+385 91', '+385 91 234 5678 999', '0912345', '+0912345678',
            '091 234 567a', '+3851234', null, undefined, 385912345678, '+'.padEnd(40, '1')]) {
            expect(normalisePhone(raw)).toBeNull();
        }
    });
});

describe('@IsPhone', () => {
    class Dto { @IsPhone({ message: '40111' }) Phone!: string; }
    const check = (Phone: unknown) => {
        const dto = plainToInstance(Dto, { Phone });
        return { dto, errors: validateSync(dto) };
    };

    it('hands the handler the E.164 form', () => {
        const { dto, errors } = check('091 234 5678');
        expect(errors).toHaveLength(0);
        expect(dto.Phone).toBe('+385912345678');
    });

    it('answers its code for a bad number and for none', () => {
        for (const bad of ['12', '', undefined]) {
            const { errors } = check(bad);
            expect(errors).toHaveLength(1);
            expect(Object.values(errors[0].constraints ?? {})).toEqual(['40111']);
        }
    });
});
