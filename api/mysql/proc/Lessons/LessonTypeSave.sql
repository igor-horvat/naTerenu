USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LessonTypeSave`;
DELIMITER $$
CREATE PROCEDURE `LessonTypeSave`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _TypeID      INT UNSIGNED,       -- 0 = a new type
    IN _CoachUserID INT UNSIGNED,       -- whose type: a coach, or 0 = the club's, for every coach who gives lessons
    IN _Name        VARCHAR(60),        -- 'Privatni sat 60 min', 'Sat u paru'
    IN _Minutes     SMALLINT UNSIGNED,  -- 15..240, by 15
    IN _MaxPlayers  TINYINT UNSIGNED,   -- 1..4
    IN _PriceCents  INT UNSIGNED,       -- per player, 0..100000 (0 = free)
    IN _Active      TINYINT UNSIGNED,
    IN _Offers      JSON                -- the packs: [{"OfferID": 3, "Lessons": 5, "PriceCents": 15000, "ValidWeeks": 8}], at most 5
)
MyProc:BEGIN
    -- A LESSON TYPE AND ITS PACKS (PLAN §4.19 step 2; task 72). WHO: a coach of the club for their OWN types (CoachUserID = the
    -- coach); the board -- president, treasurer, secretary -- for any coach's and for the club's (CoachUserID NULL: every coach who
    -- gives lessons offers it). The packs are the type's offers: N lessons (2..50) for a price (0..10 000,00 EUR), valid for N weeks
    -- (1..104) from the purchase; an offer left out of the list is no longer sold (Active 0) -- a pack bought keeps its own lessons,
    -- price and date. A change never touches what was booked or bought: a lesson freezes its type's name, length and price.
    -- lessonRules.ts typeRefusal is the twin of the checks.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 118035-118037 | 118084 not a coach of the club | 118085 no such type for you
    --        | 118086 the values. Sets: type { TypeID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mytype INT UNSIGNED DEFAULT IFNULL(_TypeID, 0);
    DECLARE myowner INT UNSIGNED DEFAULT NULL;
    DECLARE mycoachid INT UNSIGNED DEFAULT NULLIF(IFNULL(_CoachUserID, 0), 0);
    DECLARE mycoachname VARCHAR(101) DEFAULT '';
    DECLARE myname VARCHAR(60) DEFAULT LEFT(TRIM(IFNULL(_Name, '')), 60);
    DECLARE myn INT DEFAULT 0;
    DECLARE myfoundtype TINYINT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LessonTypeSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    SET myboard = IF(mypres = 1 OR mytreas = 1 OR mysec = 1, 1, 0);
    IF myboard = 0 AND (mycoach = 0 OR NOT (mycoachid <=> _UserID)) THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    IF mytype > 0 THEN
        SELECT 1, t.`CoachUserID` INTO myfoundtype, myowner FROM `LessonTypes` t WHERE t.`TypeID` = mytype AND t.`ClubID` = _ClubID LIMIT 1;
        IF myfoundtype = 0 OR (myboard = 0 AND NOT (myowner <=> _UserID)) THEN
            SELECT 118085 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    CALL `ClubFeatureWriteCheck`(_ClubID, 'lessons', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'lessons', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mycoachid IS NOT NULL THEN
        SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mycoachname
            FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL
            WHERE r.`ClubID` = _ClubID AND r.`UserID` = mycoachid AND r.`Role` = 'coach' AND r.`Active` = 1 LIMIT 1;
        IF IFNULL(mycoachname, '') = '' THEN
            SELECT 118084 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF CHAR_LENGTH(myname) < 2 OR _Minutes IS NULL OR _Minutes < 15 OR _Minutes > 240 OR MOD(_Minutes, 15) <> 0
       OR _MaxPlayers IS NULL OR _MaxPlayers < 1 OR _MaxPlayers > 4 OR _PriceCents IS NULL OR _PriceCents > 100000
       OR (_Offers IS NOT NULL AND JSON_TYPE(_Offers) <> 'ARRAY') OR (_Offers IS NOT NULL AND JSON_LENGTH(_Offers) > 5) THEN
        SELECT 118086 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpLessonOffers`;
    CREATE TEMPORARY TABLE `tmpLessonOffers` (
        `Ord`        tinyint UNSIGNED NOT NULL,
        `OfferID`    int UNSIGNED NULL DEFAULT NULL,
        `Lessons`    int NULL DEFAULT NULL,
        `PriceCents` int NULL DEFAULT NULL,
        `ValidWeeks` int NULL DEFAULT NULL,
        PRIMARY KEY (`Ord`)
    ) ENGINE=MEMORY;
    IF _Offers IS NOT NULL AND JSON_LENGTH(_Offers) > 0 THEN
        INSERT INTO `tmpLessonOffers` (`Ord`, `OfferID`, `Lessons`, `PriceCents`, `ValidWeeks`)
            SELECT j.`ord`, NULLIF(IFNULL(j.`oid`, 0), 0), j.`n`, j.`c`, j.`w`
            FROM JSON_TABLE(_Offers, '$[*]' COLUMNS (`ord` FOR ORDINALITY, `oid` INT UNSIGNED PATH '$.OfferID' NULL ON ERROR,
                    `n` INT PATH '$.Lessons' NULL ON ERROR, `c` INT PATH '$.PriceCents' NULL ON ERROR, `w` INT PATH '$.ValidWeeks' NULL ON ERROR)) j;
        SELECT COUNT(*) INTO myn FROM `tmpLessonOffers` o
            WHERE o.`Lessons` IS NULL OR o.`Lessons` < 2 OR o.`Lessons` > 50 OR o.`PriceCents` IS NULL OR o.`PriceCents` < 0
               OR o.`PriceCents` > 1000000 OR o.`ValidWeeks` IS NULL OR o.`ValidWeeks` < 1 OR o.`ValidWeeks` > 104;
        IF myn = 0 AND EXISTS (SELECT 1 FROM `tmpLessonOffers` o WHERE o.`OfferID` IS NOT NULL) THEN
            -- an offer named by its id is this type's own
            SELECT COUNT(*) INTO myn FROM `tmpLessonOffers` o LEFT JOIN `LessonPackOffers` po ON po.`OfferID` = o.`OfferID` AND po.`TypeID` = mytype
                WHERE o.`OfferID` IS NOT NULL AND po.`OfferID` IS NULL;
        END IF;
        IF myn > 0 THEN
            DROP TEMPORARY TABLE IF EXISTS `tmpLessonOffers`;
            SELECT 118086 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    START TRANSACTION;
    IF mytype = 0 THEN
        INSERT INTO `LessonTypes` (`ClubID`, `CoachUserID`, `CoachName`, `Name`, `Minutes`, `MaxPlayers`, `PriceCents`, `Active`,
                `CreatedByUserID`, `UpdatedByUserID`)
            VALUES (_ClubID, mycoachid, IFNULL(mycoachname, ''), myname, _Minutes, _MaxPlayers, _PriceCents, IF(IFNULL(_Active, 1) = 0, 0, 1),
                _UserID, _UserID);
        SET mytype = LAST_INSERT_ID();
    ELSE
        UPDATE `LessonTypes` SET `CoachUserID` = mycoachid, `CoachName` = IFNULL(mycoachname, ''), `Name` = myname, `Minutes` = _Minutes,
                `MaxPlayers` = _MaxPlayers, `PriceCents` = _PriceCents, `Active` = IF(IFNULL(_Active, 1) = 0, 0, 1), `UpdatedByUserID` = _UserID
            WHERE `TypeID` = mytype;
    END IF;
    UPDATE `LessonPackOffers` po INNER JOIN `tmpLessonOffers` o ON o.`OfferID` = po.`OfferID`
        SET po.`Lessons` = o.`Lessons`, po.`PriceCents` = o.`PriceCents`, po.`ValidWeeks` = o.`ValidWeeks`, po.`Active` = 1
        WHERE po.`TypeID` = mytype;
    UPDATE `LessonPackOffers` po SET po.`Active` = 0
        WHERE po.`TypeID` = mytype AND po.`Active` = 1 AND po.`OfferID` NOT IN (SELECT o.`OfferID` FROM `tmpLessonOffers` o WHERE o.`OfferID` IS NOT NULL);
    INSERT INTO `LessonPackOffers` (`TypeID`, `Lessons`, `PriceCents`, `ValidWeeks`, `Active`)
        SELECT mytype, o.`Lessons`, o.`PriceCents`, o.`ValidWeeks`, 1 FROM `tmpLessonOffers` o WHERE o.`OfferID` IS NULL ORDER BY o.`Ord`;
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS `tmpLessonOffers`;
    SELECT 'type' AS _set, mytype AS `TypeID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
