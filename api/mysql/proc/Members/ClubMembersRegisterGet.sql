USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMembersRegisterGet`;
DELIMITER $$
CREATE PROCEDURE `ClubMembersRegisterGet`(
    IN _UserID     INT UNSIGNED,
    IN _ClubID     INT UNSIGNED,
    IN _OnDate     DATE,              -- "stanje na dan"; NULL = today
    IN _WithFormer TINYINT UNSIGNED   -- 1 = also who had left by that day (with the end date)
)
MyProc:BEGIN
    -- THE STATUTORY MEMBERS LIST (popis članova; Zakon o udrugama čl. 12; PLAN §4.2): the member
    -- records with EXACTLY the čl. 12 fields -- name, OIB, date of birth, joining date, category,
    -- end date -- as they stood on a day. THE PRESIDENT OR THE SECRETARY; an (Uprava) feature
    -- (ClubPlanCheck -> ClubEffectivePlanGet: free while the beta is on).
    --   on the list for a day D:  joined on or before D (a member with no joining date is listed:
    --                             missing data blocks nothing), and not left by D;
    --   with former members:      also who left on or before D, with the end date.
    --   An end date after D is not shown: on that day the member had not left.
    -- The category is today's (a change of category is in the member's log, not replayed here).
    -- OibEnc goes to the API, which opens it for the file; the route audits every export.
    -- Codes: 117001 | 117002 | 117401 not in the club's plan | 117515 a day in the future.
    -- Sets: club { LegalName, ShortName, Oib, Address, PostalCode, City }, register (the rows, by
    --       surname and name: no member number -- it is not a čl. 12 field), summary { OnDate, WithFormer, Members, Former, NoOib, NoBirthDate, NoJoined }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myday DATE DEFAULT IFNULL(_OnDate, CURDATE());
    DECLARE myformer TINYINT UNSIGNED DEFAULT IF(IFNULL(_WithFormer, 0) = 1, 1, 0);
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubPlanCheck`(_ClubID, 2, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myday > CURDATE() OR myday < '1900-01-01' THEN
        SELECT 117515 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'club' AS _set, c.`LegalName`, c.`ShortName`, c.`Oib`, c.`Address`, c.`PostalCode`, c.`City`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'register' AS _set, m.`Name`, m.`Surname`, m.`OibEnc`, m.`BirthDate`, m.`JoinedDate`, m.`Category`,
        IF(m.`LeftDate` IS NOT NULL AND m.`LeftDate` <= myday, m.`LeftDate`, NULL) AS `LeftDate`
        FROM `ClubMembers` m
        WHERE m.`ClubID` = _ClubID
          AND (m.`JoinedDate` IS NULL OR m.`JoinedDate` <= myday)
          AND (myformer = 1 OR m.`LeftDate` IS NULL OR m.`LeftDate` > myday)
        ORDER BY m.`Surname`, m.`Name`, m.`MemberNo`;
    SELECT 'summary' AS _set, myday AS `OnDate`, myformer AS `WithFormer`,
        CAST(IFNULL(SUM(m.`LeftDate` IS NULL OR m.`LeftDate` > myday), 0) AS UNSIGNED) AS `Members`,
        CAST(IFNULL(SUM(m.`LeftDate` IS NOT NULL AND m.`LeftDate` <= myday), 0) AS UNSIGNED) AS `Former`,
        CAST(IFNULL(SUM(m.`OibHash` IS NULL), 0) AS UNSIGNED) AS `NoOib`, CAST(IFNULL(SUM(m.`BirthDate` IS NULL), 0) AS UNSIGNED) AS `NoBirthDate`,
        CAST(IFNULL(SUM(m.`JoinedDate` IS NULL), 0) AS UNSIGNED) AS `NoJoined`
        FROM `ClubMembers` m
        WHERE m.`ClubID` = _ClubID
          AND (m.`JoinedDate` IS NULL OR m.`JoinedDate` <= myday)
          AND (myformer = 1 OR m.`LeftDate` IS NULL OR m.`LeftDate` > myday);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
