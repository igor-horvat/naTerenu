USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberCardIssue`;
DELIMITER $$
CREATE PROCEDURE `MemberCardIssue`(
    IN _UserID     INT UNSIGNED,
    IN _MemberID   INT UNSIGNED,
    IN _Kind       VARCHAR(10),     -- app | print
    IN _Ref        VARCHAR(20),     -- 16 characters of Crockford base32, made by the API (cards/cardRules.ts newRef)
    IN _SecretEnc  VARCHAR(200)     -- the card's key, encrypted by the API with the field key (context 'card:<Ref>')
)
MyProc:BEGIN
    -- THE ONE PLACE A CARD IS MADE (PLAN §4.23 steps 1 and 3; task 78). WHO: MemberCardAccess -- an app card for its holder
    -- (own, full, helper: MemberCardsMine's `missing`, made by the API when the holder opens the cards); a printed card by
    -- own or full (118187 for a helper) or the board (the president, the secretary). Anybody else: 118186 (a 403: nobody
    -- learns a member exists). A member who left gets none (118188). Then ClubWriteCheck (117003 closed, 117004 paused).
    -- Under the member's row lock:
    --   app    AT MOST ONE ACTIVE: an active one is answered as it is (Issued 0), so two phones opening at once make one
    --   print  the active printed card (if any) is CANCELLED ('reprint') and a new one numbered PrintNo + 1 is made: a lost
    --          card stops working the moment its replacement is printed
    -- Sets: card { CardID, ClubID, MemberID, Kind, Ref, SecretEnc, PrintNo, IssuedAt, Issued }.
    DECLARE myclub, mycard, mylock INT UNSIGNED DEFAULT 0;
    DECLARE myboard, myleft, myissued TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mywc INT DEFAULT 0;
    DECLARE myno SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MemberCardIssue: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    IF IFNULL(_Kind, '') NOT IN ('app', 'print') OR IFNULL(_Ref, '') NOT REGEXP '^[0-9A-HJKMNP-TV-Z]{16}$' OR IFNULL(_SecretEnc, '') NOT LIKE 'v%:%' THEN
        SELECT 42244 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MemberCardAccess`(_UserID, _MemberID, myclub, mylevel, myboard, myleft);
    IF myclub = 0 OR (mylevel = '' AND myboard = 0) OR (_Kind = 'app' AND mylevel = '') THEN
        SELECT 118186 AS exit_code; LEAVE MyProc;
    END IF;
    IF _Kind = 'print' AND mylevel NOT IN ('own', 'full') AND myboard = 0 THEN
        SELECT 118187 AS exit_code; LEAVE MyProc;
    END IF;
    IF myleft = 1 THEN
        SELECT 118188 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mywc);
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    START TRANSACTION;
    SELECT m.`MemberID` INTO mylock FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID FOR UPDATE;
    IF _Kind = 'app' THEN
        SELECT k.`CardID` INTO mycard FROM `MemberCards` k WHERE k.`MemberID` = _MemberID AND k.`Kind` = 'app' AND k.`Status` = 'active'
            ORDER BY k.`CardID` DESC LIMIT 1;
        IF IFNULL(mycard, 0) = 0 THEN
            INSERT INTO `MemberCards` (`ClubID`, `MemberID`, `Kind`, `Ref`, `SecretEnc`, `PrintNo`, `IssuedByUserID`, `IssuedByName`)
                VALUES (myclub, _MemberID, 'app', _Ref, _SecretEnc, 0, _UserID, myname);
            SET mycard = LAST_INSERT_ID(), myissued = 1;
        END IF;
    ELSE
        SET myno = IFNULL((SELECT MAX(k.`PrintNo`) FROM `MemberCards` k WHERE k.`MemberID` = _MemberID AND k.`Kind` = 'print'), 0) + 1;
        UPDATE `MemberCards` SET `Status` = 'cancelled', `CancelledAt` = NOW(), `CancelledByUserID` = _UserID, `CancelledByName` = myname,
                `CancelReason` = 'reprint'
            WHERE `MemberID` = _MemberID AND `Kind` = 'print' AND `Status` = 'active';
        INSERT INTO `MemberCards` (`ClubID`, `MemberID`, `Kind`, `Ref`, `SecretEnc`, `PrintNo`, `IssuedByUserID`, `IssuedByName`)
            VALUES (myclub, _MemberID, 'print', _Ref, _SecretEnc, myno, _UserID, myname);
        SET mycard = LAST_INSERT_ID(), myissued = 1;
    END IF;
    COMMIT;
    SELECT 'card' AS _set, k.`CardID`, k.`ClubID`, k.`MemberID`, k.`Kind`, k.`Ref`, k.`SecretEnc`, k.`PrintNo`,
        DATE_FORMAT(k.`IssuedAt`, '%Y-%m-%d %H:%i') AS `IssuedAt`, myissued AS `Issued`
        FROM `MemberCards` k WHERE k.`CardID` = mycard;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
