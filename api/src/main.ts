// Load .env BEFORE any other import. Nest CLI's `nest start` doesn't load
// dotenv automatically, and the config profile (configEnv.code.ts etc.)
// reads process.env at import time. loadEnv resolves .env from both the cwd and
// the build directory (plain `dotenv/config` only looks in the cwd, which breaks
// when pm2 runs <home>/running/main.js), and refuses to start on the server
// without real signing secrets. See src/loadEnv.ts.
import { assertDatabaseEnv } from './loadEnv';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { WinstonModule } from 'nest-winston';

import { AppModule } from './app.module';
import { GlobalController } from './_globals/globals.controller';

import { configWinston } from './configs/configWinston';

async function bootstrap() {

    // Before anything else: no database settings, no server (see loadEnv.ts).
    assertDatabaseEnv();

    // create logger
    const winstonLogger = WinstonModule.createLogger(configWinston);
    // create application
    const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: winstonLogger });

    // Default Express body limit is ~100kb — far too small for marker/profile
    // saves that carry base64 photos (a single JPEG easily inflates past that).
    // 20mb covers a route with several markers × a few photos each.
    app.useBodyParser('json',       { limit: '20mb' });
    app.useBodyParser('urlencoded', { limit: '20mb', extended: true });

    // get config
    const configService = app.get<ConfigService>(ConfigService);

    // Behind Apache on dev/prod: take the client address from X-Forwarded-For,
    // trusting exactly the configured number of proxies. `trustProxyHops` was
    // declared in every profile and never applied, so every logged request came
    // from 127.0.0.1.
    const trustProxyHops = Number(configService.get<{ trustProxyHops?: number }>('api')?.trustProxyHops ?? 0);
    if (trustProxyHops > 0) app.set('trust proxy', trustProxyHops);

    // config configuration
    const global = new GlobalController(configService, app);

    // closing Mysql pool at the end
    global.closingTheEnd();

    // set global prefix
    global.setGlobalPrefix();

    // set global pipes
    global.setGlobalPipes();

    // set cookie parser
    global.setCookieParser();

    // Enable Swagger API documentation
    global.enableSwagger();

    // set all middlewares
    global.setMiddlewares();

    // set cors
    global.enableCORS();

    // start aplication
    const httpPort = global.getHttpPort();
    // 127.0.0.1 on the server (Apache on the same box is the only caller), 0.0.0.0
    // only in the local `code` profile, so a phone on the LAN can reach it.
    await app.listen(httpPort, global.getListenHost());

}

void bootstrap();
