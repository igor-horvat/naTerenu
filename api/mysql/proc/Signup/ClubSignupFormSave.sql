USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSignupFormSave`;
DELIMITER $$
CREATE PROCEDURE `ClubSignupFormSave`(
    IN _UserID       INT UNSIGNED,
    IN _ClubID       INT UNSIGNED,
    IN _Open         TINYINT UNSIGNED,
    IN _IntroText    VARCHAR(2000),
    IN _Purposes     VARCHAR(200),      -- 'photos_internal,public_web' ('' = none of the optional ones)
    IN _RulesText    TEXT,              -- NULL = keep
    IN _PublicPage   TINYINT UNSIGNED,  -- Clubs.PublicPage: the club's page <web>/k/<slug>
    IN _PageLogo     TINYINT UNSIGNED,
    IN _PageSports   TINYINT UNSIGNED,
    IN _PageGroups   TINYINT UNSIGNED,
    IN _PageContact  TINYINT UNSIGNED,
    IN _Questions    JSON,              -- NULL = keep | [{ QuestionID (0 = new), Kind, Label, Options[], Required }] = the whole list, in order
    IN _OpenGroupIDs VARCHAR(255)       -- NULL = keep | '3,5' = exactly these current groups take new members ('' = none)
)
MyProc:BEGIN
    -- THE CLUB'S SIGN-UP FORM IS SAVED (PLAN §3.3 steps 1-3, §2.6; task 11): THE PRESIDENT OR THE
    -- SECRETARY. One call writes the form's row, the questions (the whole list: a question that is
    -- on it keeps its id, one that is not goes -- old requests keep their answers with the label),
    -- which groups of the current season take new members, and what the public page shows.
    -- THE RULES' VERSION is stamped when the text changes (and by ClubSignupRulesFileSet when the
    -- file does): a 'rules' consent row keeps it.
    -- Codes: 117001 | 117002 | 117003 closed | 117004 paused | 117563 a bad value (an unknown
    --        purpose, more than 20 questions, a question with no label, a choice with fewer than 2
    --        or more than 20 options) | 117505 a group that is not an active group of the current
    --        season | 117010.
    -- Sets: form { ClubID, Open, RulesVersion }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mypurposes VARCHAR(200) DEFAULT REPLACE(TRIM(IFNULL(_Purposes, '')), ' ', '');
    DECLARE myoldrules TEXT DEFAULT NULL;
    DECLARE mycount, myvalid INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubSignupFormSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mypurposes <> '' AND (mypurposes NOT REGEXP '^[a-z_]+(,[a-z_]+){0,5}$' OR EXISTS (
            SELECT 1 FROM JSON_TABLE(CONCAT('["', REPLACE(mypurposes, ',', '","'), '"]'), '$[*]' COLUMNS (`p` VARCHAR(30) PATH '$')) j
            WHERE j.`p` NOT IN ('photos_internal', 'public_web', 'social_media', 'live_stream', 'recording_archive', 'results_names'))) THEN
        SELECT 117563 AS exit_code; LEAVE MyProc;
    END IF;
    IF _Questions IS NOT NULL THEN
        IF JSON_TYPE(_Questions) <> 'ARRAY' OR JSON_LENGTH(_Questions) > 20 OR EXISTS (
            SELECT 1 FROM JSON_TABLE(_Questions, '$[*]' COLUMNS (
                    `Kind` VARCHAR(10) PATH '$.Kind' DEFAULT '""' ON EMPTY,
                    `Label` VARCHAR(400) PATH '$.Label' DEFAULT '""' ON EMPTY,
                    `Options` JSON PATH '$.Options')) j
            WHERE j.`Kind` NOT IN ('text', 'choice', 'yesno') OR TRIM(j.`Label`) = '' OR CHAR_LENGTH(TRIM(j.`Label`)) > 200
               OR (j.`Kind` = 'choice' AND (j.`Options` IS NULL OR JSON_TYPE(j.`Options`) <> 'ARRAY' OR JSON_LENGTH(j.`Options`) < 2 OR JSON_LENGTH(j.`Options`) > 20))) THEN
            SELECT 117563 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF _OpenGroupIDs IS NOT NULL AND _OpenGroupIDs <> '' THEN
        IF _OpenGroupIDs NOT REGEXP '^[0-9]+(,[0-9]+){0,59}$' THEN
            SELECT 117505 AS exit_code; LEAVE MyProc;
        END IF;
        SELECT COUNT(DISTINCT j.`id`), COUNT(DISTINCT g.`GroupID`) INTO mycount, myvalid
            FROM JSON_TABLE(CONCAT('[', _OpenGroupIDs, ']'), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
            LEFT JOIN `ClubGroups` g ON g.`GroupID` = j.`id` AND g.`ClubID` = _ClubID AND g.`Active` = 1
                AND g.`SeasonID` IN (SELECT s.`SeasonID` FROM `Seasons` s WHERE s.`ClubID` = _ClubID AND s.`IsCurrent` = 1);
        IF myvalid <> mycount THEN
            SELECT 117505 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    START TRANSACTION;
    SELECT f.`RulesText` INTO myoldrules FROM `SignupForms` f WHERE f.`ClubID` = _ClubID FOR UPDATE;
    INSERT INTO `SignupForms` (`ClubID`, `Open`, `IntroText`, `ConsentPurposes`, `RulesText`, `RulesVersion`, `PageLogo`, `PageSports`, `PageGroups`, `PageContact`, `UpdatedByUserID`)
        VALUES (_ClubID, IF(IFNULL(_Open, 0) = 1, 1, 0), LEFT(TRIM(IFNULL(_IntroText, '')), 2000), mypurposes, NULLIF(TRIM(IFNULL(_RulesText, '')), ''),
                IF(TRIM(IFNULL(_RulesText, '')) = '', '', DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:%i:%s')),
                IF(IFNULL(_PageLogo, 1) = 1, 1, 0), IF(IFNULL(_PageSports, 1) = 1, 1, 0), IF(IFNULL(_PageGroups, 1) = 1, 1, 0), IF(IFNULL(_PageContact, 1) = 1, 1, 0), _UserID)
        ON DUPLICATE KEY UPDATE
            `Open` = VALUES(`Open`), `IntroText` = VALUES(`IntroText`), `ConsentPurposes` = VALUES(`ConsentPurposes`),
            `RulesVersion` = IF(_RulesText IS NULL OR IFNULL(myoldrules, '') = TRIM(_RulesText), `RulesVersion`, DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:%i:%s')),
            `RulesText` = IF(_RulesText IS NULL, `RulesText`, VALUES(`RulesText`)),
            `PageLogo` = VALUES(`PageLogo`), `PageSports` = VALUES(`PageSports`), `PageGroups` = VALUES(`PageGroups`), `PageContact` = VALUES(`PageContact`),
            `UpdatedByUserID` = _UserID;
    IF _PublicPage IS NOT NULL THEN
        UPDATE `Clubs` SET `PublicPage` = IF(_PublicPage = 1, 1, 0) WHERE `ClubID` = _ClubID;
    END IF;
    IF _Questions IS NOT NULL THEN
        DELETE FROM `SignupQuestions` WHERE `ClubID` = _ClubID AND `QuestionID` NOT IN (
            SELECT x.`QuestionID` FROM (SELECT j.`QuestionID` FROM JSON_TABLE(_Questions, '$[*]' COLUMNS (`QuestionID` INT UNSIGNED PATH '$.QuestionID' DEFAULT '0' ON EMPTY)) j) x);
        UPDATE `SignupQuestions` q
            INNER JOIN JSON_TABLE(_Questions, '$[*]' COLUMNS (
                `Ord` FOR ORDINALITY,
                `QuestionID` INT UNSIGNED PATH '$.QuestionID' DEFAULT '0' ON EMPTY,
                `Kind` VARCHAR(10) PATH '$.Kind',
                `Label` VARCHAR(400) PATH '$.Label',
                `Options` JSON PATH '$.Options',
                `Required` VARCHAR(5) PATH '$.Required' DEFAULT '"0"' ON EMPTY)) j ON j.`QuestionID` = q.`QuestionID`
            SET q.`Ord` = j.`Ord`, q.`Kind` = j.`Kind`, q.`Label` = LEFT(TRIM(j.`Label`), 200), q.`Options` = IF(j.`Kind` = 'choice', j.`Options`, NULL),
                q.`Required` = IF(j.`Required` IN ('1', 'true'), 1, 0)
            WHERE q.`ClubID` = _ClubID;
        INSERT INTO `SignupQuestions` (`ClubID`, `Ord`, `Kind`, `Label`, `Options`, `Required`)
            SELECT _ClubID, j.`Ord`, j.`Kind`, LEFT(TRIM(j.`Label`), 200), IF(j.`Kind` = 'choice', j.`Options`, NULL), IF(j.`Required` IN ('1', 'true'), 1, 0)
            FROM JSON_TABLE(_Questions, '$[*]' COLUMNS (
                `Ord` FOR ORDINALITY,
                `QuestionID` INT UNSIGNED PATH '$.QuestionID' DEFAULT '0' ON EMPTY,
                `Kind` VARCHAR(10) PATH '$.Kind',
                `Label` VARCHAR(400) PATH '$.Label',
                `Options` JSON PATH '$.Options',
                `Required` VARCHAR(5) PATH '$.Required' DEFAULT '"0"' ON EMPTY)) j
            WHERE j.`QuestionID` = 0 OR NOT EXISTS (SELECT 1 FROM `SignupQuestions` q WHERE q.`QuestionID` = j.`QuestionID` AND q.`ClubID` = _ClubID);
    END IF;
    IF _OpenGroupIDs IS NOT NULL THEN
        UPDATE `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
            SET g.`TakesNewMembers` = IF(FIND_IN_SET(g.`GroupID`, _OpenGroupIDs) > 0, 1, 0)
            WHERE g.`ClubID` = _ClubID AND g.`Active` = 1;
    END IF;
    COMMIT;
    SELECT 'form' AS _set, f.`ClubID`, f.`Open`, f.`RulesVersion` FROM `SignupForms` f WHERE f.`ClubID` = _ClubID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
