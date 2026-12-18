import { afterAll, describe, expect, it } from '@jest/globals';
import { ArgumentMetadata, HttpException, HttpStatus } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsArray, IsOptional, IsString, ValidateNested } from 'class-validator';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { AttendanceSaveDto } from '../modules/core/attendance/dto/attendance.dto';
import { apiPackageVersion } from './globals.controller';
import { globalValidationPipe } from './validationPipe';

// ---- test DTOs: five levels deep, an object and arrays of objects -------------------
// (Test-only codes, 9990x: bin/CheckErrorCodes.sh leaves *.spec.ts out.)
// body -> Items -> [1] -> Leaves -> [1] -> Tips -> [0] -> Text is the deepest field.

class TipDto {
    @IsString({ message: '99904' })
    Text!: string;
}

class LeafDto {
    @IsString({ message: '99903' })
    Tag!: string;

    @IsOptional() @IsArray({ message: '99903' })
    @ValidateNested({ each: true }) @Type(() => TipDto)
    Tips?: TipDto[];
}

class ItemDto {
    @IsString({ message: '99902' })
    Label!: string;

    @IsOptional() @IsArray({ message: '99902' })
    @ValidateNested({ each: true }) @Type(() => LeafDto)
    Leaves?: LeafDto[];
}

class BodyDto {
    @IsString({ message: '99901' })
    Name!: string;

    @IsOptional() @ValidateNested() @Type(() => ItemDto)
    Child?: ItemDto;

    @IsOptional() @IsArray({ message: '99901' })
    @ValidateNested({ each: true }) @Type(() => ItemDto)
    Items?: ItemDto[];
}

/**
 * The global pipe exactly as main.ts installs it (GlobalController.setGlobalPipes; task 30,
 * weAndMe's validationPipe.ts): an unknown property is 4041 at ANY depth (never
 * class-validator's English sentence), any other failure is the DTO's own code at ANY depth
 * (the first one, depth first), and every refusal is a 406.
 */
