/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { INestApplication, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { ConfigService } from "@nestjs/config";
import cookieParser from 'cookie-parser';
import basicAuth from 'express-basic-auth';
import * as fs from 'fs';
import * as path from 'path';

import { IEnvConfigApi, IEnvConfigCookie, IEnvConfigCors, IEnvConfigSwagger } from '../configs/configEnv.interface';

import { counterMiddleware } from '../common/middlewares/counter.middleware';
// import { HttpExceptionFilter } from '../common/errors/httpException.filter';
import { globalValidationPipe } from './validationPipe';

/**
 * The API's version for the Swagger document and GET /health: api/package.json's
 * "version", which bin/syncVersion.js copies from APPVERSION.txt. Read at runtime, so
 * no build step writes it into this file (task 30, weAndMe's). One level up first,
 * then two:
 *   server   <home>/running/_globals  -> running/package.json  (prepareThatVersion.sh
 *            unpacks package.json beside main.js; <home>/ itself has none)
 *   laptop   api/dist/_globals, api/src/_globals (jest)  -> api/package.json
 */
export function apiPackageVersion(fromDir: string = __dirname): string {
    for (const up of [['..'], ['..', '..']]) {
        try {
            const pkg = JSON.parse(fs.readFileSync(path.resolve(fromDir, ...up, 'package.json'), 'utf8')) as { version?: unknown };
            if (typeof pkg.version === 'string' && pkg.version !== '') {
                return pkg.version;
            }
        } catch {
            // not there (or not JSON): try the next level
        }
    }
    return '0.0.0';
}

/**
 * How Swagger is served: 'off', 'login' (basic auth with DOCS_USER / DOCS_PASSWORD) or
 * 'open'. The docs list every admin endpoint, so only a profile whose docs URL is
 * localhost may serve them without a login; a server profile without both is 'off'
 * (dev; prod has `status: 0`). Out of enableSwagger (task 30, weAndMe's) so
 * configEnv.spec.ts can run every profile through it.
 */
export function docsAccess(swaggerConf: IEnvConfigSwagger | undefined, docsUser: string, docsPassword: string): 'off' | 'login' | 'open' {
    if (swaggerConf === undefined || swaggerConf.status !== 1) return 'off';
    if (docsUser !== '' && docsPassword !== '') return 'login';
    return swaggerConf.url.includes('localhost') ? 'open' : 'off';
}

export class GlobalController {
    // something linke example https://github.com/nestjs/swagger/issues/244

    private apiConf: IEnvConfigApi;
    private cookieConf: IEnvConfigCookie;
    private corsConf: IEnvConfigCors;

    constructor(
        private readonly configService: ConfigService,
        private readonly app: INestApplication,
        // private readonly logger: LoggerService,
    ) {
        this.apiConf = this.configService.get('api')!;
        this.cookieConf = this.configService.get('cookie')!;
        this.corsConf = this.configService.get('cors')!;
    }
    private readonly logger = new Logger('GlobalsConf');

    public getHttpPort(): number {
        return this.apiConf.httpPort;
    }

    public getListenHost(): string {
        return this.apiConf.listenHost;
    }

    public closingTheEnd() {
        this.logger.log({ requestID: 0, message: 'closingTheEnd' });
        this.app.enableShutdownHooks();
    }

    public setGlobalPrefix() {
        const prefixVersion = this.getApiPrefixVersion();
        this.logger.log({ requestID: 0, message: 'setGlobalPrefix=' + prefixVersion });
        this.app.setGlobalPrefix(prefixVersion);
    }

    public setGlobalPipes() {
        this.logger.log({ requestID: 0, message: 'setGlobalPipes' });

        this.app.useGlobalPipes(
            globalValidationPipe()
        )
    }

    public enableSwagger() {
        const swaggerConf: IEnvConfigSwagger | undefined = this.configService.get('swagger');
        // const apiConf: IEnvConfigApi | undefined = this.configService.get('api');
        // The docs list every admin endpoint, so on a server they sit behind a login
        // (DOCS_USER / DOCS_PASSWORD in .env). A server without both does not serve
        // them at all; only localhost may go without (docsAccess).
        const docsUser = process.env.DOCS_USER ?? '';
        const docsPassword = process.env.DOCS_PASSWORD ?? '';
        const access = docsAccess(swaggerConf, docsUser, docsPassword);
        if (swaggerConf !== undefined && swaggerConf.status === 1) {
            if (access === 'off') {
                this.logger.warn({ requestID: 0, message: 'swagger NOT served: set DOCS_USER and DOCS_PASSWORD in .env' });
                return;
            }
            this.logger.log({ requestID: 0, message: 'enableSwagger' });
            const config = new DocumentBuilder()
                .setTitle('Na Terenu API')
                .setDescription('Na Terenu: one app that runs a sports club -- members and guardians, clubs and roles, fees, the team\'s week.')
                .setVersion(apiPackageVersion())
                .addTag('login')
                .addBearerAuth()
                .build();
            const document = SwaggerModule.createDocument(this.app, config);
            const prefixVersion = this.getApiPrefixVersion();
            const docsPath = prefixVersion + '/' + swaggerConf.path;
            // this.logger.log({ requestID: 0, message: 'swagger path = ' + docsPath });
            // The port only belongs in the URL locally: on the server the API sits
            // behind Apache on 443, and api.dev.naterenu.app:5191 answers nothing.
            const docsUrl = swaggerConf.url
                + (swaggerConf.url.includes('localhost') ? ':' + String(this.apiConf.httpPort) : '')
                + '/' + docsPath;
            if (access === 'login') {
                const guard = basicAuth({ challenge: true, realm: 'Na Terenu API docs', users: { [docsUser]: docsPassword } });
                // '<path>-json' and '<path>-yaml' are routes of their own, not under '<path>/'.
                for (const suffix of ['', '-json', '-yaml']) this.app.use('/' + docsPath + suffix, guard);
            }
            this.logger.log({ requestID: 0, message: 'swagger URL = ' + docsUrl });
            SwaggerModule.setup(docsPath, this.app, document);
        }
    }

    public setMiddlewares() {
        this.logger.log({ requestID: 0, message: 'setMiddlewares' });
        this.app.use(counterMiddleware);
    }

    // public setErrorHandling() {
    //     pogledati u ADDINFO ne koristi se zbog inject dependencies!
    //     this.logger.log({ requestID: 0, message: 'setErrorHandling' });
    //     this.app.useGlobalFilters(new HttpExceptionFilter());
    // }

    public setCookieParser() {
        if (this.cookieConf.useSecretCookie === true) {
            this.logger.log({ requestID: 0, message: 'setCookieParser' });
            this.app.use(cookieParser(this.cookieConf.secretCookie));
        }
    }

    // public enableCompression() {
    //     // http://expressjs.com/en/resources/middleware/compression.html
    //     this.app.use(compression());
    // }

    enableCORS() {
        // CORS doc: https://github.com/expressjs/cors#configuration-options
        this.app.enableCors({
            origin: this.corsConf.accConAllowOrigin,
            methods: "GET, POST, PATCH, PUT, DELETE, OPTIONS",
            // X-Reauth-Proof: the console's password step-up (common/auth/reauth).
            allowedHeaders: "Content-Type, Authorization, Cookie, X-Reauth-Proof",
            // Content-Disposition: a downloaded file's name (the members list, task 08) -- the console is on another origin.
            exposedHeaders: "Content-Disposition",
            credentials: true,
            preflightContinue: false,
            // maxAge: 3600
        });
    }

    private getApiPrefixVersion(): string {

        let prefixVersion = '';
        if (this.apiConf !== undefined) {
            prefixVersion += this.apiConf.prefix.length > 0 ? this.apiConf.prefix : '';
            prefixVersion += this.apiConf.version.length > 0 ?
                (prefixVersion.length > 0 ? '/' : '') + this.apiConf.version : '';
        }
        return prefixVersion;
    }

}
