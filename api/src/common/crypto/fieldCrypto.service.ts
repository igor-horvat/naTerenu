import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { FieldKeys, decryptField, encryptField, fieldKeysReady, hashField, loadFieldKeys, oibHash } from './fieldCrypto';

/**
 * The field-encryption helper as a service (PLAN §5.7; fieldCrypto.ts holds the algorithm and its rules). The keys are
 * read from the environment once, at boot; `ready()` says whether values can be written. Tasks 08 (OIBs) and 18 (chat
 * texts) inject this; a module that needs a key and has none answers its own code -- nothing here falls back to
 * storing a plain value.
 */
@Injectable()
export class FieldCryptoService implements OnModuleInit {
    private readonly logger = new Logger('FieldCryptoService');
    private keys: FieldKeys = { current: null, readers: new Map(), hash: null };

    onModuleInit(): void {
        this.keys = loadFieldKeys();
        // The key's presence and id only: never the key, never a value.
        this.logger.log({
            requestID: 0,
            message: fieldKeysReady(this.keys)
                ? `field encryption: key #${String(this.keys.current?.id)} loaded (${String(this.keys.readers.size)} reader(s))`
                : 'field encryption: NO KEY (FIELD_ENCRYPTION_KEY) -- encrypted fields cannot be written',
        });
    }

    ready(): boolean { return fieldKeysReady(this.keys); }
    encrypt(context: string, plain: string): string { return encryptField(this.keys, context, plain); }
    decrypt(context: string, enc: unknown): string | null { return decryptField(this.keys, context, enc); }
    hash(scope: string, value: string): string { return hashField(this.keys, scope, value); }
    oibHash(scope: string, oib: string): string { return oibHash(this.keys, scope, oib); }
}
