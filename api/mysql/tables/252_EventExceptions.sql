USE `naTerenu`;

-- ONE OCCURRENCE OF A SERIES CHANGED OR CANCELLED (PLAN §4.7 step 3, §6 `EventException`; task 16):
-- keyed by the occurrence's ORIGINAL day (OccurDate, Zagreb's), which is also how its replies are keyed,
-- so moving a training from Tuesday to Wednesday keeps who said they come.
--   Cancelled + CancelReason   "Trening otkazan: teren pod vodom" (one tap; EventCancel scope 'one')
--   StartLocal / EndLocal      a new wall-clock time (NULL = the series'); at most 7 days from OccurDate
--   PlaceSet = 1               PlaceID / PlaceText replace the series' place for that day
--   Note                       NULL = the series'
-- "This and the following" is not an exception: it ends the series and starts a new one (Events
-- .SplitFromEventID). EventOccurrencesFill applies these rows; nothing else reads them to decide.
CREATE TABLE IF NOT EXISTS `EventExceptions` (
    `EventID`          int(11) UNSIGNED NOT NULL,
    `OccurDate`        date NOT NULL,
    `Cancelled`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CancelReason`     varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `StartLocal`       datetime NULL DEFAULT NULL,
    `EndLocal`         datetime NULL DEFAULT NULL,
    `PlaceSet`         tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `PlaceID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `PlaceText`        varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`             varchar(1000) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `ChangedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ChangedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`EventID`, `OccurDate`),
    CONSTRAINT `FK_EventExceptions_Events`
        FOREIGN KEY (`EventID`) REFERENCES `Events` (`EventID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_EventExceptions_Places`
        FOREIGN KEY (`PlaceID`) REFERENCES `Places` (`PlaceID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
