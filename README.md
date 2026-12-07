# sdScheme VSCode Extension

> A minimal R7RS Scheme interpreter VSCode extension designed to help students easily practice functional programming.

Language: English | [한국어](README_KR.md)

## Prerequisites

- Node.js (v22 or higher)
- npm or yarn
- Visual Studio Code

## Project Setup

1. Clone the repository:

```bash
git clone https://github.com/sigmadream/sd-scheme-vs-extension.git
cd sd-scheme-vs-extension
```

2. Install dependencies:

```bash
npm install
```

## Build

Compile TypeScript code to JavaScript:

```bash
npm run compile
```

For watch mode that automatically recompiles on file changes:

```bash
npm run watch
```

## Running and Debugging

### Method 1: VSCode Debugging (Recommended)

1. Create debugging configuration file (one-time setup)
   - If `.vscode/launch.json` doesn't exist, create it:
   ```json
   {
     "version": "0.2.0",
     "configurations": [
       {
         "name": "Extension",
         "type": "extensionHost",
         "request": "launch",
         "args": [
           "--extensionDevelopmentPath=${workspaceFolder}"
         ],
         "outFiles": [
           "${workspaceFolder}/out//*.js"
         ],
         "preLaunchTask": "${defaultBuildTask}"
       }
     ]
   }
   ```

2. Set up build task (one-time setup)
   - Create `.vscode/tasks.json` file:
   ```json
   {
     "version": "2.0.0",
     "tasks": [
       {
         "type": "npm",
         "script": "watch",
         "problemMatcher": "$tsc-watch",
         "isBackground": true,
         "presentation": {
           "reveal": "never"
         },
         "group": {
           "kind": "build",
           "isDefault": true
         }
       }
     ]
   }
   ```

3. Start debugging
   - Press `F5` or
   - Open the Debug view (Ctrl+Shift+D), select the "Extension" configuration and run
   - A new "Extension Development Host" window will open

4. Test the extension
   - Open a file containing Scheme code in the new window (or use example files from the `examples/` folder)
   - Press `Ctrl+Enter` to run the code, or
   - Open the Command Palette (Ctrl+Shift+P) and run the "sdScheme: Run All Code" command
   - Check the "Scheme" channel in the Output panel to see the results

## Debugging Tips

- Setting breakpoints: Set breakpoints on desired lines in `src/extension.ts` or `src/scheme.ts` files
- Checking console logs: You can view `console.log()` output in the Debug Console
  - The Debug Console may also display internal VSCode/Cursor logs (ExtensionHostSampler, OTLP exporter, etc.). This is normal and can be ignored
  - `punycode` module deprecation warnings may appear, but they don't affect the extension's functionality
- Checking output channel: Select the "Scheme" channel in the Output panel at the bottom of VSCode to view the extension's output
- After code changes: If `npm run watch` is running, it will automatically recompile. Otherwise, run `npm run compile` and reload the Extension Development Host window

## Linting

Code style checking:

```bash
npm run lint
```

## Testing

Run the R7RS unit test suite:

```bash
npm test
```

Run all example files in the `examples/` folder:

```bash
npm run test:examples
```

Run a specific example file:

```bash
npm run test:file basics.scheme
```

Example test results are displayed in the console, and detailed logs are saved in the `test-results/` folder.

## Packaging

Package the extension as a `.vsix` file:

```bash
npm install -g @vscode/vsce
vsce package
```

The generated `.vsix` file can be installed in VSCode or published to the marketplace.

## Usage

### Basic Usage

1. Open a file containing Scheme code (`.scheme`, `.scm`, `.rkt` extensions)
2. Method 1: Use keyboard shortcuts
   - `Ctrl+Enter`: Run entire file
   - `Ctrl+Shift+Enter`: Run selected region only
3. Method 2: Use Command Palette
   - Press `Ctrl+Shift+P` to open the Command Palette
   - Select one of the following commands:
     - `sdScheme: Run All Code` - Execute all expressions in the file
     - `sdScheme: Run Selection` - Execute only the selected code
     - `sdScheme: Clear Output` - Clear the output channel
     - `sdScheme: Show Environment` - View currently defined variables and functions
     - `sdScheme: Reset Environment` - Reset the R7RS execution environment
4. Check the results in the "Scheme" channel of the Output panel

### Key Features

#### 1. Multi-line Expression Support

Expressions spanning multiple lines are correctly executed:

```scheme
(define (factorial n)
  (if (= n 0)
      1
      (* n (factorial (- n 1)))))
```

#### 2. Expression-by-Expression Execution

Each expression is executed independently and results are displayed:

```scheme
(define x 10)
(define y 20)
(+ x y)
```

Output:
```
> (define x 10)
> (define y 20)
> (+ x y)
=> 30
```

