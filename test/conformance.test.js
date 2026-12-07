import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluate, EvalError } from '../public/engine/evaluate.js';
import { ParseError } from '../public/engine/parse.js';

const cases = JSON.parse(readFileSync(new URL('../spec/conformance.json', import.meta.url)));
assert.equal(cases.version, 1);

test('draft: constant values and kinds', () => {
    for (const { input, kind, value } of cases.constants) {
        const result = evaluate(input);
        assert.equal(result.constant, true, input);
        assert.equal(result.kind, kind, input);
        // Unlike assert.equal, === treats negative zero as zero.
        assert.ok(result.value === value, `${input}: got ${result.value}, want ${value}`);
    }
});

test('draft: invalid expressions', () => {
    for (const { input } of cases.invalid) {
        assert.throws(() => evaluate(input), (e) => e instanceof ParseError || e instanceof EvalError, JSON.stringify(input));
    }
});

function draws(input, kind) {
    const result = evaluate(input, { samples: 32_768, seed: 42 });
    assert.equal(result.kind, kind, input);
    return result.sorted;
}

function checkProbability(observed, expected, context) {
    assert.ok(Math.abs(observed - expected) <= 0.02, `${context}: got ${observed}, want ${expected}`);
}

test('draft: discrete laws', () => {
    for (const { input, kind, weights } of cases.discrete) {
        const samples = draws(input, kind);
        const counts = new Map(weights.map(([value]) => [value, 0]));
        for (const x of samples) {
            assert.ok(counts.has(x), `${input}: unexpected value ${x}`);
            counts.set(x, counts.get(x) + 1);
        }
        const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
        for (const [value, weight] of weights) {
            checkProbability(counts.get(value) / samples.length, weight / total, `${input}: P(X = ${value})`);
        }
    }
});

test('draft: continuous laws', () => {
    for (const { input, kind, below } of cases.continuous) {
        const samples = draws(input, kind);
        for (const [x, p] of below) {
            const count = samples.reduce((n, value) => n + (value < x), 0);
            checkProbability(count / samples.length, p, `${input}: P(X < ${x})`);
        }
    }
});
