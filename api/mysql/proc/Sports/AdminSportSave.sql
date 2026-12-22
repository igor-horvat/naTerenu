USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminSportSave`;
DELIMITER $$
CREATE PROCEDURE `AdminSportSave`(
    IN _ActorUserID   INT UNSIGNED,
    IN _SportID       INT UNSIGNED,      -- 0 = a new sport
    IN _Code          VARCHAR(30),       -- a-z 0-9, 2..30: the folded Croatian name by habit ("stolnitenis")
    IN _NameHr        VARCHAR(60),
    IN _NameEn        VARCHAR(60),
    IN _Kind          VARCHAR(10),       -- team | racket | individual (other is Ostalo's alone)
    IN _MedicalMonths TINYINT UNSIGNED,  -- the default for a new section, 1..24
    IN _Aliases       VARCHAR(200),      -- folded names, comma separated ("malinogomet")
    IN _SortOrder     SMALLINT UNSIGNED,
    IN _Active        TINYINT UNSIGNED
)
MyProc:BEGIN
    -- OUR ADMIN ADDS OR CHANGES A SPORT (task 69; the console's Sportovi; audited by the API as 'sport.save'). Users.Role
    -- 0 only. The KIND decides what a club with an active section of that sport is offered (clubRules.ts CLUB_FEATURES).
    -- Ostalo (Code 'ostalo', kind 'other') keeps its code, its kind and stays active: a club's own sport goes there.
    -- A section of a sport of the list SHOWS the sport's Croatian name (Sections.Sport): a new name reaches every such
    -- section here. A sport is switched off, never deleted (sections point at it); an inactive one is not offered to a new
    -- section or a new club, the sections that have it keep it.
    -- Codes: 115203 | 118038 a field outside its rule | 118034 a sport with that code or name exists, or a club has a
    --        section of its own with the new name | 118039 no such sport | 117010 rolled back.
    -- Sets: sport { SportID }, before { Code, NameHr, NameEn, Kind, MedicalMonths, Active } (the audit's; no row for a new one).
    DECLARE myrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myid INT UNSIGNED DEFAULT IFNULL(_SportID, 0);
    DECLARE mycode VARCHAR(30) DEFAULT LOWER(TRIM(IFNULL(_Code, '')));
    DECLARE myhr VARCHAR(60) DEFAULT LEFT(TRIM(IFNULL(_NameHr, '')), 60);
    DECLARE myen VARCHAR(60) DEFAULT LEFT(TRIM(IFNULL(_NameEn, '')), 60);
    DECLARE myaliases VARCHAR(200) DEFAULT LOWER(REPLACE(TRIM(IFNULL(_Aliases, '')), ' ', ''));
    DECLARE myoldcode VARCHAR(30) DEFAULT NULL;
    DECLARE myoldkind VARCHAR(10) DEFAULT NULL;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AdminSportSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF myrole IS NULL OR myrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    IF myid > 0 THEN
        SELECT sp.`Code`, sp.`Kind` INTO myoldcode, myoldkind FROM `Sports` sp WHERE sp.`SportID` = myid LIMIT 1;
        IF myoldcode IS NULL THEN
            SELECT 118039 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF mycode NOT REGEXP '^[a-z0-9]{2,30}$' OR CHAR_LENGTH(myhr) < 2 OR CHAR_LENGTH(myen) < 2
       OR IFNULL(_Kind, '') NOT IN ('team', 'racket', 'individual', 'other')
       OR IFNULL(_MedicalMonths, 0) < 1 OR _MedicalMonths > 24
       OR (myaliases <> '' AND myaliases NOT REGEXP '^[a-z0-9]+(,[a-z0-9]+)*$')
       -- Ostalo stays Ostalo, and is the one sport of kind other
       OR (myoldcode = 'ostalo' AND (mycode <> 'ostalo' OR _Kind <> 'other' OR IFNULL(_Active, 1) = 0))
       OR (IFNULL(myoldcode, '') <> 'ostalo' AND _Kind = 'other') THEN
        SELECT 118038 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `Sports` sp WHERE sp.`SportID` <> myid AND (sp.`Code` = mycode OR sp.`NameHr` = myhr)) THEN
        SELECT 118034 AS exit_code; LEAVE MyProc;
    END IF;
    -- A section shows the name: a club with its own section of that name (Ostalo's, or another sport's) would have two.
    IF myid > 0 AND EXISTS (SELECT 1 FROM `Sections` s
                            INNER JOIN `Sections` o ON o.`ClubID` = s.`ClubID` AND o.`SectionID` <> s.`SectionID` AND o.`Sport` = myhr
                            WHERE s.`SportID` = myid) THEN
        SELECT 118034 AS exit_code; LEAVE MyProc;
    END IF;
    IF myid > 0 THEN
        SELECT 'before' AS _set, sp.`Code`, sp.`NameHr`, sp.`NameEn`, sp.`Kind`, sp.`MedicalMonths`, sp.`Active`
            FROM `Sports` sp WHERE sp.`SportID` = myid;
    END IF;
    START TRANSACTION;
    IF myid = 0 THEN
        INSERT INTO `Sports` (`Code`, `NameHr`, `NameEn`, `Kind`, `MedicalMonths`, `Aliases`, `SortOrder`, `Active`)
            VALUES (mycode, myhr, myen, _Kind, _MedicalMonths, myaliases, IFNULL(_SortOrder, 500), IF(IFNULL(_Active, 1) = 0, 0, 1));
        SET myid = LAST_INSERT_ID();
    ELSE
        UPDATE `Sports` SET `Code` = mycode, `NameHr` = myhr, `NameEn` = myen, `Kind` = _Kind, `MedicalMonths` = _MedicalMonths,
                            `Aliases` = myaliases, `SortOrder` = IFNULL(_SortOrder, `SortOrder`), `Active` = IF(IFNULL(_Active, 1) = 0, 0, 1)
            WHERE `SportID` = myid;
        UPDATE `Sections` s INNER JOIN `Sports` sp ON sp.`SportID` = s.`SportID` AND sp.`Kind` <> 'other'
            SET s.`Sport` = sp.`NameHr`
            WHERE s.`SportID` = myid AND s.`Sport` <> sp.`NameHr` COLLATE utf8mb4_bin;
    END IF;
    COMMIT;
    SELECT 'sport' AS _set, myid AS `SportID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
