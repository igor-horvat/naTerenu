USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyCardsGet`;
DELIMITER $$
CREATE PROCEDURE `AssemblyCardsGet`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED
)
MyProc:BEGIN
    -- THE CARDS OF A SESSION'S ROLL, FOR THE API ALONE (task 82; PLAN §4.27 step 1: presence by the member's card, task 78): the desk
    -- (118266). The API decrypts each key and checks the code read at the desk (cardRules.ts verifyCode) -- the keys never leave the
    -- API, the answer to the desk is the member found. Sets: cards [{ CardID, MemberID, Kind, Ref, SecretEnc }] (active), cancelled
    -- [{ Ref, MemberID }].
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `AssemblyAccess`(_UserID, _VoteID, myclub, mycode, myboard, myenter, mydesk, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mydesk = 0 THEN
        SELECT 118266 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'cards' AS _set, c.`CardID`, c.`MemberID`, c.`Kind`, c.`Ref`, c.`SecretEnc`
        FROM `MemberCards` c INNER JOIN `VoteRoll` r ON r.`VoteID` = _VoteID AND r.`MemberID` = c.`MemberID`
        WHERE c.`ClubID` = myclub AND c.`Status` = 'active';
    SELECT 'cancelled' AS _set, c.`Ref`, c.`MemberID`
        FROM `MemberCards` c INNER JOIN `VoteRoll` r ON r.`VoteID` = _VoteID AND r.`MemberID` = c.`MemberID`
        WHERE c.`ClubID` = myclub AND c.`Status` = 'cancelled';
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
