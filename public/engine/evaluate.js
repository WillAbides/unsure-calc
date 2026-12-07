// Port of evaluate() in reference/complete_calculator_time.py.

import { parse, isStochastic, repr } from './parse.js';
import { sample, constantValue, hashSeed, EvalError } from './sample.js';
import { summarize, pathMedians } from './stats.js';

export { EvalError };

// Returns, for a constant expression:
//   { kind, constant: true, value, ast }
// and otherwise:
//   { kind, constant: false, n, mean, median, std, min, max, percentiles,
//     pathMedians, sorted, ast }
// kind is 'time' | 'duration' | 'number' (see parse). sorted holds every
// sample in ascending order; pathMedians is null unless the expression has '|'.
// A constant expression ignores samples, which must otherwise be a positive
// safe integer.
export function evaluate(expr, { samples = 100_000, seed = null } = {}) {
    const { ast, kind, canonical } = parse(expr);

    if (!isStochastic(ast)) {
        return { kind, constant: true, value: constantValue(ast), ast: repr(ast) };
    }

    if (!Number.isSafeInteger(samples) || samples <= 0) {
        throw new RangeError(`Sample count must be a positive safe integer, got ${samples}`);
    }

    const drawn = sample(ast, samples, seed ?? hashSeed(`${canonical}#${samples}`));
    const sorted = drawn.samples.slice().sort();

    return {
        kind,
        constant: false,
        ...summarize(sorted),
        pathMedians: drawn.pathIds ? pathMedians(drawn.samples, drawn.pathIds) : null,
        sorted,
        ast: repr(ast),
    };
}
