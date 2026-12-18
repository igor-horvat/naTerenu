USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserMailLangGet`;
DELIMITER $$
CREATE PROCEDURE `UserMailLangGet`(
    IN _UserID INT UNSIGNED,     -- 0 / NULL = look up by e-mail
    IN _Email  VARCHAR(100)
)
MyProc:BEGIN
    -- Which language a mail to this account goes out in (mailChrome.ts: LangID 1 =
    -- English, else Croatian). Internal: called by the API right before it mails, by
    -- the account it is mailing, and it returns nothing but the LangID. An unknown
    -- account is not an error -- it answers no row and the mail is Croatian -- so this
    -- can never tell a form whether an address has an account.
    SELECT u.`LangID`
        FROM `Users` u
        WHERE u.`DeletedAt` IS NULL
          AND ((IFNULL(_UserID, 0) > 0 AND u.`UserID` = _UserID)
               OR (IFNULL(_UserID, 0) = 0 AND u.`Email` = _Email))
        LIMIT 1;
END $$
DELIMITER ;
