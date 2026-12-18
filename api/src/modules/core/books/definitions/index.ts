import { type BookDefinition, type BookId } from './bookDefinition';
import { KNJIGA_BLAGAJNE } from './knjigaBlagajne';
import { KNJIGA_PRIMITAKA_I_IZDATAKA } from './knjigaPrimitakaIzdataka';

export * from './bookDefinition';
export { KNJIGA_BLAGAJNE } from './knjigaBlagajne';
export { KNJIGA_PRIMITAKA_I_IZDATAKA } from './knjigaPrimitakaIzdataka';

/** The two books of a single-entry club, by id (task 23). Each is its own definition file in this folder. */
export const BOOKS: Readonly<Record<BookId, BookDefinition>> = Object.freeze({ cash: KNJIGA_BLAGAJNE, receipts: KNJIGA_PRIMITAKA_I_IZDATAKA });
