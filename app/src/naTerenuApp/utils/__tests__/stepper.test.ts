import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { canStep, stepValue } from '../stepper';

describe('the Stepper\'s numbers (utils/stepper.ts, task 46 = weAndMe\'s 51, TempoLab\'s task 109)', () => {
    const days = { min: 1, max: 30 };
    it('moves one step, inside the range', () => {
        assert.equal(stepValue(7, 1, days), 8);
        assert.equal(stepValue(7, -1, days), 6);
        assert.equal(stepValue(30, 1, days), 30);
        assert.equal(stepValue(1, -1, days), 1);
        // A value outside the range comes back to its end, never the other way.
        assert.equal(stepValue(45, -1, days), 30);
        assert.equal(stepValue(0, 1, days), 1);
        assert.equal(stepValue(45, 1, days), 45);
        assert.equal(stepValue(0, -1, days), 0);
        assert.equal(canStep(45, 1, days), false);
        assert.equal(canStep(45, -1, days), true);
    });

    it('lands on the step\'s grid, without float dust', () => {
        const kg = { min: 30, max: 200, step: 0.5 };
        assert.equal(stepValue(71.3, 1, kg), 71.5);
        assert.equal(stepValue(71.3, -1, kg), 71);
        assert.equal(stepValue(71.5, 1, kg), 72);
        assert.equal(stepValue(0.1, 1, { min: 0, max: 1, step: 0.1 }), 0.2);
        assert.equal(stepValue(0.2, 1, { min: 0, max: 1, step: 0.1 }), 0.3);
        // A step that is not one (0, negative) is 1.
        assert.equal(stepValue(5, 1, { min: 0, max: 10, step: 0 }), 6);
        assert.equal(stepValue(5, 1, { min: 0, max: 10, step: -2 }), 6);
    });

    it('a stored value off the grid is shown and kept until a press moves it to the grid line on that side', () => {
        // A reminder's minute at :13 on a grid of 5: :10 or :15, not a whole step away.
        const minutes = { min: 0, max: 55, step: 5 };
        assert.equal(stepValue(13, -1, minutes), 10);
        assert.equal(stepValue(13, 1, minutes), 15);
        assert.ok(canStep(13, 1, minutes) && canStep(13, -1, minutes));
        // :57 is past the grid's last line (:55): − takes it there, + cannot move it.
        assert.equal(stepValue(57, -1, minutes), 55);
        assert.equal(stepValue(57, 1, minutes), 57);
        // A remind-me 12 km before a service on a grid of 100.
        const km = { min: 0, max: 5000, step: 100 };
        assert.equal(stepValue(1250, 1, km), 1300);
        assert.equal(stepValue(1250, -1, km), 1200);
        assert.equal(stepValue(1300, 1, km), 1400);
    });

    it('an "off" end: past it the value is off (null), and the other press brings it back at that end', () => {
        const limit = { min: 15, max: 240, step: 15, off: 'below' as const };
        assert.equal(stepValue(15, -1, limit), null, '− from the smallest: "No limit"');
        assert.equal(stepValue(null, 1, limit), 15);
        assert.equal(stepValue(null, -1, limit), null);
        assert.equal(canStep(null, -1, limit), false);
        assert.equal(canStep(null, 1, limit), true);
        assert.equal(canStep(15, -1, limit), true);
        assert.equal(stepValue(30, -1, limit), 15);
        const top = { min: 1, max: 12, off: 'above' as const };
        assert.equal(stepValue(12, 1, top), null, '+ from the largest: "Ongoing"');
        assert.equal(stepValue(null, -1, top), 12);
        assert.equal(stepValue(null, 1, top), null);
        // Without an off end nothing is ever off: an unset value comes in at the start.
        assert.equal(stepValue(null, 1, days), 1);
        assert.equal(stepValue(null, -1, days), 1);
        assert.equal(stepValue(Number.NaN, 1, days), 1);
    });

    it('a button that cannot move the value is off', () => {
        assert.equal(canStep(30, 1, days), false);
        assert.equal(canStep(30, -1, days), true);
        assert.equal(canStep(1, -1, days), false);
        assert.equal(canStep(15, 1, days), true);
        assert.equal(canStep(0, 1, days), true);
    });
});
