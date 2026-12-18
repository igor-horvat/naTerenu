USE `weAndMe`;
DROP PROCEDURE IF EXISTS `PersonAccountSync`;
DELIMITER $$
CREATE PROCEDURE `PersonAccountSync`(
    IN _PersonID INT UNSIGNED
)
MyProc:BEGIN
    -- DB 36. Three tables keep a COPY of People.UserID beside their PersonID, so the
    -- rules that compare an account read one column: Santa's secret
    -- (SantaParticipants.UserID), "the child it is for may change the class"
    -- (SchoolClasses.ForUserID) and the private medication rule (Medications.ForUserID).
    -- This is the only place that refreshes them; call it after anything that changes
    -- People.UserID of an existing person.
    --
    -- A helper: no exit code, no result set.
    UPDATE `SantaParticipants` sp INNER JOIN `People` p ON p.`PersonID` = sp.`PersonID`
        SET sp.`UserID` = p.`UserID` WHERE sp.`PersonID` = _PersonID;
    UPDATE `SchoolClasses` c INNER JOIN `People` p ON p.`PersonID` = c.`ForPersonID`
        SET c.`ForUserID` = p.`UserID` WHERE c.`ForPersonID` = _PersonID;
    UPDATE `Medications` m INNER JOIN `People` p ON p.`PersonID` = m.`ForPersonID`
        SET m.`ForUserID` = p.`UserID` WHERE m.`ForPersonID` = _PersonID;
END $$
DELIMITER ;