#### 3. Environment Variable Inspection

Use the `sdScheme: Show Environment` command to view all currently defined variables and functions.

### Extension Settings

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `sdscheme.maxExecutionSteps` | number | `2000000` | Maximum evaluation steps before aborting a possible infinite loop (minimum `1000`) |
| `sdscheme.resetOnRun` | boolean | `false` | Automatically reset the R7RS environment before running the entire file |

### Supported Scheme Features

#### Basic Operations

- Arithmetic: `+`, `-`, `*`, `/`, `floor/`, `truncate/`, `remainder`, `modulo`, `gcd`, `lcm` (exact integers and rationals supported)
- Comparison: `=`, `>`, `<`, `>=`, `<=`, `equal?`, `eqv?`, `eq?`
- Logical: `not`, `and`, `or` (only `#f` is false in R7RS pure mode)

#### List Manipulation

- Creation: `list`, `cons`, `'()` (empty list)
- Access: `car`, `cdr`, `cadr`..`cddddr`, `list-ref`, `list-tail`
- Inspection: `list?`, `null?`, `pair?`
- Manipulation: `append`, `reverse`, `length`, `set-car!`, `set-cdr!`
- Higher-order functions: `map` (single & multi-list), `for-each`, `apply`

#### Control Structures

- Conditionals: `if`, `cond`, `case`, `when`, `unless`
- Local variables: `let` (including named `let`), `let*`, `letrec`, `letrec*`, `let-values`, `let*-values`
- Iteration and sequencing: `do`, `begin`

#### Function Definition

- `lambda`: Anonymous functions (fixed, variadic, and dotted rest parameters)
- `define`, `define-values`: Variable and function definitions (including internal `define` and proper tail recursion)
- `set!`: Variable reassignment

#### Editor and Extension Features

- R7RS syntax highlighting (`.scheme`, `.scm`, `.rkt`)
- Auto-completion and hover documentation for R7RS forms, procedures, and current environment bindings
- Configurable settings: `sdscheme.maxExecutionSteps` and `sdscheme.resetOnRun`
- Localized commands and output messages (English / Korean)

#### Other

