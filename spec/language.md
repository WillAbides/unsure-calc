# Unsure-calc expression language (draft)

```
9am - 15m~30m
```

If you need to arrive at 9am and the trip takes between 15 and 30 minutes, this expression computes
when to leave. Its result is a departure time uniformly distributed between 8:30am and 8:45am.

This draft defines a single calculator expression, with no declarations or names. The
[grammar](unsure-calc.ebnf) is the canonical syntax definition, starting at `Expression`. The
grammar and the rules below are normative: an implementation must follow them. Examples and
implementation notes are informative. The [decision log](decisions.md) records design choices and
differences across implementations. Where an existing implementation disagrees with this
specification, the specification wins.

## Values and uncertainty

A [valid](#validity-and-conformance) expression has a kind and a probability distribution (its law)
over real values of that kind. A constant is a law that puts probability 1 on a single value. The
language has three kinds:

| Kind       | Meaning                                                      |
|------------|--------------------------------------------------------------|
| `number`   | A plain number without a unit.                               |
| `duration` | A signed length of time in minutes.                          |
| `time`     | A point on a time axis in minutes from midnight on day zero. |

The time axis extends in both directions. Arithmetic never wraps at midnight and ignores dates,
time zones, and daylight saving rules. An implementation checks the kind of every subexpression,
including every branch of a choice, before evaluating.

Every nonconstant range and every choice evaluates independently, so two operands vary
independently even when spelled the same way. Arithmetic acts on drawn values, not on means or
range endpoints. For operands `X` and `Y`, the result has the law of `x op y` for independent draws
`x` from `X` and `y` from `Y`. This defines the result without forcing an implementation to sample.

Example: `(0|1) - (0|1)` produces -1, 0, and 1 with probabilities 1/4, 1/2, and 1/4, because the
two choices do not have to pick the same value.

## Text and tokens

Input is a sequence of Unicode characters, read left to right. Between tokens, skip characters
matched by the grammar's `space` rule: space (U+0020), horizontal tab (U+0009), line feed (U+000A),
and carriage return (U+000D). No other character counts as whitespace.

The tokens are `clock`, `duration`, `number`, `rangeOp`, signs, arithmetic operators, the vertical
bar, and parentheses. At each token boundary, take the longest token that starts at the next
character. A valid input has one expression, followed only by optional whitespace and end of input.
Blank input is invalid.

Never delete whitespace to merge separate tokens. Only `clock` and `duration` allow whitespace
inside a token, and only at the positions shown in the grammar. Operators need no surrounding
whitespace. `~~`, `<~`, and `~>` are single tokens.

Digits are ASCII decimal digits, and the decimal point is `.`. Suffix letters are ASCII and ignore
case. No other case folding or text normalization applies.

Examples: `\t2\r\n+\n3` is valid and equals 5. `5 3` is two tokens, not `53`. `5:30\tPM` and
`2h\n30m` are each one token. `2h30` is a duration, while `2h 30` leaves a second token and fails.
`1 ~ ~ 2` is not `1~~2`. Non-breaking space (U+00A0), vertical tab (U+000B), form feed (U+000C),
and byte-order mark (U+FEFF) are not whitespace.

## Literals

A number is one or more ASCII digits with at most one decimal point. It can omit digits before or
after the point, but not both, so `.5` and `5.` are valid while `1.2.3` is invalid. A number has
its exact decimal value. Leading zeros do not change the base, and there is no exponent notation
(so `1e3` is invalid).

A `+` or `-` before a number multiplies it by +1 or -1. Because the sign is a separate token,
`- .5` is valid. A signed number can be a range endpoint, as in `-1~+1`. There is no prefix
operator on general expressions, times, or durations. Thus `-5m`, `+5m`, and `+5pm` are invalid.
Repeated signs such as `--2` and `+-2` are also invalid. `0m - 5m` is duration -5.

A duration has the exact value `60h + m` minutes, where `h` is the hour part and `m` is the minute
part (for example, `1.5h30m` is duration 120). A missing part is zero. The minute part is not a
clock field and can exceed 59, as in `1H90` (duration 150). Compute this exact value before
converting to the numerical representation: `0.03h` converts from 1.8 minutes, not from the rounded
product of 0.03 and 60.

A magnitude is a number that always has a digit after any decimal point. Every part followed by a
unit letter (`h` or `m`) is a magnitude, including the hour in `2h30`. Plain numbers allow either
decimal-point spelling, while a duration component requires a digit after the point:

| Spelling | Valid | Meaning                                                |
|----------|-------|--------------------------------------------------------|
| `.5`     | yes   | Number 0.5 (leading digits optional in plain numbers). |
| `5.`     | yes   | Number 5 (trailing digits optional in plain numbers).  |
| `.5h`    | yes   | Duration 30 (leading digits optional in magnitudes).   |
| `5.h`    | no    | A duration component requires a digit after the point. |

For the same reason, `1h.5m` (duration 60.5) and `.5h30` (duration 60) are valid, while `5.h30` and
`1h5.m` are invalid. A minute part can omit its unit only when it immediately follows the hour unit
with no space, and that unmarked minute part must also have a digit before any decimal point. Thus
`2h30.5` is duration 150.5, while `2h.5` and `2h30.` are invalid.

A duration allows whitespace between hour and minute parts only when both carry explicit units. No
whitespace can appear between a magnitude and its unit. Because the unmarked minute part in `2h30`
must follow the hour unit directly, `2h 30` is invalid.

A clock writes either a 1- or 2-digit hour followed by `:MM` (with an optional `am` or `pm`
suffix), or a 1- or 2-digit hour with `am` or `pm`. The minute field `MM` is always two digits.
Whitespace is allowed before the suffix, but not around the colon. For example, `2:30 pm` is valid,
while `2 : 30`, `1:5`, and `5.5pm` are invalid.

Without a suffix, the hour must be 0 through 23. With a suffix, the written hour `h` must be 1
through 12, and any other hour is rejected before conversion. Convert `am` to `h mod 12` and `pm`
to `(h mod 12) + 12`. A missing minute field is zero, and minutes must be 00 through 59. The clock
value is 60 times the converted hour plus the minutes. For example, `12am` is time 0, `12:00 PM` is
time 720, and `24:00` matches the clock shape but is out of range.

Literal values, unit conversions, and range endpoint comparisons are exact. Rounding must not
change endpoint order or equality. Arithmetic and sampling use the implementation's
[numerical representation](#numerical-representation).

## Grouping

From tightest to loosest, the rules are:

| Form          | Grouping                                                                   |
|---------------|----------------------------------------------------------------------------|
| Literal range | Takes two literals. It cannot chain or take a parenthesized endpoint.      |
| `\|`          | One choice among all atoms in the chain, not a sequence of binary choices. |
| `*` `/` `^`   | One level. Apply from left to right.                                       |
| `+` `-`       | One level. Apply from left to right.                                       |

Parentheses group an expression without changing its kind or value. Examples: `2 * 3 ^ 2` means
`(2 * 3) ^ 2`, `2 ^ 3 ^ 2` is 64, and `8 / 2 ^ 2` is 16. Because the sign belongs to the number,
`-2 ^ 2` is 4. `2 * 3|4` multiplies 2 by a choice between 3 and 4. `-(1+2)` and `1~(2+3)` are not
expressions.

## Ranges and choices

To find the common kind of a range or choice, discard `number`. If no kind remains, the result is
`number`. If one kind remains, the result has that kind and plain numbers count as minutes of that
kind. If both `time` and `duration` remain, the expression is invalid.

For all four range operators, compare the left endpoint `a` and right endpoint `b` by exact value
in their common kind, with no tolerance. If `a > b`, the range is invalid. Clock ranges do not wrap
at midnight. If `a = b`, the range is the constant `a` of that kind, regardless of spelling or
unit.

If `a < b`, the range has a nonconstant law, even when the numerical representation cannot separate
`a` from `b`. Endpoint classification is exact, while sampling can round endpoints as described in
[Numerical representation](#numerical-representation). Let `d = b - a`. Each row defines one
distribution:

| Expression | Law                                                                                                     |
|------------|---------------------------------------------------------------------------------------------------------|
| `a~b`      | Uniform on the interval from `a` to `b`.                                                                |
| `a~~b`     | Normal with mean `(a+b)/2` and standard deviation `d/4`. Values are not clipped to the interval.        |
| `a<~b`     | `a + dX` where `X` has the beta distribution with parameters (2, 5).                                    |
| `a~>b`     | `a + dX` where `X` has the beta distribution with parameters (5, 2).                                    |

On `[0,1]`, the two beta densities are `30x(1-x)^4` and `30x^4(1-x)`, and both are zero outside
`[0,1]`.

Examples: `60<~1h` is a constant duration of 60 minutes. `1.8m~0.03h` and `0.03h~1.8m` are each the
constant duration 1.8. `11pm~1am`, `0.03h~1.7999999999999999m`, and `1.00000000000000001~1` are
invalid. `1~1.00000000000000001` is a uniform range, not a constant. `6~~14` has mean 10 and
standard deviation 2, with about 95.45% of its probability between 6 and 14.

A choice of `n` branches picks each branch with probability `1/n` and returns its value. Repeated
branches keep their own weight. Example: `1|2|3` gives `3` probability 1/3, while `(1|2)|3` gives
`3` probability 1/2. `5pm|30m` fails the kind rule even though evaluation picks only one branch.

## Arithmetic

Use real addition, subtraction, multiplication, division, and exponentiation on the numeric values
in minutes or plain numbers. The table gives the result kind (`N` for `number`, `D` for `duration`,
`T` for `time`, and `-` for an invalid combination):

| Left | Right | `+` | `-` | `*` | `/` | `^` |
|------|-------|-----|-----|-----|-----|-----|
| N    | N     | N   | N   | N   | N   | N   |
| N    | D     | D   | D   | D   | -   | -   |
| N    | T     | T   | -   | -   | -   | -   |
| D    | N     | D   | D   | D   | D   | -   |
| D    | D     | D   | D   | -   | N   | -   |
| D    | T     | T   | -   | -   | -   | -   |
| T    | N     | T   | T   | -   | -   | -   |
| T    | D     | T   | T   | -   | -   | -   |
| T    | T     | -   | D   | -   | -   | -   |

In addition or subtraction with a time or duration, a plain number counts as minutes. When scaling
a duration, a plain number is a multiplier. Division by zero has no value.

For a positive base, `x^y` is the real power. For every real base `x`, `x^0` is 1, including `0^0`.
Zero to a positive power is zero, and zero to a negative power has no value.

A negative base requires an integer exponent `n`. For positive `n`, `x^n` is the product of `n`
factors of `x`, and for negative `n` it is `1 / x^(-n)`. With a noninteger exponent, a negative
base has no value, as in `(-8)^0.5` and `(-8)^(1/3)`.

Examples: `10am - 9am` is duration 60. `1am + 24h - 11pm` is duration 120. `2h / 30m` is number 4.
`9am + 5pm` is invalid no matter how an application displays results.

An operation is undefined if a rule above gives it no value, or if either operand is undefined.
Only the chosen branch of a choice contributes to a draw, so an undefined operation in an unchosen
branch does not affect that draw.

Examples: `1/(1/0)`, `(1/0)^0`, and `((-8)^0.5)^0` are undefined.

Implementation note: binary64 arithmetic produces infinity or NaN for some undefined operations,
and later operations can turn those back into finite numbers (for example, 1 divided by infinity is
0, and NaN to the power 0 is 1). Checking only the final value misses these cases.

## Numerical representation

The rules above use exact real values. An implementation computes with a numerical representation
such as binary64. For arithmetic and sampling, it can round literal values, range endpoints, range
draws, and operation results to that representation. Range endpoint comparison still uses exact
values. Domain rules for undefined operations apply to the represented operands: a divisor that
rounds to zero is zero, and an exponent that rounds to an integer is an integer.

Literal values and range endpoints remain exact during parsing and static checks. An implementation
can defer converting a literal to its numerical representation until evaluation reaches it. An
overflow while converting a literal in an unchosen branch does not cause an error. Conversion
overflow on the evaluated path is an error.

The range laws define `d = b - a` as an exact value. A sampler does not have to compute `d`
directly in its numerical representation. It can use an equivalent method to avoid overflow in an
intermediate calculation. Overflow in such an internal calculation is not itself a language error.

A value overflows when its magnitude is too large for the representation. The evaluated path
includes every value and operation reached during evaluation, and excludes branches a choice does
not pick. Overflow in a language value or operation on this path is an error. The implementation
must not continue with infinity or a substitute value. A representation with a wider range can
evaluate the same expression without error.

When a nonzero value is too small for the representation, underflow can round it to zero, and the
rules then treat it as zero. Every rule also treats negative zero as zero, including division by
zero and powers: `1/(0*-1)` divides by zero, and `(0*-1)^0.5` is 0.

Implementation note: the web engine uses binary64 and converts each literal to the nearest binary64
value. Magnitudes above about 1.8 × 10^308 overflow, so `1/(10^400)` fails. `10^-400` underflows to
0, so `1/(1/(10^-400))` divides by zero.

## Validity and conformance

An expression is valid if its result is defined with probability one. A valid expression has a kind
and a law, while an invalid expression has no law. Syntax, literal, kind, and range endpoint rules
apply to the whole expression, including every choice branch. Undefined arithmetic and overflow
rules apply along the evaluated path.

For example, `1/(0|1)` is undefined with probability 1/2 and has no valid law. `1/(0~1)` is valid
because a uniform draw equals exactly 0 with probability zero.

An implementation must report an error instead of a value for:

* A syntax error, including an incomplete expression.
* An invalid literal value.
* An invalid kind combination.
* Reversed range endpoints.
* Undefined arithmetic with probability one on represented operands, such as `1/(1/(0|0))`.
* Overflow on the evaluated path with probability one.

An implementation can also report an error for an invalid expression that is undefined on only some
draws. When several errors apply, this draft does not prescribe which one to report.

An implementation can estimate a law by sampling. A run takes a finite number of independent draws
of the whole expression and must fail if any draw hits an undefined result or overflows on its
evaluated path, without discarding or retrying that draw. Because a finite sample can miss a rare
undefined result, a successful run estimates the law without proving validity.

Validity uses exact values, while a calculation sees represented values. The exponent `1+10^-20` is
not an integer, so `(-8)^(1+10^-20)` is invalid. In binary64, that exponent rounds to 1, so the
power is defined and an implementation that reports -8 conforms. Conversely, an overflow, an
underflow to zero, or a range draw of exactly zero can make a calculation of a valid expression
fail.

Conformance covers kinds, values, probability laws, and required errors. The random generator, its
seeds, exact draws, error wording, and source offsets are implementation-specific. Conformance also
leaves sample counts, summary statistics, display rounding, clock formatting, and histograms to the
implementation. The [conformance cases](conformance.md) test selected consequences of the rules
without requiring a specific sampling algorithm.

Implementation note: the web sampler evaluates only the chosen branch of each choice and stops a
run at the first undefined operation or overflow. Without an explicit seed, the web engine derives
one from the sample count and the expression with whitespace removed and letters lowercased. With
the same sample count, spellings that differ only in whitespace or letter case replay the same
draws. The sample minimum and maximum of a run are not the endpoints of a normal distribution.
