import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Matches, Min } from 'class-validator';

/**
 * The membership card's DTOs (task 78; PLAN §4.23). Codes 42244-42246 (errorCode.service.ts). No id here reaches another
 * club's data: every proc asks MemberCardAccess (own, a guardian, a helper; the board) or AttendanceAccessCheck with the
 * token's user.
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export class CardIdParam {
    @Type(() => Number) @IsInt({ message: '42246' }) @Min(1, { message: '42246' })
    CardID!: number;
}

export class CardMemberIdParam {
    @Type(() => Number) @IsInt({ message: '42246' }) @Min(1, { message: '42246' })
    MemberID!: number;
}

/** Why a card is cancelled: lost (izgubljena), renewed (an app card made anew: "Nova iskaznica"), left (the board: the member left). */
export class CardCancelDto {
    @IsIn(['lost', 'renewed', 'left'], { message: '42245' })
    Reason!: string;
}

export class CardPdfQuery {
    @IsOptional() @IsIn(['hr', 'en'], { message: '42246' })
    Lang?: string;
}

export class CardSheetQuery {
    @Matches(DAY, { message: '42246' })
    Date!: string;
}
