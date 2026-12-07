# sdScheme 중장기 확장 계획

현재 R7RS 순수 모드 인터프리터 및 VS Code 확장 프로그램의 안정화 이후, 중장기적으로 확장할 수 있는 언어 기능과 개발 환경을 정리한 문서입니다.

## R7RS 언어 기능 확장

1. 예외 처리(exception handling) 체계를 구현합니다.
- `raise`, `raise-continuable`, `error-object?`, `error-object-message`, `error-object-irritants` 지원
- `with-exception-handler` 및 `guard` 특수 형식 구현
- 기존 `SchemeError`를 R7RS 오류 객체와 연동하여 사용자 코드에서 예외를 포착하고 복구할 수 있도록 확장

2. 위생적 매크로(hygienic macro) 시스템을 구현합니다.
- `define-syntax`, `let-syntax`, `letrec-syntax` 특수 형식 지원
- `syntax-rules` 패턴 매칭 및 템플릿 확장 엔진 구현
- 매크로 확장 과정에서 식별자 충돌을 방지하는 어휘 스코프 위생(hygiene) 규칙 적용

3. 일급 연속(first-class continuation)과 동적 컨텍스트를 검토합니다.
- `call-with-current-continuation` (`call/cc`) 구현을 위한 평가기 구조(CPS 또는 스택 캡처 방식) 설계
- `dynamic-wind`를 통한 진입·탈출 훅 보장
- `make-parameter` 및 `parameterize`를 통한 동적 바인딩 지원

4. R7RS 라이브러리(library) 및 모듈 시스템을 확장합니다.
- `define-library`와 `import` 구문 지원 (`only`, `except`, `prefix`, `rename` 포함)
- `(scheme base)`, `(scheme write)`, `(scheme char)`, `(scheme cxr)` 등 표준 라이브러리 단위 분리
- 로컬 `.sld` / `.scm` 파일 간 모듈 불러오기 지원

## VS Code 확장 및 개발 인프라 개선

1. 에디터 내 대화형 실행 경험을 강화합니다.
- 각 최상위 표현식 위에 CodeLens 실행 버튼 제공
- 출력 패널 외에 대화형 REPL 터미널 또는 노트북(Notebook API) 방식의 실습 환경 검토
- 괄호 깊이별 색상 강조(bracket pair colorization) 및 자동 들여쓰기(formatting) 지원

2. 테스트 및 배포 자동화(CI/CD)를 구축합니다.
- GitHub Actions 워크플로를 추가해 푸시 및 PR마다 `npm run compile`, `npm run lint`, `npm test`, `npm run test:examples` 자동 실행
- 태그 푸시 시 VSIX 패키징 검증 자동화
