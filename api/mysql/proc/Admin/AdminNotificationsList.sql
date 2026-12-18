USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminNotificationsList`;
DELIMITER $$
CREATE PROCEDURE `AdminNotificationsList`(
    IN _ActorUserID INT UNSIGNED,       -- caller; MUST be a platform admin (Users.Role <= 1)
    IN _Query       VARCHAR(100),       -- '' = all. Matches the message text or the recipient's e-mail.
    IN _Type        VARCHAR(30),        -- '' = every type.
    IN _State       VARCHAR(10),        -- '' | 'unread' | 'read' | 'deleted' | 'live'
    IN _UserID      INT UNSIGNED,       -- 0 = every recipient.
    IN _Limit       INT UNSIGNED,       -- clamped 1..200
    IN _Offset      INT UNSIGNED
)
MyProc:BEGIN
    -- ADMIN ONLY. Every notification on the platform, paged.
    --
    -- `Notifications` is the durable half of the alert system: the row is what the
    -- app lists on its next open or poll, and a push is only a nudge towards it. So
    -- this is the table that answers "was the user told?", and until now nothing
    -- could read it except the user it belonged to (`NotificationGetAll` is scoped
    -- to the caller).
    --
    -- `IsDeleted` is the user dismissing it, NOT a delete: the row stays. Both
    -- states are therefore worth filtering on, and 'live' means the ordinary case --
    -- still in somebody's list.
    --
    -- Exit codes: 0 ok | 115203 not an admin.

    DECLARE mycode      INT DEFAULT 0;
    DECLARE myactorrole INT DEFAULT NULL;
    DECLARE mylike      VARCHAR(120) DEFAULT '%';
    DECLARE mylimit     INT UNSIGNED DEFAULT 50;
    DECLARE myoffset    INT UNSIGNED DEFAULT 0;

    SELECT `Role` INTO myactorrole
        FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL
        LIMIT 1;
    IF myactorrole IS NULL OR myactorrole > 1
    THEN
        SET mycode = 115203;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SET mylike   = CONCAT('%', COALESCE(_Query, ''), '%');
    SET mylimit  = LEAST(GREATEST(IFNULL(_Limit, 50), 1), 200);
    SET myoffset = GREATEST(IFNULL(_Offset, 0), 0);

    SELECT
        n.`NotificationID`,
        n.`UserID`,
        u.`Email`         AS Email,
        n.`FromUserID`,
        fu.`Email`        AS FromEmail,
        n.`Type`,
        n.`RefID`,
        n.`Message`,
        n.`IsRead`,
        n.`IsDeleted`,
        n.`DateLC`
    FROM `Notifications` n
    LEFT JOIN `Users` u  ON u.`UserID`  = n.`UserID`
    LEFT JOIN `Users` fu ON fu.`UserID` = n.`FromUserID`
    WHERE
        -- Parenthesised on purpose: AND binds tighter than OR, so an unbracketed
        -- text search would swallow every filter after it.
        (
            COALESCE(_Query, '') = ''
            OR n.`Message` LIKE mylike
            OR u.`Email`   LIKE mylike
        )
        AND (COALESCE(_Type, '') = '' OR n.`Type` = _Type)
        AND (IFNULL(_UserID, 0) = 0 OR n.`UserID` = _UserID)
        AND (
            COALESCE(_State, '') = ''
            OR (_State = 'unread'  AND n.`IsRead` = 0 AND n.`IsDeleted` = 0)
            OR (_State = 'read'    AND n.`IsRead` = 1 AND n.`IsDeleted` = 0)
            OR (_State = 'deleted' AND n.`IsDeleted` = 1)
            OR (_State = 'live'    AND n.`IsDeleted` = 0)
        )
    ORDER BY n.`NotificationID` DESC
    LIMIT mylimit OFFSET myoffset;

    SELECT COUNT(*) AS TotalCount
    FROM `Notifications` n
    LEFT JOIN `Users` u ON u.`UserID` = n.`UserID`
    WHERE
        (
            COALESCE(_Query, '') = ''
            OR n.`Message` LIKE mylike
            OR u.`Email`   LIKE mylike
        )
        AND (COALESCE(_Type, '') = '' OR n.`Type` = _Type)
        AND (IFNULL(_UserID, 0) = 0 OR n.`UserID` = _UserID)
        AND (
            COALESCE(_State, '') = ''
            OR (_State = 'unread'  AND n.`IsRead` = 0 AND n.`IsDeleted` = 0)
            OR (_State = 'read'    AND n.`IsRead` = 1 AND n.`IsDeleted` = 0)
            OR (_State = 'deleted' AND n.`IsDeleted` = 1)
            OR (_State = 'live'    AND n.`IsDeleted` = 0)
        );

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
