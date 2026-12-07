# Draft decisions and implementation differences (informative)

The baseline is one expression as defined by the grammar. This draft is a proposal, not a copy of
any existing parser. The normative rules are in [language.md](language.md). This file records why
the draft chose them and how selected implementations differ.

## Resolved decisions

### Syntax and literals

Clock suffixes apply to the written hour before conversion, avoiding the quirk of accepting `13am`
while rejecting `13pm`. The language rules define the exact clock forms and hour limits.

Whitespace is a small fixed set so runtimes cannot alter the language through their own whitespace
classes. Token boundaries stay significant, and internal whitespace appears only where a literal
rule permits it.

Duration forms keep a compact abbreviated minute part, while a separated part needs its own unit.
That keeps whitespace rules clear and leaves room for future units. Clock suffixes allow preceding
whitespace because forms like `5:30 PM` are standard notation.

Literal values, unit conversions, and endpoint comparisons are exact. Duration conversion happens
before rounding, so `0.03h` represents 1.8 minutes. Exact endpoint order also keeps a range when
distinct endpoints collapse to the same binary64 value, as covered in the engine tests.

The grammar keeps decimal syntax simple and omits exponent notation. It supports signed number
literals, but excludes general prefix operators and expression-valued range endpoints.

### Laws and arithmetic

Equal endpoints form a constant, and reversed endpoints are invalid. This avoids implicit clock
wrapping and treats all four range operators the same way.

`*`, `/`, and `^` share one precedence level, grouped from left to right. This preserves the
existing web and Python grouping rules, even though standard math groups powers differently.

Undefined arithmetic propagates so an intermediate infinity or NaN cannot turn back into a finite
number. `0^0` is 1, and a negative base requires an integer exponent so results stay real-valued.

Validity belongs to the expression, not to a finite sample. A sampler fails when it hits an
undefined result or overflow, and never discards or retries that draw. Because the web generator
has 2³² possible outputs, including zero, a valid continuous range that includes zero can still
fail a run.

### Numerical representation and conformance

Literal values and range endpoints stay exact. Arithmetic and sampling can use a finite numerical
representation, with domain rules applied to represented operands. Implementations can therefore
use ordinary arithmetic while keeping exact syntax-level decisions.

Overflow on the evaluated path is an error. A wider representation can evaluate an expression that
overflows in binary64. The web sampler can also overflow while computing a range width even when
the bounded interval lies within binary64's finite magnitude range. That is a limit of the web
sampler, not a language rule. A sampler can use another equivalent method to avoid that intermediate
overflow.

Underflow can produce zero, and negative zero has the same language meaning as zero. The web UI can
still display a negative-zero result as `-0`, since display is outside conformance.

Conformance fixtures cover portable kinds, values, laws, and required errors, leaving exact draws,
seeds, error messages, and source offsets to each implementation. The web app keeps deterministic
replay by deriving its seed from the sample count and the expression with whitespace removed and
letters lowercased. Its source positions use JavaScript string indices.

## Compatibility evidence

Sources: the [web parser](../public/engine/parse.js) and [sampler](../public/engine/sample.js) at
baseline `9891042`, the bundled [Python parser](../reference/complete_calculator_time.py),
[time conversions](../reference/time_support.py), and
[distributions](../reference/complete_calculator.py). The Dart comparison uses the upstream
[parser](https://github.com/filiph/unsure/blob/7925917d47a1682ff0794c2bef5f392b99e7b347/lib/src/parser.dart),
[syntax tree](https://github.com/filiph/unsure/blob/7925917d47a1682ff0794c2bef5f392b99e7b347/lib/src/ast.dart),
[normal distribution](https://github.com/filiph/unsure/blob/7925917d47a1682ff0794c2bef5f392b99e7b347/lib/src/normal_distribution.dart),
and [parser tests](https://github.com/filiph/unsure/blob/7925917d47a1682ff0794c2bef5f392b99e7b347/test/parser_test.dart).
These are comparisons of specific implementations, not requirements to accept their dialects.

### Text and literals

The earlier web parser used JavaScript `\s`, which accepts more characters than the draft's fixed
whitespace set. The time-aware Python parser strips ordinary spaces before parsing, so `5 3`
becomes 53, though it leaves tabs and line breaks alone. It also consumes `2h30` while counting
only the marked hours.

The web language accepts `5pm`, `.5`, and `0m`. The Python time parser rejects all three because
its clocks need a colon, its numbers need a leading digit, and its durations must be nonzero.
Python also requires digits on both sides of a decimal point in durations and whole minutes after
hours. Dart requires digits on both sides of decimal points and has no duration units. None of
these implementations accepts exponent notation.

### Grouping and kinds

Python computes with minute values and uses a flag for clock formatting, so it displays
`10:00 - 9:00` as a clock and accepts `9:00 + 17:00`. Dart has no clock or duration literals. In
Dart, `5m` means five million.

Dart puts powers above multiplication and groups them from the right. It also accepts general
prefix negation and nonrandom expressions as range endpoints.

### Errors and numeric behavior

Python reports division by zero where it occurs, but computes `(-8)^0.5` as a complex number. Dart
can skip an operand when the other operand fixes the result, giving 0 for `1/(1/0)` and 1 for
`(1/0)^0` and `((-8)^0.5)^0`. For `(-8)^(1/3)`, Python gives a complex number and Dart's `pow`
returns NaN.

Python reports overflow only from a power. A product such as `10^308*10` or a 401-digit literal can
become infinity without an error, and division by that value gives 0. The web engine and Python
reject division by values that underflow to zero, including negative zero.

### Ranges and sampling

The earlier web engine and Python time parser rounded hour parts before multiplying by 60. The
current web engine converts durations and compares endpoint values exactly.

Dart reads `10+-2` as a normal law centered at 10 and accepts `±`. Its parser also includes named
variables, functions, `%`, magnitude suffixes, `**`, and typographic arithmetic operators, and it
has no equal-weight choices or beta ranges.

The web engine and Python stop a run when division by zero occurs. The Dart sampler discards
nonfinite draws and flags the result only when more than half of its draws are nonfinite.
