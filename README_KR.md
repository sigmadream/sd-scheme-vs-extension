# sdScheme VSCode Extension

> 학생들이 함수형 프로그래밍을 쉽게 실습할 수 있도록 설계된 작은 R7RS Scheme 인터프리터 VSCode 확장 프로그램입니다.

언어: [English](README.md) | 한국어

## 사전 요구사항

- Node.js (v22 이상)
- npm 또는 yarn
- Visual Studio Code

## 프로젝트 설정

1. 저장소 클론:

```bash
git clone https://github.com/sigmadream/sd-scheme-vs-extension.git
cd sd-scheme-vs-extension
```

2. 의존성 설치:

```bash
npm install
```

## 빌드

TypeScript 코드를 JavaScript로 컴파일합니다.

```bash
npm run compile
```

파일 변경을 감지하여 자동으로 컴파일하는 watch 모드는 아래와 같습니다.

```bash
npm run watch
```

## 실행 및 디버깅

### 방법 1: VSCode 디버깅 (권장)

1. 디버깅 설정 파일 생성 (처음 한 번만)
   - `.vscode/launch.json` 파일이 없다면 생성합니다:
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

2. 빌드 태스크 설정 (처음 한 번만)
   - `.vscode/tasks.json` 파일을 생성합니다:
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

3. 디버깅 시작
   - `F5` 키를 누르거나
   - 디버그 뷰 (Ctrl+Shift+D)에서 "Extension" 구성을 선택하고 실행
   - 새로운 "Extension Development Host" 창이 열립니다

4. 확장 프로그램 테스트
   - 새 창에서 Scheme 코드가 포함된 파일을 엽니다 (또는 `examples/` 폴더의 예제 파일 사용)
   - `Ctrl+Enter`를 눌러 코드를 실행하거나
   - 명령 팔레트 (Ctrl+Shift+P)를 열고 "sdScheme: 전체 코드 실행" 명령을 실행합니다
   - 출력 패널에서 "Scheme" 채널을 확인하여 결과를 볼 수 있습니다


## 디버깅 팁

- 브레이크포인트 설정: `src/extension.ts` 또는 `src/scheme.ts` 파일에서 원하는 라인에 브레이크포인트를 설정합니다
- 콘솔 로그 확인: 디버그 콘솔에서 `console.log()` 출력을 확인할 수 있습니다
  - 디버그 콘솔에는 VSCode/Cursor의 내부 로그(ExtensionHostSampler, OTLP exporter 등)도 표시될 수 있습니다. 이는 정상적인 현상이며 무시해도 됩니다
  - `punycode` 모듈의 deprecation 경고도 나타날 수 있지만, 확장 프로그램 동작에는 영향을 주지 않습니다
- 출력 채널 확인: VSCode 하단의 출력 패널에서 "Scheme" 채널을 선택하여 확장 프로그램의 출력을 확인합니다
- 코드 수정 후: `npm run watch`를 실행 중이면 자동으로 재컴파일됩니다. 그렇지 않다면 `npm run compile`을 실행한 후 Extension Development Host 창을 다시 로드하세요

## 린팅

코드 스타일을 검사합니다.

```bash
npm run lint
```

## 테스트

R7RS 단위 테스트를 실행합니다.

```bash
npm test
```

`examples/` 폴더의 모든 예제 파일을 테스트합니다.

```bash
npm run test:examples
```

특정 예제 파일만 실행합니다.

```bash
npm run test:file basics.scheme
```

예제 테스트 결과는 콘솔에 출력되며, 상세 로그는 `test-results/` 폴더에 저장됩니다.

## 패키징

확장 프로그램을 `.vsix` 파일로 패키징합니다.

```bash
npm install -g @vscode/vsce
vsce package
```

생성된 `.vsix` 파일을 VSCode에서 설치하거나 마켓플레이스에 게시할 수 있습니다.

## 사용 방법

### 기본 사용법

1. Scheme 코드가 포함된 파일을 엽니다 (`.scheme`, `.scm`, `.rkt` 확장자)
2. 방법 1: 키보드 단축키 사용
   - `Ctrl+Enter`: 전체 파일 실행
   - `Ctrl+Shift+Enter`: 선택한 영역만 실행
