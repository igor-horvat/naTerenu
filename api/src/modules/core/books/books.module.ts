import { Logger, Module } from '@nestjs/common';

import { BooksController } from './books.controller';
import { BooksService } from './books.service';

/**
 * The books of a single-entry club (task 23; PLAN §4.14 step 6, §5.9): knjiga blagajne and knjiga primitaka i izdataka from the
 * treasury's entries, as PDF and Excel, "Nacrt" until the accountant's confirmation is recorded. THE COLUMNS ARE ONE FILE PER BOOK
 * (definitions/); the rows, the carried balance, the totals and the checks are booksRules.ts.
 */
@Module({
    controllers: [BooksController],
    providers: [BooksService, Logger],
})
export class CoreBooksModule { }
