import { describe, expect, it } from '@jest/globals';
import { LEGAL_VERSIONS, outstandingConsents } from './legalVersions';

describe('outstandingConsents', () => {
    it('asks for both when nothing was ever accepted (accounts from before DB 22)', () => {
        expect(outstandingConsents([])).toEqual(['privacy', 'terms']);
    });
    it('is empty when the newest row of each is the published version', () => {
        expect(outstandingConsents([
            { DocType: 'terms', DocVersion: LEGAL_VERSIONS.terms },
            { DocType: 'privacy', DocVersion: LEGAL_VERSIONS.privacy },
        ])).toEqual([]);
    });
    it('asks again for a document accepted only in an older version', () => {
        expect(outstandingConsents([
            { DocType: 'privacy', DocVersion: LEGAL_VERSIONS.privacy },
            { DocType: 'terms', DocVersion: '2000-01-01' },
        ])).toEqual(['terms']);
    });
    it('reads only the NEWEST row of each document', () => {
        expect(outstandingConsents([
            { DocType: 'privacy', DocVersion: '2000-01-01' },
            { DocType: 'privacy', DocVersion: LEGAL_VERSIONS.privacy },
            { DocType: 'terms', DocVersion: LEGAL_VERSIONS.terms },
        ])).toEqual(['privacy']);
    });
});
