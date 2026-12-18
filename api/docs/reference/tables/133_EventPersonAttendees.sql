USE `weAndMe`;

-- DB 45: who an event is for, when that somebody has no account -- a child without a
-- phone, a grandparent who lives with the family. EventAttendees can only name a
-- member (UserID), so before this a child's swimming lesson could not be theirs, and
-- the calendar's Day / Week / Month views had no colour to draw it in.
--
-- A SECOND TABLE, not a PersonID column on EventAttendees: EventAttendees is what the
-- reminder feeder reads ("attendees if there are any, otherwise the whole household"),
-- and a person without an account has nobody to remind. An event only for such a
-- person still reminds the whole household -- the parents -- exactly as before.
--
-- EventCreate / EventUpdate take only People of the event's own household. A person who
-- later gets an account (PersonEnsureMember links People.UserID) needs no copy:
-- EventsGetRange reports them among AttendeeIDs from then on.
--
-- In this file, not 64_EventAttendees.sql, because createTablesInDB.sh runs the files
-- in number order and People (122) does not exist yet at 64.
CREATE TABLE `EventPersonAttendees` (
    `EventID`  int(11) UNSIGNED NOT NULL,
    `PersonID` int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`EventID`, `PersonID`),
    KEY `IDX_EventPersonAttendees_Person` (`PersonID`),
    CONSTRAINT `FK_EventPersonAttendees_Events`
        FOREIGN KEY (`EventID`) REFERENCES `Events` (`EventID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    -- CASCADE for the People reason (122_People.sql): a household delete reaches both
    -- parents in an order InnoDB does not promise. People are otherwise soft-deleted,
    -- and EventsGetRange leaves a deleted person out.
    CONSTRAINT `FK_EventPersonAttendees_People`
        FOREIGN KEY (`PersonID`) REFERENCES `People` (`PersonID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
