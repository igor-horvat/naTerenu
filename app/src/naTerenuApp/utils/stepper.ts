/**
 * The Stepper's numbers (task 46 = weAndMe's task 51, TempoLab's task 109 and KenoLogic's task 16; components/Stepper;
 * ~/_mycode/_docs/ONE-HAND-DESIGN.md R9, "choose, don't type"): − and + move the value by one step inside its range,
 * landing on the step's grid, and a button that could not move it is off.
 *
 * A stored value off the grid is shown and kept as it is until a press moves it: a reminder at 07:13 on a grid of 5
 * minutes stays 07:13 on screen, and − takes it to 07:10, + to 07:15 (the grid line on each side, not a whole step
 * away); 71.3 kg with a step of 0.5 goes to 71 or 71.5.
 *
 * A press never moves the value the other way: a stored value above the range comes back to `max` with −, and its + is
 * off (and the same below `min`).
 *
 * An optional "off" end: past `min` (`off: 'below'`) or `max` (`off: 'above'`) the value is `null`, off ("No limit",
 * "Ongoing"); the press the other way brings it back at that end.
 *
 * Pure, tested in utils/__tests__/stepper.test.ts.
 */

export interface StepRange {
    min: number;
    max: number;
    /** Default 1. */
    step?: number;
    /** An end past which the value is off (`null`): − from `min` ('below'), or + from `max` ('above'). None: never off. */
    off?: 'below' | 'above';
}

/** A stepper's value: a number, or `null` for off. */
export type StepValue = number | null;

/** Decimals of the step (0.5 → 1, 0.25 → 2), so the sum does not carry 0.30000000000000004. */
const decimals = (step: number) => {
    const s = String(step);
    const at = s.indexOf('.');
    return at < 0 ? 0 : s.length - at - 1;
};

const clamp = (v: number, { min, max }: StepRange) => Math.min(max, Math.max(min, v));

/** The value after a press: `dir` −1 for −, +1 for +; on the step's grid, inside the range, or off past its off end. */
export function stepValue(value: StepValue, dir: -1 | 1, range: StepRange): StepValue {
    if (value === null || !Number.isFinite(value)) {
        // Off: the press away from the off end brings it back there; the other press leaves it off.
        if (range.off === 'below') return dir > 0 ? range.min : null;
        if (range.off === 'above') return dir < 0 ? range.max : null;
        // Nothing set and no off end: it comes in at the start of the range.
        return range.min;
    }
    if (range.off === 'below' && dir < 0 && value <= range.min) return null;
    if (range.off === 'above' && dir > 0 && value >= range.max) return null;
    const step = range.step && range.step > 0 ? range.step : 1;
    const d = decimals(step);
    const grid = (value - range.min) / step;
    // Off the grid: the first press goes to the grid line on its side; on it, one whole step.
    const at = Math.abs(grid - Math.round(grid)) < 1e-9 ? Math.round(grid) + dir : dir > 0 ? Math.ceil(grid) : Math.floor(grid);
    const next = clamp(Number((range.min + at * step).toFixed(d)), range);
    // Never the other way: + on a value above the range (a stored :57 on a grid that ends at :55) cannot move it.
    return (dir > 0 && next < value) || (dir < 0 && next > value) ? value : next;
}

/** Whether the button would change the value (one outside the range: the press brings it in). */
export const canStep = (value: StepValue, dir: -1 | 1, range: StepRange): boolean => stepValue(value, dir, range) !== value;
