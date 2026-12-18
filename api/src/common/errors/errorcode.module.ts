import { Global, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';

import { ErrorCodeService } from './errorCode.service';
import { AllExceptionFilter } from '../../common/errors/httpException.filter';

@Global()
@Module({
    providers: [ErrorCodeService,
        {
            provide: APP_FILTER,
            useClass: AllExceptionFilter,
        },
    ],
    exports: [ErrorCodeService]
})
export default class ErrorCodeModule { }
