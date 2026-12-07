# Conformance cases

[`conformance.json`](conformance.json) holds selected outcomes from the [draft rules](language.md)
that do not depend on binary64 rounding. Expectations come from arithmetic and the stated
probability laws, not from recording a calculator run. Exact draws, seeds, error messages, source
offsets, and outcomes that depend on the numerical representation are implementation-specific.

Every `invalid` case must fail without relying on random draws or representation-specific rounding.

## Format (version 1)

The top-level JSON object has a numeric `version` field (currently `1`) and four arrays:
`constants`, `invalid`, `discrete`, and `continuous`. Every case has an `input` string.

Pass each `input` string to the implementation as decoded from JSON, without trimming, lowercasing,
or normalizing whitespace. Compare numeric values rather than formatted text. Time and duration
values are in minutes.

Note: the web UI's single-line expression field keeps spaces and tabs, and converts line breaks and
other JavaScript whitespace characters to spaces. Conformance cases bypass that UI step and test
the parser's strict whitespace rule directly.

Numeric fields are JSON numbers: read each number's decimal text as an exact decimal, then convert
it to the implementation's numerical representation before comparing.

`constants` cases give a `kind` and a numeric `value`. Compare the expected value for exact
equality after converting to the numerical representation. If the implementation samples constants,
every draw must equal that value. Negative zero equals zero. These cases also exercise valid space,
tab, line feed, and carriage return, including inside clock and duration literals.

`invalid` cases carry an informational `reason` naming the broken rule: `syntax`, `literal` (an
out-of-range value), `kind`, or `domain` (undefined arithmetic or reversed endpoints). The test
does not require a specific error class, message, or phase. Some `invalid` cases place disallowed
whitespace (anything other than space, tab, line feed, or carriage return) between tokens or inside
literals, and implementations must reject it in either position.

`discrete` cases give a `kind` and a complete `weights` array of `[value, weight]` pairs. Each
probability is its positive integer weight divided by the sum of all weights. A test must fail if
any unlisted value appears.

`continuous` cases give a `kind` and a `below` array of `[x, p]` pairs, where `p` is the
probability of a value strictly below `x`. Decimal probabilities are rounded to within
`0.00000001`.

An implementation can check laws analytically, or a sampling harness can compare observed
frequencies against the stated probabilities. The JavaScript harness uses 32,768 draws and an
absolute probability tolerance of 0.02, though neither that tolerance nor its seed defines the
language. Do not compare individual draws or require the implementation to expose a syntax tree.

## Derivations (informative)

* In `(1|2)|3`, the outer choice gives 3 half the mass. Splitting the other half gives weights
  `1:1:2`.
* For the difference of two independent fair choices from `{0,1}`, the four ordered pairs give
  `0,-1,1,0`.
* In `7am~480`, the endpoints are 420 and 480 minutes. The first 15 of the 60 minutes carry
  probability 1/4.
* In `6m~~14m`, the mean is 10 and the standard deviation is 2. The thresholds 6 and 8 are two and
  one standard deviations below the mean.
* Integrating the `0<~1` beta (2, 5) density to `x` gives `1 - (1-x)^5(1+5x)`, which equals 57/64
  at one half. For `0~>1`, the beta (5, 2) law gives 7/64 below one half.

## Running the tests

From the repository root, run `npm run check:spec` with Node.js and Go 1.20 or later. If the
pinned Go module is not cached locally, the first run downloads it. The command runs Go's
`ebnflint` on the standalone grammar, then runs the conformance cases against the web engine. The
linter checks grammar notation, references, lexical rule dependencies, and reachability from
`Expression`, though it does not parse calculator inputs or prove that the web parser implements
the grammar. Without Go, `npm test` runs the conformance cases directly.
