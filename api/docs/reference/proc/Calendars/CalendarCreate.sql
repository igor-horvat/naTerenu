USE `weAndMe`;
DROP PROCEDURE IF EXISTS `CalendarCreate`;
DELIMITER $$
CREATE PROCEDURE `CalendarCreate`(
    IN _HouseholdID INT UNSIGNED,
    IN _UserID      INT UNSIGNED,
    IN _Name        VARCHAR(60),
    IN _Colour      CHAR(7),
    IN _Visibility  VARCHAR(10)
)
MyProc:BEGIN
    -- A new calendar in the household. 'household' is everybody's; 'private' is the
    -- caller's alone (OwnerUserID), and stays so -- Visibility is never changed later.
    --
    -- Adults only: a child (role 2) may switch calendars on and off but not add one,
    -- and a private calendar the parents cannot see is not a child's to make.
    -- Capped at 20 per household, private ones included (devel-PLAN 9A.1): the Google
    -- sync worker of Phase S pays for every linked calendar.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;
    DECLARE myenabled TINYINT DEFAULT 0;
    DECLARE myallowed TINYINT DEFAULT 0;
    DECLARE mycount   INT DEFAULT 0;
    DECLARE mysort    INT DEFAULT 10;
    DECLARE mydefault INT UNSIGNED DEFAULT NULL;
    DECLARE mynewid   INT UNSIGNED DEFAULT 0;
    DECLARE myvis     VARCHAR(10) DEFAULT 'household';

    SELECT hm.`Role` INTO myrole
        FROM `HouseholdMembers` hm
        INNER JOIN `Households` h
            ON h.`HouseholdID` = hm.`HouseholdID` AND h.`IsDeleted` = 0
        WHERE hm.`HouseholdID` = _HouseholdID AND hm.`UserID` = _UserID
        LIMIT 1;
    IF myrole < 0 THEN
        SET mycode = 103001;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF myrole = 2 THEN
        SET mycode = 103907;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    CALL `ModuleQuotaCheck`(_UserID, _HouseholdID, 'calendar', myenabled, myallowed);
    IF myenabled = 0 AND myallowed = 0 THEN
        SET mycode = 103301;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- Make sure the default exists first, so the cap counts it.
    CALL `CalendarDefaultEnsure`(_HouseholdID, mydefault);

    SELECT COUNT(*), IFNULL(MAX(`SortOrder`), 0) + 10 INTO mycount, mysort
        FROM `Calendars`
        WHERE `HouseholdID` = _HouseholdID AND `IsDeleted` = 0;
    IF mycount >= 20 THEN
        SET mycode = 103905;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SET myvis = IF(_Visibility = 'private', 'private', 'household');

    INSERT INTO `Calendars`
        (`HouseholdID`, `OwnerUserID`, `Name`, `Colour`, `Visibility`, `IsDefault`, `SortOrder`)
    VALUES
        (_HouseholdID, IF(myvis = 'private', _UserID, NULL), _Name,
         IF(IFNULL(_Colour, '') = '', '#4F86F7', _Colour), myvis, 0, LEAST(mysort, 250));
    SET mynewid = LAST_INSERT_ID();

    SELECT
        c.`CalendarID`, c.`HouseholdID`, c.`Name`, c.`Colour`, c.`Visibility`,
        c.`IsDefault`, c.`Source`, c.`SortOrder`,
        IF(c.`OwnerUserID` = _UserID, 1, 0) AS `IsMine`, 1 AS `IsVisible`, 0 AS `EventCount`
    FROM `Calendars` c WHERE c.`CalendarID` = mynewid;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
