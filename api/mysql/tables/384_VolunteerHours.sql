USE `naTerenu`;

-- A VOLUNTEER'S HOURS ON A DAY (sati volontiranja; PLAN §4.28 step 6, §6 `VolunteerHours`; task 83): ENTERED BY THE ACTION'S LEADER
-- (or the president / the secretary), CONFIRMED BY THE VOLUNTEER (the member themself, a full guardian for a child; the board records a
-- confirmation signed on paper: ConfirmedHow 'paper'). Only CONFIRMED hours count in a confirmation and the yearly report.
--   Day, FromTime, ToTime    Zagreb's calendar and wall-clock; Minutes = ToTime - FromTime (at most 16 hours; never overnight).
--                            A child under 15: inside 06:00-23:00 (Zakon o volonterstvu čl. 13(3)).
--   Status   entered | confirmed | disputed (DisputeReason: the volunteer's "Nije točno"; the leader corrects -> entered again)
--   An entry changes only until it is confirmed; a confirmed one is never changed or deleted.
-- Writers: VolunteerHoursSave, VolunteerHoursConfirm, ClubVolunteerHoursPaper, VolunteerHoursDelete (an unconfirmed mistake).
CREATE TABLE IF NOT EXISTS `VolunteerHours` (
    `HoursID`           int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`            int(11) UNSIGNED NOT NULL,
    `ActionID`          int(11) UNSIGNED NOT NULL,
    `SignupID`          int(11) UNSIGNED NOT NULL,
    `VolunteerID`       int(11) UNSIGNED NOT NULL,
    `Day`               date NOT NULL,
    `FromTime`          time NOT NULL,
    `ToTime`            time NOT NULL,
    `Minutes`           smallint(5) UNSIGNED NOT NULL,
    `Status`            enum('entered','confirmed','disputed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'entered',
    `ConfirmedHow`      enum('','app','paper') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DisputeReason`     varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EnteredByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `EnteredByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EnteredAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ChangedAt`         datetime NULL DEFAULT NULL,
    `ConfirmedByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `ConfirmedByName`   varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ConfirmedAt`       datetime NULL DEFAULT NULL,
    PRIMARY KEY (`HoursID`),
    UNIQUE KEY `UK_VolunteerHours_Slot` (`SignupID`, `Day`, `FromTime`),
    KEY `IX_VolunteerHours_Volunteer` (`VolunteerID`, `Day`),
    KEY `IX_VolunteerHours_Club` (`ClubID`, `Day`, `Status`),
    KEY `IX_VolunteerHours_Action` (`ActionID`),
    KEY `IX_VolunteerHours_Entered` (`EnteredByUserID`),
    KEY `IX_VolunteerHours_Confirmed` (`ConfirmedByUserID`),
    CONSTRAINT `FK_VolunteerHours_Signups`
        FOREIGN KEY (`SignupID`) REFERENCES `VolunteerSignups` (`SignupID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
