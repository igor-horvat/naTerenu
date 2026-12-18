USE `weAndMe`;

-- Who an event is for. An event with no attendees belongs to the whole household.
--
-- The colour a day is drawn in comes from HouseholdMembers.Colour via this table,
-- which is why that column shipped in Phase A rather than here: adding it now
-- would have meant an ALTER on a table every feature reads.
CREATE TABLE `EventAttendees` (
    `EventID` int(11) UNSIGNED NOT NULL,
    `UserID`  int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`EventID`, `UserID`),
    KEY `IDX_EventAttendees_User` (`UserID`),
    CONSTRAINT `FK_EventAttendees_Events`
        FOREIGN KEY (`EventID`) REFERENCES `Events` (`EventID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_EventAttendees_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
