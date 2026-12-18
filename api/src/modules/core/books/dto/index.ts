import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Matches, Min } from 'class-validator';

import { BOOK_IDS } from '../definitions';

/**
 * The DTOs of the books (task 23). Codes 42183-42185 (errorCode.service.ts). The proc checks the period again (117952: one
 * calendar year) and who asks (TreasuryAccess); no id here reaches another club's data.
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export class BooksQuery {
    @Matches(DAY, { message: '42183' })
    From!: string;

    @Matches(DAY, { message: '42183' })
    To!: string;

    @IsOptional() @IsIn(['hr', 'en'], { message: '42183' })
    Lang?: 'hr' | 'en';
}

export class BookFileParam {
    @Type(() => Number) @IsInt({ message: '42184' }) @Min(1, { message: '42184' })
    ClubID!: number;

    @IsIn([...BOOK_IDS], { message: '42184' })
    Book!: 'cash' | 'receipts';
}

export class BookFileQuery extends BooksQuery {
    @IsIn(['pdf', 'xlsx'], { message: '42185' })
    Format!: 'pdf' | 'xlsx';
}

export class BookIdParam {
    @IsIn([...BOOK_IDS], { message: '42184' })
    Book!: 'cash' | 'receipts';
}

/** Our admin: 1 = the club's accountant confirmed the CURRENT columns of the book (the API stores the definition's version), 0 = "Nacrt" again. */
export class BookConfirmDto {
    @IsIn([0, 1], { message: '42185' })
    Confirmed!: 0 | 1;
}
