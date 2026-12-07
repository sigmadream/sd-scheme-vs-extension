# Change Log

## [1.6.0]

### Added
- R7RS TextMate syntax highlighting (`syntaxes/scheme.tmLanguage.json`)
- Auto-completion and hover documentation for R7RS forms, procedures, and current environment bindings
- Extension settings (`sdscheme.maxExecutionSteps`, `sdscheme.resetOnRun`)
- English and Korean localization (`package.nls.json`, `package.nls.ko.json`, and localized output messages)
- R7RS pure mode core engine, test suite (`npm test`), and R7RS examples (`r7rs-*.scheme`)

### Changed
- Migrated all legacy examples (`basics.scheme`, `functions.scheme`, `higher-order.scheme`, `lists.scheme`, `recursion.scheme`) to R7RS pure mode
- Updated ESLint configuration to Flat Config (`eslint.config.mjs`) and updated npm devDependencies
- Improved `.vscodeignore` to exclude reference documents, test artifacts, and non-runtime files

### Fixed
- Removed single-quote auto-closing pair in `sdscheme.configuration.json` to avoid interfering with Scheme quote (`'`) syntax
- Fixed `src/test-runner.ts` to exit with non-zero status code when any example test fails
- Resolved all ESLint naming-convention warnings

## [1.5.0]

### Added
- Test runner for example files (`npm test`, `npm run test:file`)
- Support for `null` literal (empty list)
- Support for `or` and `and` logical operators
- Support for boolean literals `#t` (true) and `#f` (false)
- Extension icon

### Changed
- Updated VSCode engine requirement to `^1.107.0`
- Translated all UI strings and documentation to English for marketplace release
- Added `activationEvents` for proper extension activation

### Fixed
- Fixed issues with boolean literals in conditional expressions
- Fixed `null` handling in list operations

## [1.0.0]

- Initial release