describe('globalValidationPipe', () => {
    const pipe = globalValidationPipe();
    const meta = (metatype: ArgumentMetadata['metatype']): ArgumentMetadata => ({ type: 'body', metatype, data: '' });
    const outcome = async (body: unknown, metatype: ArgumentMetadata['metatype'] = BodyDto): Promise<string> => {
        try {
            await pipe.transform(body, meta(metatype));
            return 'accepted';
        } catch (e) {
            if (!(e instanceof HttpException)) { return 'other'; }
            expect(e.getStatus()).toBe(HttpStatus.NOT_ACCEPTABLE);
            return e.message;
        }
    };
    const ok = {
        Name: 'n',
        Child: { Label: 'c', Leaves: [{ Tag: 't' }] },
        Items: [{ Label: 'a' }, { Label: 'b', Leaves: [{ Tag: 'u' }, { Tag: 'v', Tips: [{ Text: 'x' }] }] }],
    };
    // Items[1].Leaves[1] with something changed: four levels down, its Tips five.
    const deep = (leaf: Record<string, unknown>) => ({
        ...ok,
        Items: [ok.Items[0], { Label: 'b', Leaves: [{ Tag: 'u' }, leaf] }],
    });

    it('a body the DTO declares passes, turned into the DTO classes all the way down', async () => {
        expect(await outcome(ok)).toBe('accepted');
        const out = await pipe.transform(ok, meta(BodyDto)) as BodyDto;
        expect(out).toBeInstanceOf(BodyDto);
        expect(out.Items?.[1]).toBeInstanceOf(ItemDto);
        expect(out.Items?.[1].Leaves?.[0]).toBeInstanceOf(LeafDto);
        expect(out.Items?.[1].Leaves?.[1].Tips?.[0]).toBeInstanceOf(TipDto);
    });

    it('an unknown property is 4041 at the top', async () => {
        expect(await outcome({ ...ok, Extra: 1 })).toBe('4041');
    });

    it('... in a nested object, an array element, and two levels down and more', async () => {
        expect(await outcome({ ...ok, Child: { ...ok.Child, Extra: 1 } })).toBe('4041');
        expect(await outcome({ ...ok, Items: [{ Label: 'a' }, { Label: 'b', Extra: 1 }] })).toBe('4041');
        expect(await outcome({ ...ok, Child: { Label: 'c', Leaves: [{ Tag: 't', Extra: 1 }] } })).toBe('4041');
        expect(await outcome({ ...ok, Items: [{ Label: 'b', Leaves: [{ Tag: 'u' }, { Tag: 'v', Extra: 1 }] }] })).toBe('4041');
        expect(await outcome(deep({ Tag: 'v', Tips: [{ Text: 'x', Extra: 1 }] }))).toBe('4041');
    });

    it('4041 wins over another failure in the same body', async () => {
        expect(await outcome({ Name: 7, Items: [{ Label: 'b', Extra: 1 }] })).toBe('4041');
    });

    it('any other failure is the DTO\'s own code, down to an array element\'s field', async () => {
        expect(await outcome({ ...ok, Name: 7 })).toBe('99901');
        expect(await outcome({ ...ok, Child: { Label: 7 } })).toBe('99902');
        expect(await outcome({ ...ok, Items: [{ Label: 7 }] })).toBe('99902');
    });

    it('four levels down and more it is still the DTO\'s code, never the generic 4000', async () => {
        // body -> Child -> Leaves -> [0] -> Tag is four levels (weAndMe's pipe read three until
        // its task 34 and answered 4000 here; Na Terenu's inline pipe already walked them all).
        expect(await outcome({ ...ok, Child: { Label: 'c', Leaves: [{ Tag: 7 }] } })).toBe('99903');
        expect(await outcome(deep({ Tag: 7 }))).toBe('99903');
        expect(await outcome(deep({ Tag: 'v', Tips: 'no' }))).toBe('99903');
        // Five: body -> Items -> [1] -> Leaves -> [1] -> Tips -> [0] -> Text.
        expect(await outcome(deep({ Tag: 'v', Tips: [{ Text: 7 }] }))).toBe('99904');
        expect(await outcome(deep({ Tag: 'v', Tips: [{ Text: 'x' }, {}] }))).toBe('99904');
    });

    it('two failures: the first one depth first, in the DTO\'s order of fields and the array\'s order', async () => {
        expect(await outcome({ ...deep({ Tag: 7 }), Name: 7 })).toBe('99901');
        expect(await outcome({ ...ok, Items: [{ Label: 'a', Leaves: [{ Tag: 7 }] }, { Label: 7 }] })).toBe('99903');
        expect(await outcome({ ...ok, Items: [{ Label: 'a', Leaves: [{ Tag: 'u', Tips: [{ Text: 7 }] }] }, { Label: 7 }] })).toBe('99904');
    });

    it('a real DTO: an attendance batch from a phone that was offline -- a stray key in a tap is 4041, a bad tap its 42136', async () => {
        const tap = { MemberID: 5, Status: 'present', TappedAt: '2026-11-12T17:05:03.123Z' };
        expect(await outcome({ Date: '2026-11-12', Marks: [tap] }, AttendanceSaveDto)).toBe('accepted');
        expect(await outcome({ Date: '2026-11-12', Marks: [tap, { ...tap, ClubID: 1 }] }, AttendanceSaveDto)).toBe('4041');
        expect(await outcome({ Date: '2026-11-12', Marks: [tap, { ...tap, Status: 'maybe' }] }, AttendanceSaveDto)).toBe('42136');
        expect(await outcome({ Date: '12.11.2026.', Marks: [tap] }, AttendanceSaveDto)).toBe('42136');
    });
});

/**
 * Swagger's and GET /health's version is api/package.json's, read at runtime
 * (bin/syncVersion.js no longer writes it into the code), so it is APPVERSION.txt's.
 */
describe('apiPackageVersion', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'naterenu-apiversion-'));
    afterAll(() => { fs.rmSync(tmp, { recursive: true, force: true }); });

    it('is APPVERSION.txt here (src/_globals -> api/package.json)', () => {
        const appVersion = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'APPVERSION.txt'), 'utf8').trim();
        expect(apiPackageVersion()).toBe(appVersion);
    });

    it('finds package.json beside main.js, as on the server (<home>/running/), not the home\'s', () => {
        const running = path.join(tmp, 'running');
        fs.mkdirSync(path.join(running, '_globals'), { recursive: true });
        fs.writeFileSync(path.join(running, 'package.json'), JSON.stringify({ version: '9.8.7' }));
        fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({ version: '1.1.1' }));
        expect(apiPackageVersion(path.join(running, '_globals'))).toBe('9.8.7');
    });

    it('two levels up when the build folder has none (api/dist/_globals -> api/package.json)', () => {
        const api = path.join(tmp, 'api');
        fs.mkdirSync(path.join(api, 'dist', '_globals'), { recursive: true });
        fs.writeFileSync(path.join(api, 'package.json'), JSON.stringify({ version: '2.3.4' }));
        expect(apiPackageVersion(path.join(api, 'dist', '_globals'))).toBe('2.3.4');
    });

    it('0.0.0 when there is none (or no version in it)', () => {
        const lonely = path.join(tmp, 'a', 'b', 'c');
        fs.mkdirSync(lonely, { recursive: true });
        expect(apiPackageVersion(lonely)).toBe('0.0.0');
        fs.writeFileSync(path.join(tmp, 'a', 'b', 'package.json'), '{ "name": "no-version" }');
        expect(apiPackageVersion(lonely)).toBe('0.0.0');
    });
});
