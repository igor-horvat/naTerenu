USE `naTerenu`;
DROP PROCEDURE IF EXISTS `GuardianEnd`;
DELIMITER $$
CREATE PROCEDURE `GuardianEnd`(
    IN  _GuardianID INT UNSIGNED,
    IN  _ByUserID   INT UNSIGNED,
    OUT _Erased     TINYINT UNSIGNED,
    OUT _PhotoKey   VARCHAR(255)
)
MyProc:BEGIN
    -- THE ONE PLACE A GUARDIAN LINK ENDS (GuardianRemove, AdminGuardianRemove, AdminUserErase; task 10: ClubMemberGuardianEnd,
    -- the secretary's route, PersonKeepGuardiansSet and GuardiansAge18Run, the rule at 18):
    -- the row is stamped, never deleted, and then "when a child's last guardian goes ... a
    -- person that nothing else points at is erased" (PersonEraseIfOrphan). When the last
    -- GUARDIAN (level full) went and the child stays (it has an account), the helpers' links
    -- end with it: a helper answers to a guardian.
    -- WHO MAY is the caller's business -- this proc checks nothing. Internal.
    DECLARE mychild INT UNSIGNED DEFAULT 0;
    SET _Erased = 0, _PhotoKey = NULL;
    SELECT g.`ChildPersonID` INTO mychild FROM `Guardians` g
        WHERE g.`GuardianID` = _GuardianID AND g.`EndedAt` IS NULL LIMIT 1;
    IF IFNULL(mychild, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    UPDATE `Guardians` SET `EndedAt` = NOW(), `EndedByUserID` = NULLIF(_ByUserID, 0) WHERE `GuardianID` = _GuardianID;
    CALL `PersonEraseIfOrphan`(mychild, _Erased, _PhotoKey);
    IF _Erased = 0 AND NOT EXISTS (SELECT 1 FROM `Guardians` g
            WHERE g.`ChildPersonID` = mychild AND g.`EndedAt` IS NULL AND g.`Level` = 'full') THEN
        UPDATE `Guardians` SET `EndedAt` = NOW(), `EndedByUserID` = NULLIF(_ByUserID, 0)
            WHERE `ChildPersonID` = mychild AND `EndedAt` IS NULL;
    END IF;
    -- A named payer who is no longer tied to the member is not its payer (task 10): back to "every guardian".
    IF _Erased = 0 THEN
        UPDATE `ClubMembers` m SET m.`PayerUserID` = NULL
            WHERE m.`PersonID` = mychild AND m.`PayerUserID` IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = mychild AND g.`AdultUserID` = m.`PayerUserID` AND g.`EndedAt` IS NULL);
    END IF;
    -- task 18: the child's clubs' chat rosters follow the ended link (ChatRosterSyncPerson)
    CALL `ChatRosterSyncPerson`(mychild);
END $$

DELIMITER ;
