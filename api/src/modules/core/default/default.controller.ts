import { Response } from 'express';
import { Logger, Controller, Res, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { plainToInstance } from 'class-transformer';

import { Public, RequestID } from '../../../common/decorators';

import { DefaultService } from './default.service';
import { UserService } from '../user/user.service';

import { LanguageEntity, ThemeEntity } from './entity';

@ApiTags('defaults')
@Controller('defaults')
export class DefaultController {

    constructor(
        private defaultService: DefaultService,
        private userService: UserService,
    ) { }
    private readonly logger = new Logger(DefaultController.name);

    @Get('/languages')
    @Public()
    @ApiOkResponse({ description: 'Return all languages', type: LanguageEntity })
    async getLanguages(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET languages' });

        const retData = await this.defaultService.languagesGet(requestID);
        const languagesRet = plainToInstance(LanguageEntity, retData['data'][0]);

        this.logger.log({ requestID, message: '|data returned ' + String(languagesRet.length) });

        res.json(languagesRet);
    }

    @Get('/themes')
    @Public()
    @ApiOkResponse({ description: 'Return all themes', type: ThemeEntity })
    async getThemes(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET themes' });

        const retData = await this.defaultService.themesGet(requestID);
        const themesRet = plainToInstance(ThemeEntity, retData['data'][0]);

        this.logger.log({ requestID, message: '|data returned ' + String(themesRet.length) });

        res.json(themesRet);
    }

    @Get('/appconfig')
    @Public()
    @ApiOkResponse({ description: 'Return app config key/value pairs' })
    async getAppConfig(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET appconfig' });

        const retData = await this.userService.appConfigGet(requestID);
        const rows = retData['data'][0] as { ConfigKey: string; ConfigValue: string }[];
        const config: Record<string, string> = {};
        rows?.forEach((r) => { config[r.ConfigKey] = r.ConfigValue; });

        this.logger.log({ requestID, message: '|data returned' });

        res.json(config);
    }

}