3. 방법 2: 명령 팔레트 사용
   - `Ctrl+Shift+P`를 눌러 명령 팔레트를 엽니다
   - 다음 명령 중 하나를 선택:
     - `sdScheme: 전체 코드 실행` - 파일의 모든 표현식 실행
     - `sdScheme: 선택 영역 실행` - 선택한 코드만 실행
     - `sdScheme: 출력 지우기` - 출력 채널 초기화
     - `sdScheme: 현재 환경 변수 보기` - 현재 정의된 변수와 함수 목록 확인
     - `sdScheme: 실행 환경 초기화` - R7RS 실행 환경 초기화
4. 출력 패널의 "Scheme" 채널에서 결과를 확인합니다

### 주요 기능

#### 1. 다중 줄 표현식 지원

여러 줄에 걸친 표현식도 올바르게 실행됩니다:

```scheme
(define (factorial n)
  (if (= n 0)
      1
      (* n (factorial (- n 1)))))
```

#### 2. 표현식 단위 실행

각 표현식이 독립적으로 실행되고 결과가 표시됩니다:
```scheme
(define x 10)
(define y 20)
(+ x y)
```
출력:
```
> (define x 10)
> (define y 20)
> (+ x y)
=> 30
```

#### 3. 환경 변수 확인

`sdScheme: 현재 환경 변수 보기` 명령으로 현재 정의된 모든 변수와 함수를 확인할 수 있습니다.

### 확장 설정

| 설정 | 타입 | 기본값 | 설명 |
| --- | --- | --- | --- |
| `sdscheme.maxExecutionSteps` | number | `2000000` | 무한 루프 방지를 위한 최대 평가 스텝 수 (최소 `1000`) |
| `sdscheme.resetOnRun` | boolean | `false` | 전체 파일 실행 전 R7RS 실행 환경 자동 초기화 여부 |

### 지원하는 Scheme 기능

#### 기본 연산

- 산술: `+`, `-`, `*`, `/`, `floor/`, `truncate/`, `remainder`, `modulo`, `gcd`, `lcm` (정확한 정수·유리수 지원)
- 비교: `=`, `>`, `<`, `>=`, `<=`, `equal?`, `eqv?`, `eq?`
- 논리: `not`, `and`, `or` (R7RS 순수 모드 기준 `#f`만 거짓)

#### 리스트 조작

- 생성: `list`, `cons`, `'()` (빈 리스트, 비표준 `null` 제거)
- 접근: `car`, `cdr`, `cadr`~`cddddr`, `list-ref`, `list-tail`
- 검사: `list?`, `null?`, `pair?`
- 조작: `append`, `reverse`, `length`, `set-car!`, `set-cdr!`
- 고차 함수: `map` (단일·다중 리스트), `for-each`, `apply` (비표준 `filter`, `fold`/`reduce` 제거)

#### 제어 구조

- 조건문: `if`, `cond`, `case`, `when`, `unless`
- 지역 변수: `let` (named `let` 포함), `let*`, `letrec`, `letrec*`, `let-values`, `let*-values`
- 반복 및 순차 실행: `do`, `begin`

#### 함수 정의

- `lambda`: 익명 함수 (고정, 가변 인자 및 점 나머지 인자 지원)
- `define`, `define-values`: 변수 및 함수 정의 (내부 `define` 및 적절한 꼬리 재귀 지원)
- `set!`: 변수 재할당

#### 에디터 및 확장 기능

- R7RS 구문 강조 (`.scheme`, `.scm`, `.rkt`)
- R7RS 특수 형식, 내장 프로시저 및 현재 환경 바인딩 자동 완성·호버 도움말
- 확장 설정: `sdscheme.maxExecutionSteps` (최대 실행 스텝), `sdscheme.resetOnRun` (실행 시 환경 자동 초기화)
- 한국어·영어 다국어 명령어 및 출력 메시지 지원

#### 기타

