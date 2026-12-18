import { Global, Module } from '@nestjs/common';

import { FieldCryptoService } from './fieldCrypto.service';

/** Field encryption (PLAN §5.7): one helper for OIBs and chat texts. Global, like the mail and the push. */
@Global()
@Module({
    providers: [FieldCryptoService],
    exports: [FieldCryptoService],
})
export default class CryptoModule { }
