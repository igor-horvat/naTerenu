import { describe, expect, it } from '@jest/globals';

import { closedLikeEof } from './throwawayMysql.helperspec';

/**
 * (Task 33, weAndMe's spec.) The throwaway MySQL joins many .sql files into one mysql client's input; each file must end as the client
 * would end it at the end of its input. Needs no MySQL.
 */
describe('closedLikeEof (joining .sql files for one mysql client)', () => {
    it('a table file whose last statement has no ; gets one', () => {
        expect(closedLikeEof('CREATE TABLE `T` (\n  `A` int\n) ENGINE = InnoDB')).toBe('CREATE TABLE `T` (\n  `A` int\n) ENGINE = InnoDB\n;\n');
    });

    it('a file that already ends its statement is left alone, comments after it included', () => {
        expect(closedLikeEof('CREATE TABLE `T` (`A` int);\n')).toBe('CREATE TABLE `T` (`A` int);\n');
        expect(closedLikeEof('INSERT INTO `T` VALUES (1);\n-- seeded here; see the header\n')).toBe('INSERT INTO `T` VALUES (1);\n-- seeded here; see the header\n');
        expect(closedLikeEof('DROP PROCEDURE IF EXISTS `Gone`;\n\n-- REMOVED at DB v6.\n')).toBe('DROP PROCEDURE IF EXISTS `Gone`;\n\n-- REMOVED at DB v6.\n');
    });

    it('a procedure file closed the usual way is left alone', () => {
        const text = 'DROP PROCEDURE IF EXISTS `P`;\nDELIMITER $$\nCREATE PROCEDURE `P`()\nBEGIN\n  SELECT 1;\nEND $$\nDELIMITER ;\n';
        expect(closedLikeEof(text)).toBe(text);
    });

    it('a procedure file ending in a bare END gets its $$ and DELIMITER ; back', () => {
        const text = 'DELIMITER $$\nCREATE PROCEDURE `P`()\nBEGIN\n  SELECT 1;\nEND';
        expect(closedLikeEof(text)).toBe(`${text}\n$$\nDELIMITER ;\n`);
    });

    it('a procedure file that ends its body with $$ but leaves the delimiter on gets DELIMITER ; only', () => {
        const text = 'DELIMITER $$\nCREATE PROCEDURE `P`()\nBEGIN\n  SELECT 1;\nEND $$\n';
        expect(closedLikeEof(text)).toBe(`${text}DELIMITER ;\n`);
    });
});
