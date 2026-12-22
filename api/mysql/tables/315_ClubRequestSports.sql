USE `naTerenu`;

-- THE SPORTS A CLUB REQUEST ASKED FOR (task 69; PLAN §3.1 step 1 "Koji sport?"): one row per sport chosen, written by
-- ClubRequestCreate with the request. The approval (AdminClubRequestApprove) makes the club's sections from them, each with the
-- sport's default medical interval (Sports.MedicalMonths). Name is the name the asker typed for a sport of kind 'other'
-- (Ostalo), '' for a sport of the list. Our admin sees them on the request; the asker's export carries them with it. No person.
CREATE TABLE IF NOT EXISTS `ClubRequestSports` (
    `RequestSportID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `RequestID`       int(11) UNSIGNED NOT NULL,
    `SportID`         int(11) UNSIGNED NOT NULL,
    `Name`            varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`RequestSportID`),
    UNIQUE KEY `UK_ClubRequestSports` (`RequestID`, `SportID`, `Name`),
    CONSTRAINT `FK_ClubRequestSports_Requests`
        FOREIGN KEY (`RequestID`) REFERENCES `ClubRequests` (`RequestID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_ClubRequestSports_Sports`
        FOREIGN KEY (`SportID`) REFERENCES `Sports` (`SportID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
