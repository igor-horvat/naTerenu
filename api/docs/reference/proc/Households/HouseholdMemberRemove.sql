USE `weAndMe`;
DROP PROCEDURE IF EXISTS `HouseholdMemberRemove`;
DELIMITER $$
CREATE PROCEDURE `HouseholdMemberRemove`(
    IN _HouseholdID  INT UNSIGNED,
    IN _ActorUserID  INT UNSIGNED,
    IN _TargetUserID INT UNSIGNED
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;
    DECLARE actorrole  INT DEFAULT -1;
    DECLARE targetrole INT DEFAULT -1;

    SELECT `Role` INTO actorrole FROM `HouseholdMembers`
        WHERE `HouseholdID` = _HouseholdID AND `UserID` = _ActorUserID LIMIT 1;
    SELECT `Role` INTO targetrole FROM `HouseholdMembers`
        WHERE `HouseholdID` = _HouseholdID AND `UserID` = _TargetUserID LIMIT 1;

    IF actorrole < 0 OR targetrole < 0 THEN
        SET mycode = 103001; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;

    -- Two callers reach this proc: the owner removing somebody, and a member
    -- leaving. Anything else is 103002.
    IF _ActorUserID <> _TargetUserID AND actorrole <> 0 THEN
        SET mycode = 103002; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;

    -- The owner leaves by handing the role over first (HouseholdMemberUpdate with
    -- Role = 0), not by walking out and orphaning the household.
    IF targetrole = 0 THEN
        SET mycode = 103006; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;

    DELETE FROM `HouseholdMembers`
        WHERE `HouseholdID` = _HouseholdID AND `UserID` = _TargetUserID;

    -- Nothing more about this family reaches them: every reminder still queued for
    -- them from here (birthdays, bills, events) is withdrawn. The feeders' comments
    -- always said a leaver's rows go with them; until now nothing did it.
    UPDATE `ReminderQueue`
        SET `Status` = 4, `ClaimToken` = NULL
        WHERE `UserID` = _TargetUserID AND `HouseholdID` = _HouseholdID AND `Status` IN (0, 1);

    -- Their PRIVATE calendars in this family go with them (E2), events included:
    -- nobody else could ever see them, so left behind they would be rows nobody can
    -- reach. Their on/off switches for this family's calendars go too.
    UPDATE `ReminderQueue`
        SET `Status` = 4, `ClaimToken` = NULL
        WHERE `Kind` = 'event' AND `Status` IN (0, 1)
          AND `RefID` IN (SELECT e.`EventID` FROM `Events` e
                           INNER JOIN `Calendars` c ON c.`CalendarID` = e.`CalendarID`
                           WHERE c.`HouseholdID` = _HouseholdID AND c.`OwnerUserID` = _TargetUserID);
    UPDATE `Events` e
        INNER JOIN `Calendars` c ON c.`CalendarID` = e.`CalendarID`
        SET e.`IsDeleted` = 1
        WHERE c.`HouseholdID` = _HouseholdID AND c.`OwnerUserID` = _TargetUserID AND e.`IsDeleted` = 0;
    UPDATE `Calendars` SET `IsDeleted` = 1
        WHERE `HouseholdID` = _HouseholdID AND `OwnerUserID` = _TargetUserID AND `IsDeleted` = 0;
    -- Their private notebooks here, too, with their notes into the trash -- where the
    -- 30-day prune empties them. Nobody else could ever open them.
    UPDATE `Notes` n
        INNER JOIN `Notebooks` nb ON nb.`NotebookID` = n.`NotebookID`
        SET n.`DeletedAt` = UTC_TIMESTAMP()
        WHERE nb.`HouseholdID` = _HouseholdID AND nb.`OwnerUserID` = _TargetUserID AND n.`DeletedAt` IS NULL;
    UPDATE `Notebooks` SET `IsDeleted` = 1
        WHERE `HouseholdID` = _HouseholdID AND `OwnerUserID` = _TargetUserID AND `IsDeleted` = 0;
    -- Chores (Phase R): out of every rotation here, and no more allowance credited. Their
    -- points and allowance ledgers stay -- history of what happened, not live state.
    DELETE ca FROM `ChoreAssignees` ca
        INNER JOIN `Chores` c ON c.`ChoreID` = ca.`ChoreID`
        WHERE ca.`UserID` = _TargetUserID AND c.`HouseholdID` = _HouseholdID;
    UPDATE `AllowanceRules` SET `IsActive` = 0
        WHERE `UserID` = _TargetUserID AND `HouseholdID` = _HouseholdID;
    DELETE p FROM `UserCalendarPrefs` p
        INNER JOIN `Calendars` c ON c.`CalendarID` = p.`CalendarID`
        WHERE p.`UserID` = _TargetUserID AND c.`HouseholdID` = _HouseholdID;

    -- Clear the removed member's active household so the app does not keep asking
    -- for one they can no longer read.
    UPDATE `UserSettings`
        SET `ActiveHouseholdID` = NULL
        WHERE `UserID` = _TargetUserID AND `ActiveHouseholdID` = _HouseholdID;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
