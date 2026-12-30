USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberConsentSet`;
DELIMITER $$
CREATE PROCEDURE `MemberConsentSet`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED,
    IN _Items    JSON,             -- [{ Purpose, Given: 0 | 1, Version }] -- the versions are stamped by the API
    IN _DeviceID VARCHAR(36),      -- the session's device
    IN _AppName  VARCHAR(10),
    IN _Locale   VARCHAR(5)
)
MyProc:BEGIN
    -- A CONSENT IS GIVEN OR REVOKED IN ☰ -> PRIVOLE (PLAN §3.3 step 3; task 11). EVERY CHANGE ADDS
    -- A ROW; NOTHING IS EVER UPDATED OR DELETED (the table's rule). An item that says what the
    -- newest row of its purpose already says, for the same text version, adds nothing (a double tap).
    -- WHO MAY SIGN (MemberAccessCheck, the level from the token's user; signupRules.ts maySignConsent):
    --   full    A GUARDIAN (mama, tata, skrbnik) of a member UNDER 18: yes
    --   helper  pratnja: NEVER (117302, a 403)
    --   own     the member themself: only OF FULL AGE. A 16-17-year-old with an own account does
    --           not sign: the guardian does (117573; PLAN §3.3, until the lawyer says otherwise)
    --   full    for a member of full age (the guardians were kept on after 18): no, the member
    --           signs for themself (117574)
    -- REVOKING IS ALWAYS POSSIBLE for who may sign: no club status stops it (a paused or closed
    -- club still holds the photos). 'notice' and 'rules' can only be confirmed (Given 1).
    -- 'minor_vote' (task 80; PLAN §4.25 step 6): A PARENT'S WRITTEN CONSENT TO A MINOR'S VOTE in the club's
    -- bodies (Zakon o udrugama čl. 17(4)) -- only for a member aged 14-17 by the record's date of birth
    -- (118241); the guardian signs it (an own account under 18 does not: 117573). The roll reads it through
    -- MemberConsentCheck when a vote is called (VoteRollFill).
    -- 'volunteering' (task 83; PLAN §4.28 step 3): THE LEGAL REPRESENTATIVE'S WRITTEN CONSENT TO A MINOR'S VOLUNTEERING (Zakon o
    -- volonterstvu čl. 12(1) from 15, čl. 13(2) under 15) -- only for a member under 18 by the record's date of birth (118309); the
    -- guardian signs it. VolunteerAgeCheck reads it through MemberConsentCheck (or the board's note of a signed paper).
    -- Codes: 117501 not your member | 117302 | 117573 | 117574 | 117575 a bad item | 118241 | 118309 | 117010.
    -- Sets: result { MemberID, ClubID, Written }.
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mybirth DATE DEFAULT NULL;
    DECLARE myadult TINYINT UNSIGNED DEFAULT 0;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mywritten INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MemberConsentSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `MemberAccessCheck`(_UserID, _MemberID, mylevel, myclub);
    IF mylevel = '' OR NOT EXISTS (SELECT 1 FROM `Clubs` c WHERE c.`ClubID` = myclub AND c.`Status` IN ('active', 'paused')) THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    IF mylevel = 'helper' THEN
        SELECT 117302 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT m.`BirthDate` INTO mybirth FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    -- Of full age: 18 by the record's date of birth. No date on the record of somebody with an own
    -- account means an adult member (a child's own account needs a date: the claim's rule).
    SET myadult = IF(mybirth IS NULL, IF(mylevel = 'own', 1, 0), IF(TIMESTAMPDIFF(YEAR, mybirth, CURDATE()) >= 18, 1, 0));
    IF mylevel = 'own' AND myadult = 0 THEN
        SELECT 117573 AS exit_code; LEAVE MyProc;
    END IF;
    IF mylevel = 'full' AND myadult = 1 THEN
        SELECT 117574 AS exit_code; LEAVE MyProc;
    END IF;
    IF _Items IS NULL OR JSON_TYPE(_Items) <> 'ARRAY' OR JSON_LENGTH(_Items) = 0 OR JSON_LENGTH(_Items) > 9 OR EXISTS (
        SELECT 1 FROM JSON_TABLE(_Items, '$[*]' COLUMNS (`Purpose` VARCHAR(30) PATH '$.Purpose', `Given` INT PATH '$.Given')) j
        WHERE j.`Purpose` IS NULL OR j.`Given` IS NULL OR j.`Given` NOT IN (0, 1)
           OR j.`Purpose` NOT IN ('notice', 'rules', 'photos_internal', 'public_web', 'social_media', 'live_stream', 'recording_archive', 'results_names',
                                  'minor_vote', 'volunteering')
           OR (j.`Purpose` IN ('notice', 'rules') AND j.`Given` <> 1))
       OR (SELECT COUNT(DISTINCT j.`Purpose`) FROM JSON_TABLE(_Items, '$[*]' COLUMNS (`Purpose` VARCHAR(30) PATH '$.Purpose')) j) <> JSON_LENGTH(_Items) THEN
        SELECT 117575 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM JSON_TABLE(_Items, '$[*]' COLUMNS (`Purpose` VARCHAR(30) PATH '$.Purpose')) j WHERE j.`Purpose` = 'minor_vote')
       AND (mybirth IS NULL OR TIMESTAMPDIFF(YEAR, mybirth, CURDATE()) NOT BETWEEN 14 AND 17) THEN
        SELECT 118241 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM JSON_TABLE(_Items, '$[*]' COLUMNS (`Purpose` VARCHAR(30) PATH '$.Purpose')) j WHERE j.`Purpose` = 'volunteering')
       AND (mybirth IS NULL OR TIMESTAMPDIFF(YEAR, mybirth, CURDATE()) >= 18) THEN
        SELECT 118309 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    INSERT INTO `MemberConsents` (`MemberID`, `ClubID`, `Purpose`, `Given`, `TextVersion`, `SignedByUserID`, `SignedByName`, `SignedAs`,
                                  `DeviceID`, `AppName`, `Locale`, `Source`)
        SELECT _MemberID, myclub, j.`Purpose`, j.`Given`, LEFT(IFNULL(j.`Version`, ''), 20), _UserID, mybyname, IF(mylevel = 'own', 'self', 'guardian'),
               LEFT(IFNULL(_DeviceID, ''), 36), LEFT(IFNULL(_AppName, ''), 10), LEFT(IFNULL(_Locale, ''), 5), 'app'
        FROM JSON_TABLE(_Items, '$[*]' COLUMNS (
            `Ord` FOR ORDINALITY,
            `Purpose` VARCHAR(30) PATH '$.Purpose',
            `Given` INT PATH '$.Given',
            `Version` VARCHAR(40) PATH '$.Version' DEFAULT '""' ON EMPTY)) j
        WHERE NOT EXISTS (
            SELECT 1 FROM `MemberConsents` c
            WHERE c.`ConsentID` = (SELECT MAX(o.`ConsentID`) FROM `MemberConsents` o WHERE o.`MemberID` = _MemberID AND o.`Purpose` = j.`Purpose` COLLATE utf8mb4_unicode_ci)
              AND c.`Given` = j.`Given` AND c.`TextVersion` = LEFT(IFNULL(j.`Version`, ''), 20) COLLATE utf8mb4_unicode_ci)
        ORDER BY j.`Ord`;
    SET mywritten = ROW_COUNT();
    COMMIT;
    SELECT 'result' AS _set, _MemberID AS `MemberID`, myclub AS `ClubID`, mywritten AS `Written`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