- `quote` (`'`), `quasiquote` (`` ` ``), `unquote` (`,`), `unquote-splicing` (`,@`)
- `display`, `write`, `newline`, 문자열 포트 입출력
- 정확한 유리수 연산, 임의 정밀도 정수, 벡터(`#(...)`), 바이트벡터(`#u8(...)`), UTF-8 변환, Math 함수들 (`sin`, `cos`, `sqrt`, `expt` 등)
- 불리언 리터럴: `#t`/`#true`, `#f`/`#false`
- 빈 리스트 리터럴: `'()` (R7RS 순수 모드에서 비표준 `null` 제거)

## R7RS 표준 준수 현황

이 인터프리터는 Revised7 Report on the Algorithmic Language Scheme(`ref/r7rs-draft-7.pdf`)을 기반으로 한 순수 R7RS-small 부분집합을 구현합니다. R7RS 순수 모드에서는 비표준 레거시 바인딩(`null`, `filter`, `fold`, `reduce`, `pi`, `e`)이 제거되었습니다.

### 어휘 규칙과 리더 (R7RS 2장, 7.1절)

- 주석: 한 줄 `;`, 중첩 블록 `#| ... |#`, 데이텀 `#; <datum>`
- 대소문자 구분: 기본적으로 식별자와 문자 이름의 대소문자를 구분하며, `#!fold-case` 및 `#!no-fold-case` 지시자 지원
- 인용 약어: `'`, `` ` ``, `,`, `,@`
- 리터럴: 불리언(`#t`, `#f`, `#true`, `#false`), 문자(`#\a`, `#\space`, `#\newline`, `#\x<hex>`), R7RS 이스케이프 시퀀스를 지원하는 문자열(`\a`, `\b`, `\t`, `\n`, `\r`, `\"`, `\\`, `\|`, `\x<hex>;`, 줄 이어쓰기), 수직선 심볼(`|...|`), 점 쌍 `(a . b)`, 벡터 `#(...)`, 바이트벡터 `#u8(...)`, 데이텀 레이블(`#n=`, `#n#`)

### 핵심 의미론과 적절한 꼬리 재귀 (R7RS 3장)

- 서로소 타입(disjoint types): boolean, pair, symbol, number, char, string, vector, bytevector, port, procedure, 빈 리스트 `'()`, `eof-object`
- 진릿값(truthiness): 오직 `#f`(`#false`)만 거짓으로 취급하며 `0`, `""`, `'()`를 포함한 그 외 모든 값은 참으로 평가
- 어휘 스코핑(lexical scoping): 가변 위치(mutable location)를 갖는 연쇄 어휘 환경 (`set!`이 클로저에 포획된 외부 바인딩을 갱신)
- 적절한 꼬리 재귀(proper tail recursion): R7RS 꼬리 문맥(`if`, `cond`, `case`, `and`, `or`, `when`, `unless`, `let` 계열, `begin`, `do`, `apply`, `call-with-values`) 전반에 트램펄린 기반 꼬리 호출 최적화 적용

### 표현식과 정의 (R7RS 4장, 5.3절)

- 원시 형식: `quote`, `lambda` (고정·가변·점 나머지 인자), `if`, `set!`, `define`, `define-values`, 내부 정의(`letrec*` 의미론)
- 파생 형식: `cond` (`=>` 및 단일 테스트 절 포함), `case` (`=>` 및 `else =>` 포함), 단락 평가 `and`/`or`, `when`, `unless`, `let`, named `let`, `let*`, `letrec`, `letrec*`, `let-values`, `let*-values`, `begin`, `do`, 중첩 `quasiquote`

### 수치 탑 — 실수 부분집합 (R7RS 6.2절)

- 지원 수치 타입: 정확한 임의 정밀도 정수, 정확한 유리수(`3/4` 등 기약분수), 부정확한 IEEE 754 실수(`+inf.0`, `-inf.0`, `+nan.0`, `-0.0`)
- 접두사와 비교: `#b`, `#o`, `#d`, `#x`, `#e`, `#i` 접두사 및 전이적 다항 비교(`=`, `<`, `>`, `<=`, `>=`)
- 연산: `+`, `-`, `*`, `/`, `abs`, `min`, `max`, `floor/`, `floor-quotient`, `floor-remainder`, `truncate/`, `truncate-quotient`, `truncate-remainder`, `quotient`, `remainder`, `modulo`, `gcd`, `lcm`, `numerator`, `denominator`, `floor`, `ceiling`, `truncate`, `round` (짝수 반올림), `rationalize`, `square`, `sqrt`, `exact-integer-sqrt`, `expt`, `exact`, `inexact`, `number->string`, `string->number`, 실수 초월 함수(`exp`, `log`, `sin`, `cos`, `tan`, `asin`, `acos`, `atan`)
- 범위 참고: 복소수는 포함하지 않음 (실수 부분집합만 지원)

### 표준 프로시저와 포트 (R7RS 6.1절, 6.3~6.13절)

- 동등성 술어: `eq?`, `eqv?`, 순환 안전한 `equal?`
- 쌍과 리스트: `cons`, `car`, `cdr`, `set-car!`, `set-cdr!`, `caar`~`cddddr`, 순환 안전한 `list?`, `make-list`, `list`, `length`, `append`, `reverse`, `list-tail`, `list-ref`, `list-set!`, `list-copy`, `memq`, `memv`, `member`, `assq`, `assv`, `assoc`
- 심볼, 문자, 문자열, 벡터, 바이트벡터: 표준 술어, 접근자, 변이자, 구간 복사·채우기, 대소문자 무시 비교, UTF-8 변환(`utf8->string`, `string->utf8`)
- 제어와 다중 반환값: `procedure?`, 가변 `apply`, 다중 시퀀스 `map`, `for-each`, `string-map`, `string-for-each`, `vector-map`, `vector-for-each` (가장 짧은 시퀀스 길이에 맞춰 종료), `values`, `call-with-values`, `error`
- 포트와 입출력: 문자열·바이트벡터 포트(`open-input-string`, `open-output-string`, `get-output-string`, `open-input-bytevector`, `open-output-bytevector`, `get-output-bytevector`), `read`, `read-char`, `peek-char`, `read-line`, `write`, `write-simple`, `display`, `newline`, `write-char`, `write-string`, `flush-output-port`

### 미구현 항목 (확장 예정)

상세 로드맵은 [TODO.md](TODO.md)를 참고해 주세요.

- 일급 연속(`call/cc`, `dynamic-wind`), 예외 처리기(`guard`, `with-exception-handler`, `raise`), 동적 파라미터(`make-parameter`, `parameterize`)
- 위생적 매크로(`define-syntax`, `let-syntax`, `letrec-syntax`, `syntax-rules`, `syntax-error`)
- 레코드 타입(`define-record-type`), 지연 평가(`delay`, `delay-force`, `force`), `case-lambda`, 라이브러리 시스템(`define-library`, `import`, `include`, `cond-expand`)

## 교육용 예제

프로젝트의 `examples/` 폴더에 다양한 예제 파일이 포함되어 있습니다:

- basics.scheme: 기본 문법과 연산
- functions.scheme: 함수 정의와 호출
- lists.scheme: 리스트 조작
- recursion.scheme: 재귀 함수 및 꼬리 재귀
- higher-order.scheme: 고차 함수 (`filter`, `fold` 직접 구현 포함)
- r7rs-basics.scheme: R7RS 순수 모드 기초 (주석, 유리수, 진릿값, 조건문, 포트)
- r7rs-control.scheme: R7RS 함수, 바인딩, 클로저, 꼬리 재귀, 다중 반환값
- r7rs-data.scheme: R7RS 자료구조 (점 쌍, 심볼, 문자, 문자열, 벡터, 바이트벡터, 준인용)

각 예제 파일을 열고 실행해보면서 Scheme 프로그래밍을 학습할 수 있습니다.

## 문제 해결

- 확장 프로그램이 로드되지 않는 경우: `out/` 폴더에 컴파일된 파일이 있는지 확인하고 `npm run compile`을 실행하세요
- 변경사항이 반영되지 않는 경우: Extension Development Host 창을 다시 로드하거나 디버깅을 재시작하세요
- 명령이 보이지 않는 경우: `package.json`의 `activationEvents`와 `contributes.commands` 설정을 확인하세요
- `punycode` deprecation 경고가 나타나는 경우: 
  - 이 경고는 간접 의존성(`uri-js` 패키지)에서 발생하는 것으로, 확장 프로그램의 기능에는 영향을 주지 않습니다
  - Node.js의 내장 `punycode` 모듈이 deprecated 되었지만, 의존성 패키지가 업데이트되면 자동으로 해결됩니다
  - 경고를 무시해도 되며, 확장 프로그램은 정상적으로 작동합니다