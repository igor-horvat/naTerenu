USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminAnnouncementSave`;
DELIMITER $$
CREATE PROCEDURE `AdminAnnouncementSave`(
    IN _ActorUserID    INT UNSIGNED,
    -- 0 = a new announcement; otherwise the one to change.
    IN _AnnouncementID INT UNSIGNED,
    IN _LinkTarget     VARCHAR(10),
    IN _StartsAt       DATETIME,
    IN _EndsAt         DATETIME,
    IN _IsActive       TINYINT UNSIGNED,
    -- The texts, as a JSON array: [{"LangISO":"EN","Title":"...","Body":"..."}, ...].
    -- It REPLACES every text of the announcement: a language left out is removed.
    IN _Texts          JSON
)
MyProc:BEGIN
    -- Create or change an announcement (DB 25). Staff only (115202). The API audits the
    -- call (AdminActions, 'announcement.save').
    --
    -- Refuses 115673 when the input cannot make a card: no EN text (the fallback every
    -- other language falls back to), a text with an empty title, a LangISO that is not
    -- in Languages, or EndsAt not after StartsAt. 115672 = no such announcement.
    --
    -- Returns the 'saved' set (the AnnouncementID). Exit codes: 0 | 115202 | 115672 |
    -- 115673 | 10 rollback.
    DECLARE myrole     TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myid       INT UNSIGNED DEFAULT 0;
    DECLARE mybad      INT DEFAULT 0;
    DECLARE myhasen    INT DEFAULT 0;
    DECLARE mycount    INT DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        SELECT 10 AS exit_code;
    END;

    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 LIMIT 1;
    IF myrole IS NULL OR myrole > 1 THEN
        SELECT 115202 AS exit_code;
        LEAVE MyProc;
    END IF;

    IF _LinkTarget NOT IN ('none', 'clubs')
       OR _StartsAt IS NULL
       OR (_EndsAt IS NOT NULL AND _EndsAt <= _StartsAt)
       OR _Texts IS NULL OR JSON_TYPE(_Texts) <> 'ARRAY' THEN
        SELECT 115673 AS exit_code;
        LEAVE MyProc;
    END IF;

    -- The texts, checked as a whole before anything is written. JSON_TABLE columns
    -- default to utf8mb4_0900_ai_ci; the schema is utf8mb4_unicode_ci, so every column
    -- names its collation or the Languages comparison fails (ERROR 1267).
    SELECT COUNT(*),
           SUM(j.`LangISO` = 'EN'),
           SUM(TRIM(IFNULL(j.`Title`, '')) = ''
               OR CHAR_LENGTH(j.`Title`) > 80
               OR CHAR_LENGTH(IFNULL(j.`Body`, '')) > 500
               OR NOT EXISTS (SELECT 1 FROM `Languages` l WHERE l.`LangISO` = j.`LangISO`))
      INTO mycount, myhasen, mybad
      FROM JSON_TABLE(_Texts, '$[*]' COLUMNS (
               `LangISO` VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci PATH '$.LangISO',
               `Title`   VARCHAR(200)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci PATH '$.Title',
               `Body`    VARCHAR(1000) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci PATH '$.Body'
           )) j;
    IF mycount = 0 OR IFNULL(myhasen, 0) <> 1 OR IFNULL(mybad, 0) > 0
       OR mycount <> (SELECT COUNT(DISTINCT jj.`LangISO`)
                        FROM JSON_TABLE(_Texts, '$[*]' COLUMNS (`LangISO` VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci PATH '$.LangISO')) jj) THEN
        SELECT 115673 AS exit_code;
        LEAVE MyProc;
    END IF;

    IF IFNULL(_AnnouncementID, 0) <> 0
       AND NOT EXISTS (SELECT 1 FROM `Announcements` WHERE `AnnouncementID` = _AnnouncementID) THEN
        SELECT 115672 AS exit_code;
        LEAVE MyProc;
    END IF;

    START TRANSACTION;

    IF IFNULL(_AnnouncementID, 0) = 0 THEN
        INSERT INTO `Announcements`
            (`LinkTarget`, `StartsAt`, `EndsAt`, `IsActive`, `CreatedByUserID`, `UpdatedByUserID`)
        VALUES
            (_LinkTarget, _StartsAt, _EndsAt, IF(_IsActive = 0, 0, 1), _ActorUserID, _ActorUserID);
        SET myid = LAST_INSERT_ID();
    ELSE
        SET myid = _AnnouncementID;
        UPDATE `Announcements`
           SET `LinkTarget`      = _LinkTarget,
               `StartsAt`        = _StartsAt,
               `EndsAt`          = _EndsAt,
               `IsActive`        = IF(_IsActive = 0, 0, 1),
               `UpdatedByUserID` = _ActorUserID
         WHERE `AnnouncementID` = myid;
        DELETE FROM `AnnouncementTexts` WHERE `AnnouncementID` = myid;
    END IF;

    INSERT INTO `AnnouncementTexts` (`AnnouncementID`, `LangISO`, `Title`, `Body`)
    SELECT myid, j.`LangISO`, TRIM(j.`Title`), IFNULL(j.`Body`, '')
      FROM JSON_TABLE(_Texts, '$[*]' COLUMNS (
               `LangISO` VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci PATH '$.LangISO',
               `Title`   VARCHAR(200)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci PATH '$.Title',
               `Body`    VARCHAR(1000) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci PATH '$.Body'
           )) j;

    COMMIT;

    SELECT 'saved' AS _set, myid AS `AnnouncementID`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
