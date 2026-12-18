USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminBooksConfirmSet`;
DELIMITER $$
CREATE PROCEDURE `AdminBooksConfirmSet`(
    IN _ActorUserID INT UNSIGNED,
    IN _Book        VARCHAR(10),      -- 'cash' (knjiga blagajne) | 'receipts' (knjiga primitaka i izdataka)
    IN _Version     VARCHAR(60)       -- the version of the book's columns the accountant confirmed; '' = a draft again
)
MyProc:BEGIN
    -- THE BOOKS' "NACRT" SWITCH (task 23; PLAN §4.14 step 6, §10 step 4): our admin records that the club's accountant has
    -- confirmed THIS version of a book's columns (api/src/modules/core/books/definitions/). AppConfig books_confirmed_<book> holds
    -- it; ClubTreasuryBooksGet reads it, and a book prints "NACRT" while the stored version is not the definition's (a later
    -- change of the columns raises the version, so the book is a draft again by itself). The API sends only '' or the CURRENT
    -- version (the client says yes / no); confirming is behind the step-up and audited (books.confirm). Staff only (115202), as
    -- AdminFlagsSet. Makes the row on the first use. Answers the set confirm { ConfigKey, Before, After }.
    DECLARE myrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE mykey VARCHAR(60) DEFAULT '';
    DECLARE mybefore VARCHAR(200) DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 LIMIT 1;
    IF myrole IS NULL OR myrole > 1 THEN
        SELECT 115202 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Book, '') NOT IN ('cash', 'receipts') OR CHAR_LENGTH(IFNULL(_Version, '')) > 60 THEN
        SELECT 117953 AS exit_code; LEAVE MyProc;
    END IF;
    SET mykey = CONCAT('books_confirmed_', _Book);
    SELECT `ConfigValue` INTO mybefore FROM `AppConfig` WHERE `ConfigKey` = mykey LIMIT 1;
    INSERT INTO `AppConfig` (`ConfigKey`, `ConfigValue`) VALUES (mykey, IFNULL(_Version, ''))
        ON DUPLICATE KEY UPDATE `ConfigValue` = VALUES(`ConfigValue`);
    SELECT 'confirm' AS _set, mykey AS `ConfigKey`, IFNULL(mybefore, '') AS `Before`, IFNULL(_Version, '') AS `After`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
