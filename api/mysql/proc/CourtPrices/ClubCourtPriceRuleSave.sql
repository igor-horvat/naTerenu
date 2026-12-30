USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCourtPriceRuleSave`;
DELIMITER $$
CREATE PROCEDURE `ClubCourtPriceRuleSave`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _RuleID      INT UNSIGNED,      -- 0 = a new rule
    IN _PlaceID     INT UNSIGNED,      -- 0 = every court of the club; a court = that court's own (it wins over the club's)
    IN _Label       VARCHAR(60),       -- "Večer", "Ljeto vikend": the rule's name on the console, the booking's line and a refusal
    IN _Days        TINYINT UNSIGNED,  -- the weekdays' bits, Monday = 1 ... Sunday = 64; 127 every day
    IN _FromTime    VARCHAR(5),        -- 'HH:MM' on the half hour
    IN _ToTime      VARCHAR(5),        -- 'HH:MM' on the half hour, at the latest '24:00'
    IN _FromDate    DATE,              -- NULL = open
    IN _ToDate      DATE,              -- NULL = open
    IN _MemberCents INT UNSIGNED,      -- per hour, may be 0
    IN _GuestCents  INT UNSIGNED,      -- per hour when a guest plays
    IN _LightsCents INT UNSIGNED       -- the lights' surcharge per hour on a court with lights
)
MyProc:BEGIN
    -- A PRICE RULE OF THE COURTS (PLAN §4.18 step 11; task 71): what an hour costs a member and a guest, on every court or one, on
    -- some weekdays, in a window of the day, in a period of the year, with an optional surcharge for the lights. THE PRESIDENT OR THE
    -- TREASURER (the money), with the feature 'courtPrices' on (ClubFeatureCheck), also in setup (to prepare). THE RULES OF ONE
    -- SCOPE NEVER OVERLAP (118078): two rules of every court, or two of one court, sharing a weekday, a minute of the day and a day
    -- of the year; a court's own rule over the club's is no overlap: it wins where it holds (CourtPriceFill). courtPriceRules.ts
    -- priceRuleRefusal / priceRuleClash are the twins; the controller names the rule met (CodedException {{rule}}).
    -- Changing a rule changes no booking already made: each froze its price (Bookings.PriceCents).
    -- Codes: 117001 | 117002 | 117003 | 117004 | 118035-118037 | 118081 no such rule | 118051 no such court | 118077 the rule's data
    --        | 118078 it overlaps another.
    -- Sets: rule { RuleID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myid INT UNSIGNED DEFAULT IFNULL(_RuleID, 0);
    DECLARE myplace INT UNSIGNED DEFAULT NULLIF(IFNULL(_PlaceID, 0), 0);
    DECLARE mylabel VARCHAR(60) DEFAULT LEFT(TRIM(IFNULL(_Label, '')), 60);
    DECLARE myfrom, myto TIME DEFAULT NULL;
    DECLARE myclash INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubCourtPriceRuleSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(_ClubID, 'courtPrices', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'courtPrices', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myid > 0 AND NOT EXISTS (SELECT 1 FROM `CourtPriceRules` r WHERE r.`RuleID` = myid AND r.`ClubID` = _ClubID) THEN
        SELECT 118081 AS exit_code; LEAVE MyProc;
    END IF;
    IF myplace IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `Places` p WHERE p.`PlaceID` = myplace AND p.`ClubID` = _ClubID AND p.`Kind` = 'court') THEN
        SELECT 118051 AS exit_code; LEAVE MyProc;
    END IF;
    -- the rule's data (priceRuleRefusal, in its order)
    IF IFNULL(_Days, 0) < 1 OR _Days > 127 THEN
        SELECT 118077 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_FromTime, '') NOT REGEXP '^([01][0-9]|2[0-3]):(00|30)$'
       OR IFNULL(_ToTime, '') NOT REGEXP '^(([01][0-9]|2[0-3]):(00|30)|24:00)$' THEN
        SELECT 118077 AS exit_code; LEAVE MyProc;
    END IF;
    SET myfrom = TIME(CONCAT(_FromTime, ':00')), myto = TIME(CONCAT(_ToTime, ':00'));
    IF myto <= myfrom THEN
        SELECT 118077 AS exit_code; LEAVE MyProc;
    END IF;
    IF _FromDate IS NOT NULL AND _ToDate IS NOT NULL AND _ToDate < _FromDate THEN
        SELECT 118077 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_MemberCents, 0) > 100000 OR IFNULL(_GuestCents, 0) > 100000 OR IFNULL(_LightsCents, 0) > 100000 THEN
        SELECT 118077 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    -- one save of the club's prices at a time: two parallel saves cannot both pass the overlap
    SELECT c.`ClubID` INTO myclash FROM `Clubs` c WHERE c.`ClubID` = _ClubID FOR UPDATE;
    SET myclash = 0;
    SELECT r.`RuleID` INTO myclash FROM `CourtPriceRules` r
        WHERE r.`ClubID` = _ClubID AND r.`RuleID` <> myid AND r.`PlaceID` <=> myplace AND (r.`Days` & _Days) <> 0
          AND r.`FromTime` < myto AND myfrom < r.`ToTime`
          AND IFNULL(r.`FromDate`, '1000-01-01') <= IFNULL(_ToDate, '9999-12-31') AND IFNULL(_FromDate, '1000-01-01') <= IFNULL(r.`ToDate`, '9999-12-31')
        ORDER BY r.`RuleID` LIMIT 1;
    IF IFNULL(myclash, 0) > 0 THEN
        ROLLBACK;
        SELECT 118078 AS exit_code; LEAVE MyProc;
    END IF;
    IF myid = 0 THEN
        INSERT INTO `CourtPriceRules` (`ClubID`, `PlaceID`, `Label`, `Days`, `FromTime`, `ToTime`, `FromDate`, `ToDate`,
                `MemberCents`, `GuestCents`, `LightsCents`)
            VALUES (_ClubID, myplace, mylabel, _Days, myfrom, myto, _FromDate, _ToDate,
                IFNULL(_MemberCents, 0), IFNULL(_GuestCents, 0), IFNULL(_LightsCents, 0));
        SET myid = LAST_INSERT_ID();
    ELSE
        UPDATE `CourtPriceRules` SET `PlaceID` = myplace, `Label` = mylabel, `Days` = _Days, `FromTime` = myfrom, `ToTime` = myto,
                `FromDate` = _FromDate, `ToDate` = _ToDate, `MemberCents` = IFNULL(_MemberCents, 0), `GuestCents` = IFNULL(_GuestCents, 0),
                `LightsCents` = IFNULL(_LightsCents, 0)
            WHERE `RuleID` = myid AND `ClubID` = _ClubID;
    END IF;
    COMMIT;
    SELECT 'rule' AS _set, myid AS `RuleID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
