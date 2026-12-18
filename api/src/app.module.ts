import { MiddlewareConsumer, Module, NestModule, Logger } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { StartEndMiddleware } from './common/middlewares/startEnd.middleware';

import configEnv from './configs/configEnv';

import DatabaseModule from './common/database/mysql2.db.module';
import MailModule from './common/mails/mail.module';
import RuntimeModule from './common/runtime/runtime.module';
import AuthModule from './common/auth/auth.module';
import ErrorCodeModule from './common/errors/errorcode.module';
import S3Module from './common/s3/s3.module';
import { PushModule } from './common/push/push.module';
import { RealtimeModule } from './common/realtime/realtime.module';
import { JobsModule } from './common/jobs/jobs.module';
import { PdfModule } from './common/pdf/pdf.module';
import CryptoModule from './common/crypto/crypto.module';

import { CoreModule } from './modules/core/core.module';

@Module({
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            load: [configEnv],
        }),
        DatabaseModule,
        // BEFORE AuthModule: MaintenanceGuard must run ahead of the token check.
        RuntimeModule,
        AuthModule,
        MailModule,
        ErrorCodeModule,
        S3Module,
        PushModule,
        RealtimeModule,
        JobsModule,
        PdfModule,
        CryptoModule,
        //
        CoreModule,
    ],
    providers: [
        Logger
    ],
})
export class AppModule implements NestModule {
    private readonly logger = new Logger(AppModule.name);

    configure(consumer: MiddlewareConsumer) {
        this.logger.log({ requestID: 0, message: 'Configure Middlewares' });
        consumer.apply(StartEndMiddleware).forRoutes('*path');
    }
}
