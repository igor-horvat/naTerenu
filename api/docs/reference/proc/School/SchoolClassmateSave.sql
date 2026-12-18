USE `weAndMe`;
DROP PROCEDURE IF EXISTS `SchoolClassmateSave`;
DELIMITER $$
CREATE PROCEDURE `SchoolClassmateSave`(
    IN _ClassmateID  INT UNSIGNED,     -- 0 creates, in _ClassID
    IN _ClassID      INT UNSIGNED,     -- read only on create; a classmate never moves class
    IN _UserID       INT UNSIGNED,
    -- DB 39: the child. > 0 = linked to that person (picked from People); 0 = JUST A
    -- NAME, _ChildName; NULL = on create a name, on an update as it is now (linked
    -- stays linked, a name-only row takes _ChildName if one is sent).
    IN _PersonID     INT UNSIGNED,
    IN _ChildName    VARCHAR(80),
    -- The child's notes (allergies, address); NULL keeps them. Linked: the person's
    -- own (People.Notes), copied onto the row; name only: the row's.
    IN _Notes        VARCHAR(500),
    -- The parents, as a JSON array [{"PersonID": n, "Phone": ".."} | {"Name": "..", "Phone": ".."}],
    -- AS THEY ARE NOW, in the order shown: the classmate's parent rows are replaced by
    -- it. NULL leaves them alone. DB 39: a typed parent is just that name and phone.
    IN _Parents      JSON
)
MyProc:BEGIN
    -- Create (0) or update a classmate and their parents. Whoever may change the
    -- class (SchoolClassAccess). Not counted against an allowance -- the class
    -- already was -- but the module must be on.
    --
    -- DB 39: a classmate and each parent is JUST A NAME unless linked to a person in
    -- People. Nothing here adds a person to People (the "+" in the app makes one with
    -- the person form, then SchoolClassmateLink / SchoolParentLink link it) and nothing
    -- writes PersonRelations any more. A linked row keeps a copy of the name (and
    -- notes / phone), which is what it keeps if it is unlinked.
    --
    -- Exit codes: 0 ok | 103001 not a member | 103301 module off
    --   | 105201 no such class | 105202 not yours to change | 105205 no such classmate
    --   | 105207 80 classmates already | 105209 already in this class
    --   | 105210 at most 6 parents, each named | 105501 no such person
    --   | 105503 a child needs a name | 105510 a child cannot be their own parent.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;
    DECLARE myhouse   INT UNSIGNED DEFAULT 0;
    DECLARE mycanedit TINYINT DEFAULT 0;
    DECLARE myenabled TINYINT DEFAULT 0;
    DECLARE myallowed TINYINT DEFAULT 0;
    DECLARE myclass   INT UNSIGNED DEFAULT 0;
    DECLARE myid      INT UNSIGNED DEFAULT 0;
    DECLARE mywas     INT UNSIGNED DEFAULT NULL;
    DECLARE mywasname VARCHAR(100) DEFAULT '';
    DECLARE mychild   INT UNSIGNED DEFAULT NULL;
    DECLARE mycname   VARCHAR(100) DEFAULT '';
    DECLARE myi       INT DEFAULT 0;
    DECLARE myn       INT DEFAULT 0;
    DECLARE mypid     INT UNSIGNED DEFAULT NULL;
    DECLARE mypname   VARCHAR(100) DEFAULT '';
    DECLARE myphone   VARCHAR(30) DEFAULT NULL;
    DECLARE myparent  INT UNSIGNED DEFAULT NULL;

    IF IFNULL(_ClassmateID, 0) > 0 THEN
        SELECT sm.`ClassID`, sm.`PersonID`, sm.`Name` INTO myclass, mywas, mywasname
            FROM `SchoolClassmates` sm WHERE sm.`ClassmateID` = _ClassmateID LIMIT 1;
        IF myclass = 0 THEN
            SET mycode = 105205;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
    ELSE
        SET myclass = IFNULL(_ClassID, 0);
    END IF;

    CALL `SchoolClassAccess`(myclass, _UserID, myhouse, myrole, mycanedit);
    IF myhouse = 0 THEN
        SET mycode = IF(IFNULL(_ClassmateID, 0) > 0, 105205, 105201);
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF myrole < 0 THEN
        SET mycode = 103001;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF mycanedit = 0 THEN
        SET mycode = 105202;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    CALL `ModuleQuotaCheck`(_UserID, myhouse, 'school', myenabled, myallowed);
    IF myenabled = 0 AND myallowed = 0 THEN
        SET mycode = 103301;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- The child: a person, or a name.
    IF IFNULL(_PersonID, 0) > 0 THEN
        CALL `PersonResolve`(myhouse, _UserID, _PersonID, NULL, NULL, NULL, NULL, 0, mychild, mycode);
        IF mycode <> 0 THEN
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
    ELSEIF _PersonID IS NULL AND IFNULL(_ClassmateID, 0) > 0 AND mywas IS NOT NULL THEN
        SET mychild = mywas;
    ELSE
        SET mychild = NULL;
        SET mycname = LEFT(TRIM(IFNULL(_ChildName, '')), 100);
        IF mycname = '' AND IFNULL(_ClassmateID, 0) > 0 THEN
            -- A row turned name-only without a new name keeps the one it shows.
            SELECT IFNULL(p.`Name`, mywasname) INTO mycname
                FROM (SELECT 1) d LEFT JOIN `People` p ON p.`PersonID` = mywas;
        END IF;
        IF mycname = '' THEN
            SET mycode = 105503;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
    END IF;
    IF mychild IS NOT NULL AND EXISTS (SELECT 1 FROM `SchoolClassmates`
                WHERE `ClassID` = myclass AND `PersonID` = mychild AND `ClassmateID` <> IFNULL(_ClassmateID, 0)) THEN
        SET mycode = 105209;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF IFNULL(_ClassmateID, 0) = 0
       AND (SELECT COUNT(*) FROM `SchoolClassmates` WHERE `ClassID` = myclass) >= 80 THEN
        SET mycode = 105207;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- The parents are all checked before anything is written.
    DROP TEMPORARY TABLE IF EXISTS `tmpParents`;
    IF _Parents IS NOT NULL THEN
        IF JSON_TYPE(_Parents) <> 'ARRAY' OR JSON_LENGTH(_Parents) > 6 THEN
            SET mycode = 105210;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
        CREATE TEMPORARY TABLE `tmpParents` (
            `Pos`      INT PRIMARY KEY,
            `PersonID` INT UNSIGNED NULL,
            `Name`     VARCHAR(100) NOT NULL,
            `Phone`    VARCHAR(30) NULL
        );
        SET myn = JSON_LENGTH(_Parents);
        SET myi = 0;
        WHILE myi < myn DO
            SET mypid   = NULLIF(CAST(JSON_UNQUOTE(JSON_EXTRACT(_Parents, CONCAT('$[', myi, '].PersonID'))) AS UNSIGNED), 0);
            SET mypname = LEFT(TRIM(IFNULL(JSON_UNQUOTE(JSON_EXTRACT(_Parents, CONCAT('$[', myi, '].Name'))), '')), 100);
            SET myphone = JSON_UNQUOTE(JSON_EXTRACT(_Parents, CONCAT('$[', myi, '].Phone')));
            IF myphone = 'null' THEN SET myphone = NULL; END IF;
            SET myphone = LEFT(TRIM(myphone), 30);
            SET myparent = NULL;
            IF mypid IS NOT NULL THEN
                CALL `PersonResolve`(myhouse, _UserID, mypid, NULL, NULL, NULL, NULL, 0, myparent, mycode);
                IF mycode <> 0 THEN
                    DROP TEMPORARY TABLE IF EXISTS `tmpParents`;
                    SELECT mycode AS exit_code;
                    LEAVE MyProc;
                END IF;
                IF myparent = mychild THEN
                    DROP TEMPORARY TABLE IF EXISTS `tmpParents`;
                    SET mycode = 105510;
                    SELECT mycode AS exit_code;
                    LEAVE MyProc;
                END IF;
            ELSEIF mypname = '' THEN
                DROP TEMPORARY TABLE IF EXISTS `tmpParents`;
                SET mycode = 105210;
                SELECT mycode AS exit_code;
                LEAVE MyProc;
            END IF;
            -- The same person twice is one parent.
            IF myparent IS NULL OR NOT EXISTS (SELECT 1 FROM `tmpParents` WHERE `PersonID` = myparent) THEN
                INSERT INTO `tmpParents` (`Pos`, `PersonID`, `Name`, `Phone`)
                    VALUES (myi, myparent, mypname, myphone);
            END IF;
            SET myi = myi + 1;
        END WHILE;
    END IF;

    -- Write. A linked child's notes are the person's: a person newly picked for the
    -- row only gains notes, one already linked takes them as sent.
    IF mychild IS NOT NULL THEN
        UPDATE `People`
            SET `Notes` = IF(_Notes IS NULL OR (IFNULL(mywas, 0) <> mychild AND TRIM(_Notes) = ''),
                             `Notes`, LEFT(_Notes, 500))
            WHERE `PersonID` = mychild;
        SELECT p.`Name` INTO mycname FROM `People` p WHERE p.`PersonID` = mychild;
    END IF;

    IF IFNULL(_ClassmateID, 0) > 0 THEN
        -- pw: the person the row WAS linked to -- turned name-only, it keeps their notes.
        UPDATE `SchoolClassmates` sm
            LEFT JOIN `People` p ON p.`PersonID` = mychild
            LEFT JOIN `People` pw ON pw.`PersonID` = mywas
            SET sm.`PersonID` = mychild,
                sm.`Name`     = mycname,
                sm.`Notes`    = IF(mychild IS NOT NULL, IFNULL(p.`Notes`, ''),
                                   IF(_Notes IS NULL, IFNULL(pw.`Notes`, sm.`Notes`), LEFT(_Notes, 500)))
            WHERE sm.`ClassmateID` = _ClassmateID;
        SET myid = _ClassmateID;
    ELSE
        INSERT INTO `SchoolClassmates` (`ClassID`, `HouseholdID`, `PersonID`, `Name`, `Notes`)
            SELECT myclass, myhouse, mychild, mycname,
                   IF(mychild IS NOT NULL, IFNULL(p.`Notes`, ''), LEFT(IFNULL(_Notes, ''), 500))
                FROM (SELECT 1) d LEFT JOIN `People` p ON p.`PersonID` = mychild;
        SET myid = LAST_INSERT_ID();
    END IF;

    -- The parents, made to match the list. A phone sent with a linked parent is
    -- theirs (People.Phone; kept when sent blank); the row keeps a copy.
    IF _Parents IS NOT NULL THEN
        UPDATE `People` p INNER JOIN `tmpParents` t ON t.`PersonID` = p.`PersonID`
            SET p.`Phone` = t.`Phone`
            WHERE t.`Phone` IS NOT NULL AND t.`Phone` <> '';
        DELETE FROM `SchoolClassmateParents` WHERE `ClassmateID` = myid;
        INSERT INTO `SchoolClassmateParents` (`ClassmateID`, `HouseholdID`, `PersonID`, `Name`, `Phone`, `SortOrder`)
            SELECT myid, myhouse, t.`PersonID`,
                   IF(t.`PersonID` IS NOT NULL, p.`Name`, t.`Name`),
                   IF(t.`PersonID` IS NOT NULL, p.`Phone`, IFNULL(t.`Phone`, '')),
                   ROW_NUMBER() OVER (ORDER BY t.`Pos`) - 1
                FROM `tmpParents` t
                LEFT JOIN `People` p ON p.`PersonID` = t.`PersonID`;
        DROP TEMPORARY TABLE IF EXISTS `tmpParents`;
    END IF;

    SELECT 'classmate' AS _set, sm.`ClassmateID`, sm.`ClassID`, sm.`PersonID`
        FROM `SchoolClassmates` sm WHERE sm.`ClassmateID` = myid;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
