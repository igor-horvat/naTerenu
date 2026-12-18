USE `naTerenu`;
DROP PROCEDURE IF EXISTS `HrWorkdayShift`;
DELIMITER $$
CREATE PROCEDURE `HrWorkdayShift`(
    IN  _Day    DATE,
    IN  _N      INT,              -- 0 = _Day itself when it is a working day, else the next working day; n > 0 = the n-th working day AFTER _Day
    OUT _Result DATE
)
MyProc:BEGIN
    -- CROATIAN WORKING DAYS (task 25; the registers' deadlines: "RNO within 7 working days", "a deadline on a holiday moves to the
    -- next working day"). Not working: Saturday, Sunday and the public holidays of the Zakon o blagdanima, spomendanima i neradnim
    -- danima (NN 110/19): 1.1., 6.1., Easter Monday, 1.5., 30.5., Corpus Christi (Easter + 60), 22.6., 5.8., 15.8., 1.11., 18.11.,
    -- 25.12., 26.12. (Easter Sunday is a Sunday.) Easter by the anonymous Gregorian algorithm. obligationRules.ts workdayShift is the
    -- twin (obligations.db.spec.ts compares every day of several years). Internal: no result set.
    DECLARE myd DATE DEFAULT _Day;
    DECLARE myleft INT DEFAULT GREATEST(IFNULL(_N, 0), 0);
    DECLARE myy, mya, myb, myc, myk1, mye, myf, myg, myh, myi, myk, myl, mym, myx INT DEFAULT 0;
    DECLARE myeyear INT DEFAULT 0;
    DECLARE myeaster DATE DEFAULT NULL;
    DECLARE myoff TINYINT UNSIGNED DEFAULT 0;
    DECLARE mysafe INT DEFAULT 0;
    SET _Result = NULL;
    IF _Day IS NULL THEN
        LEAVE MyProc;
    END IF;
    IF myleft > 0 THEN
        SET myd = myd + INTERVAL 1 DAY;
    END IF;
    myloop: LOOP
        IF YEAR(myd) <> myeyear THEN
            SET myy = YEAR(myd);
            SET mya = myy MOD 19, myb = myy DIV 100, myc = myy MOD 100;
            SET myk1 = myb DIV 4, mye = myb MOD 4, myf = (myb + 8) DIV 25;
            SET myg = (myb - myf + 1) DIV 3;
            SET myh = (19 * mya + myb - myk1 - myg + 15) MOD 30;
            SET myi = myc DIV 4, myk = myc MOD 4;
            SET myl = (32 + 2 * mye + 2 * myi - myh - myk) MOD 7;
            SET mym = (mya + 11 * myh + 22 * myl) DIV 451;
            SET myx = myh + myl - 7 * mym + 114;
            SET myeaster = STR_TO_DATE(CONCAT(myy, '-', myx DIV 31, '-', (myx MOD 31) + 1), '%Y-%c-%e');
            SET myeyear = myy;
        END IF;
        SET myoff = IF(WEEKDAY(myd) >= 5
                       OR DATE_FORMAT(myd, '%m-%d') IN ('01-01', '01-06', '05-01', '05-30', '06-22', '08-05', '08-15', '11-01', '11-18', '12-25', '12-26')
                       OR myd = myeaster + INTERVAL 1 DAY OR myd = myeaster + INTERVAL 60 DAY, 1, 0);
        IF myoff = 0 THEN
            IF myleft <= 1 THEN
                LEAVE myloop;
            END IF;
            SET myleft = myleft - 1;
        END IF;
        SET myd = myd + INTERVAL 1 DAY;
        SET mysafe = mysafe + 1;
        IF mysafe > 400 THEN
            LEAVE MyProc;
        END IF;
    END LOOP;
    SET _Result = myd;
END $$

DELIMITER ;