- `quote` (`'`), `quasiquote` (`` ` ``), `unquote` (`,`), `unquote-splicing` (`,@`)
- `display`, `write`, `newline`, and string ports
- Exact rational arithmetic, arbitrary-precision integers, and math functions (`sin`, `cos`, `sqrt`, `expt`, etc.)
- Boolean literals: `#t`/`#true`, `#f`/`#false`
- Empty list literal: `'()` (non-standard `null` is removed in R7RS pure mode)

## R7RS Standard Compliance

This interpreter implements a pure R7RS-small subset based on the Revised7 Report on the Algorithmic Language Scheme (`ref/r7rs-draft-7.pdf`). Non-standard legacy bindings (`null`, `filter`, `fold`, `reduce`, `pi`, `e`) are removed in R7RS pure mode.

### Lexical Conventions and Reader (R7RS Section 2, 7.1)

- Comments: single-line `;`, nested block `#| ... |#`, and datum `#; <datum>`
- Case sensitivity: case-sensitive identifiers and character names by default, with `#!fold-case` and `#!no-fold-case` directives
- Quote abbreviations: `'`, `` ` ``, `,`, and `,@`
- Literals: booleans (`#t`, `#f`, `#true`, `#false`), characters (`#\a`, `#\space`, `#\newline`, `#\x<hex>`), strings with R7RS escape sequences (`\a`, `\b`, `\t`, `\n`, `\r`, `\"`, `\\`, `\|`, `\x<hex>;`, line continuation), vertical-bar symbols (`|...|`), dotted pairs `(a . b)`, vectors `#(...)`, bytevectors `#u8(...)`, and datum labels (`#n=`, `#n#`)

### Core Semantics and Proper Tail Recursion (R7RS Section 3)

- Disjoint types: boolean, pair, symbol, number, char, string, vector, bytevector, port, procedure, empty list `'()`, and `eof-object`
- Truthiness: only `#f` (`#false`) is treated as false; all other values including `0`, `""`, and `'()` evaluate as true
- Lexical scoping: chained lexical environments with mutable locations (`set!` updates captured closure bindings)
- Proper tail recursion: trampoline-based tail call optimization across R7RS tail contexts (`if`, `cond`, `case`, `and`, `or`, `when`, `unless`, `let` family, `begin`, `do`, `apply`, `call-with-values`)

### Expressions and Definitions (R7RS Section 4, 5.3)

- Primitive forms: `quote`, `lambda` (fixed, variadic, and dotted rest parameters), `if`, `set!`, `define`, `define-values`, and internal definitions (`letrec*` semantics)
- Derived forms: `cond` (including `=>` and single-test clauses), `case` (including `=>` and `else =>`), short-circuit `and` and `or`, `when`, `unless`, `let`, named `let`, `let*`, `letrec`, `letrec*`, `let-values`, `let*-values`, `begin`, `do`, and nested `quasiquote`

### Numerical Tower — Real Subset (R7RS Section 6.2)

- Supported number types: exact arbitrary-precision integers, exact rationals (reduced fractions such as `3/4`), and inexact IEEE 754 real numbers (`+inf.0`, `-inf.0`, `+nan.0`, `-0.0`)
- Prefixes and comparisons: `#b`, `#o`, `#d`, `#x`, `#e`, `#i` prefixes and transitive variadic comparisons (`=`, `<`, `>`, `<=`, `>=`)
- Operations: `+`, `-`, `*`, `/`, `abs`, `min`, `max`, `floor/`, `floor-quotient`, `floor-remainder`, `truncate/`, `truncate-quotient`, `truncate-remainder`, `quotient`, `remainder`, `modulo`, `gcd`, `lcm`, `numerator`, `denominator`, `floor`, `ceiling`, `truncate`, `round` (round-to-even), `rationalize`, `square`, `sqrt`, `exact-integer-sqrt`, `expt`, `exact`, `inexact`, `number->string`, `string->number`, and real transcendental procedures (`exp`, `log`, `sin`, `cos`, `tan`, `asin`, `acos`, `atan`)
- Scope note: complex numbers are not included (real subset only)

### Standard Procedures and Ports (R7RS Section 6.1, 6.3–6.13)

- Equivalence predicates: `eq?`, `eqv?`, and cycle-safe `equal?`
- Pairs and lists: `cons`, `car`, `cdr`, `set-car!`, `set-cdr!`, `caar` through `cddddr`, cycle-safe `list?`, `make-list`, `list`, `length`, `append`, `reverse`, `list-tail`, `list-ref`, `list-set!`, `list-copy`, `memq`, `memv`, `member`, `assq`, `assv`, `assoc`
- Symbols, characters, strings, vectors, and bytevectors: standard predicates, accessors, mutators, slice copy/fill operations, case-insensitive comparisons, and UTF-8 conversion (`utf8->string`, `string->utf8`)
- Control and multiple values: `procedure?`, variadic `apply`, multi-sequence `map`, `for-each`, `string-map`, `string-for-each`, `vector-map`, `vector-for-each` (terminating on the shortest sequence), `values`, `call-with-values`, `error`
- Ports and I/O: string and bytevector ports (`open-input-string`, `open-output-string`, `get-output-string`, `open-input-bytevector`, `open-output-bytevector`, `get-output-bytevector`), `read`, `read-char`, `peek-char`, `read-line`, `write`, `write-simple`, `display`, `newline`, `write-char`, `write-string`, `flush-output-port`

### Not Yet Implemented (Planned)

See [TODO.md](TODO.md) for the detailed roadmap.

- First-class continuations (`call/cc`, `dynamic-wind`), exception handlers (`guard`, `with-exception-handler`, `raise`), and dynamic parameters (`make-parameter`, `parameterize`)
- Hygienic macros (`define-syntax`, `let-syntax`, `letrec-syntax`, `syntax-rules`, `syntax-error`)
- Record types (`define-record-type`), lazy evaluation (`delay`, `delay-force`, `force`), `case-lambda`, and library system (`define-library`, `import`, `include`, `cond-expand`)

## Educational Examples

The project includes various example files in the `examples/` folder:

- `basics.scheme`: Basic syntax and operations
- `functions.scheme`: Function definitions and calls
- `lists.scheme`: List manipulation
- `recursion.scheme`: Recursive functions
- `higher-order.scheme`: Higher-order functions
- `r7rs-basics.scheme`: R7RS pure mode basics (comments, exact rationals, radix literals, truthiness, short-circuit logic, conditionals)
- `r7rs-data.scheme`: R7RS data structures (dotted pairs, characters, strings, vectors, bytevectors, quasiquotation)
- `r7rs-control.scheme`: R7RS procedures, closures, internal definitions, proper tail recursion, `do` loops, and multiple values

You can learn Scheme programming by opening and running each example file.

## Troubleshooting

- Extension not loading: Check if compiled files exist in the `out/` folder and run `npm run compile`
- Changes not reflected: Reload the Extension Development Host window or restart debugging
- Commands not visible: Check the `activationEvents` and `contributes.commands` settings in `package.json`
- `punycode` deprecation warning appears:
  - This warning comes from an indirect dependency (`uri-js` package) and does not affect the extension's functionality
  - Node.js's built-in `punycode` module has been deprecated, but this will be automatically resolved when the dependency package is updated
  - You can ignore the warning; the extension works normally
