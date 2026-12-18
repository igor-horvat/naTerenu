USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SlipsMakeForRun`;
DELIMITER $$
CREATE PROCEDURE `SlipsMakeForRun`(
    IN  _RunID INT UNSIGNED,
    OUT _Made  INT UNSIGNED,
    OUT _Why   VARCHAR(12)        -- '' | setup | noAccount
)
MyProc:BEGIN
    -- THE SLIPS OF AN ISSUED RUN (PLAN §4.4 step 4: "when charges are issued"; task 13): every
    -- charge of the run through SlipsMakeForCharge, INSIDE THE CALLER'S TRANSACTION (ChargeRunIssueDo:
    -- the treasurer's "Izdajte" and the daily job's "issue automatically"). In setup, or with no
    -- default account, nothing is made and _Why says why. Internal: selects nothing.
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE mycharge, myclub, mymade INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mywhy VARCHAR(12) DEFAULT '';
    DECLARE mycur CURSOR FOR SELECT ch.`ChargeID` FROM `Charges` ch WHERE ch.`RunID` = _RunID ORDER BY ch.`ChargeID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    SET _Made = 0, _Why = '';
    SET myclub = IFNULL((SELECT r.`ClubID` FROM `ChargeRuns` r WHERE r.`RunID` = _RunID LIMIT 1), 0);
    CALL `ClubSendCheck`(myclub, 'parents', mycode);
    IF myclub = 0 OR mycode <> 0 THEN
        SET _Why = 'setup'; LEAVE MyProc;
    END IF;
    CALL `ClubSlipAccountCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SET _Why = 'noAccount'; LEAVE MyProc;
    END IF;
    SET mydone = 0;
    OPEN mycur;
    myloop: LOOP
        FETCH mycur INTO mycharge;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        CALL `SlipsMakeForCharge`(mycharge, 0, mymade, mywhy);
        SET _Made = _Made + mymade;
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
END $$

DELIMITER ;
