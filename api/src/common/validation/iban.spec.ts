import { describe, expect, it } from '@jest/globals';

import { isValidHrIban, normaliseIban } from './iban';

describe('isValidHrIban (HR, 21 characters, MOD 97)', () => {
    it('accepts Croatian IBANs with correct check digits, also typed with spaces or in lower case', () => {
        for (const iban of ['HR1210010051863000160', 'HR1723600001101234565', 'hr12 1001 0051 8630 0016 0', 'HR12 1001-0051 8630 0016 0']) {
            expect(isValidHrIban(iban)).toBe(true);
        }
    });
    it('refuses wrong check digits, the wrong length, another country and anything not an IBAN', () => {
        for (const iban of ['HR1210010051863000161', 'HR121001005186300016', 'HR12100100518630001600', 'DE89370400440532013000',
            'HRAB10010051863000160', '', undefined, 12345]) {
            expect(isValidHrIban(iban)).toBe(false);
        }
    });
    it('normalises what people type into the 21 stored characters', () => {
        expect(normaliseIban(' hr12 1001 0051 8630 0016 0 ')).toBe('HR1210010051863000160');
    });
});
