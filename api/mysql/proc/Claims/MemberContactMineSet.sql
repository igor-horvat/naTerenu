USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberContactMineSet`;
DELIMITER $$
CREATE PROCEDURE `MemberContactMineSet`(
    IN _UserID     INT UNSIGNED,
    IN _MemberID   INT UNSIGNED,
    IN _Phone      VARCHAR(20),     -- NULL = keep
    IN _Email      VARCHAR(100),    -- NULL = keep
    IN _Address    VARCHAR(200),    -- NULL = keep (the member's address)
    IN _PostalCode VARCHAR(10),
    IN _City       VARCHAR(80)
)
MyProc:BEGIN
    -- A GUARDIAN'S CONTACT DETAILS CHANGE AT ONCE (PLAN §4.1 step 6: "they are the guardian's
    -- own"; task 10): a guardian (MemberAccessCheck 'full') or the member themself ('own') changes
    --   * THEIR OWN contact row of the member (MemberContacts.UserID = the caller: the phone and the
    --     e-mail the coach reaches them on) -- made on the first change when the club had none;
    --   * the member's address (not a statutory field).
    -- Never another adult's row: two adults of one child do not see or touch each other's contacts.
    -- The statutory fields are NOT changed here: MemberRequestCreate (a correction the secretary accepts).
    -- Codes: 117501 | 117302 a helper | 117003 | 117004 | 117010.
    -- Sets: contact { MemberID, ClubID, ContactID }.
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myclub, mycontact INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myperson INT UNSIGNED DEFAULT NULL;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MemberContactMineSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `MemberAccessCheck`(_UserID, _MemberID, mylevel, myclub);
    IF mylevel = '' THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    IF mylevel = 'helper' THEN
        SELECT 117302 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT m.`PersonID` INTO myperson FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    SELECT k.`ContactID` INTO mycontact FROM `MemberContacts` k WHERE k.`MemberID` = _MemberID AND k.`UserID` = _UserID ORDER BY k.`Ord` LIMIT 1;
    START TRANSACTION;
    UPDATE `ClubMembers` SET
        `Address` = IF(_Address IS NULL, `Address`, LEFT(TRIM(_Address), 200)),
        `PostalCode` = IF(_PostalCode IS NULL, `PostalCode`, LEFT(TRIM(_PostalCode), 10)),
        `City` = IF(_City IS NULL, `City`, LEFT(TRIM(_City), 80))
        WHERE `MemberID` = _MemberID;
    IF IFNULL(mycontact, 0) > 0 THEN
        UPDATE `MemberContacts` SET
            `Phone` = IF(_Phone IS NULL, `Phone`, LEFT(TRIM(_Phone), 20)),
            `Email` = IF(_Email IS NULL, `Email`, LEFT(LOWER(TRIM(_Email)), 100))
            WHERE `ContactID` = mycontact;
    ELSEIF _Phone IS NOT NULL OR _Email IS NOT NULL THEN
        INSERT INTO `MemberContacts` (`MemberID`, `Ord`, `Name`, `Relation`, `Email`, `Phone`, `IsPayer`, `UserID`)
            SELECT _MemberID, IFNULL((SELECT MAX(k.`Ord`) FROM `MemberContacts` k WHERE k.`MemberID` = _MemberID), 0) + 1,
                   LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100),
                   IF(mylevel = 'own', 'self', IFNULL((SELECT g.`Relation` FROM `Guardians` g
                        WHERE g.`ChildPersonID` = myperson AND g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL LIMIT 1), 'other')),
                   LEFT(LOWER(TRIM(IFNULL(_Email, u.`Email`))), 100), LEFT(TRIM(IFNULL(_Phone, '')), 20), 0, _UserID
            FROM `Users` u WHERE u.`UserID` = _UserID;
        SET mycontact = LAST_INSERT_ID();
    END IF;
    COMMIT;
    SELECT 'contact' AS _set, _MemberID AS `MemberID`, myclub AS `ClubID`, mycontact AS `ContactID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
