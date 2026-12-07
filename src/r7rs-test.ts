import * as assert from 'assert';
import { SchemeInterpreter, writeValue } from './scheme';

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void): void {
	try {
		fn();
		passed++;
		console.log(`✅ ${name}`);
	} catch (err) {
		failed++;
		console.error(`❌ ${name}`);
		console.error(`   ${err instanceof Error ? err.message : String(err)}`);
	}
}

function evalStr(code: string): string {
	const interp = new SchemeInterpreter();
	const val = interp.evaluate(code);
	return writeValue(val);
}

function expectEval(code: string, expected: string): void {
	const actual = evalStr(code);
	assert.strictEqual(actual, expected, `Code: ${code}\nExpected: ${expected}\nActual:   ${actual}`);
}

function expectThrows(code: string, pattern?: RegExp): void {
	const interp = new SchemeInterpreter();
	let threw = false;
	try {
		interp.evaluate(code);
	} catch (err) {
		threw = true;
		if (pattern) {
			const msg = err instanceof Error ? err.message : String(err);
			assert.match(msg, pattern, `Expected error matching ${pattern}, got: ${msg}`);
		}
	}
	assert.strictEqual(threw, true, `Expected error for code: ${code}`);
}

// 1. 리더, 주석, 약어, 리터럴
test('R7RS 주석 (;, #| |# 중첩, #; 데이텀 주석)', () => {
	expectEval(
		`
		; 단일 세미콜론 주석
		#| 외부 블록 주석
		   #| 중첩 블록 주석 |#
		   여전히 주석
		|#
		(+ 1 #;(* 100 200) 2 #;(a b c) 3)
		`,
		'6'
	);
});

test('R7RS 대소문자 구분 및 #!fold-case 지시자', () => {
	expectEval(`(eq? 'foo 'Foo)`, '#f');
	expectEval(`#!fold-case (eq? 'foo 'Foo)`, '#t');
	expectEval(`#!fold-case (define Foo 10) #!no-fold-case foo`, '10');
});

test('R7RS 인용 약어, 점 쌍, 수직선 심볼, 문자, 문자열 이스케이프', () => {
	expectEval(`'(1 2 3)`, '(1 2 3)');
	expectEval(`'(1 . 2)`, '(1 . 2)');
	expectEval(`(cons 'a 3)`, '(a . 3)');
	expectEval(`(symbol->string '|two words|)`, '"two words"');
	expectEval(`(symbol->string '|H\\x65;llo|)`, '"Hello"');
	expectEval(`(char->integer #\\A)`, '65');
	expectEval(`(char=? #\\x41 #\\A)`, '#t');
	expectEval(`(char=? #\\space #\\ )`, '#t');
	expectEval(`(string-length "a\\nb\\tc")`, '5');
	expectEval(`"\\x41;BC"`, '"ABC"');
	expectEval(`#(1 2 3)`, '#(1 2 3)');
	expectEval(`#u8(65 66 67)`, '#u8(65 66 67)');
});

// 2. 타입 분리성 및 진릿값
test('R7RS 진릿값 의미론 (오직 #f만 거짓)', () => {
	expectEval(`(if 0 'true 'false)`, 'true');
	expectEval(`(if "" 'true 'false)`, 'true');
	expectEval(`(if '() 'true 'false)`, 'true');
	expectEval(`(if #f 'true 'false)`, 'false');
	expectEval(`(if #false 'true 'false)`, 'false');
	expectEval(`(not 0)`, '#f');
	expectEval(`(not '())`, '#f');
	expectEval(`(not #f)`, '#t');
});

test('R7RS 비표준 바인딩 제거 (순수 모드 검증)', () => {
	expectThrows(`null`, /Unbound variable: null/);
	expectThrows(`filter`, /Unbound variable: filter/);
	expectThrows(`fold`, /Unbound variable: fold/);
	expectThrows(`reduce`, /Unbound variable: reduce/);
	expectThrows(`pi`, /Unbound variable: pi/);
	expectThrows(`e`, /Unbound variable: e/);
	expectThrows(`()`, /Empty list/);
});

// 3. 렉시컬 환경 및 클로저 변이
test('R7RS 렉시컬 클로저 및 set! 외부 바인딩 갱신 (gen-counter)', () => {
	expectEval(
		`
		(define gen-counter
		  (lambda ()
		    (let ((n 0))
		      (lambda () (set! n (+ n 1)) n))))
		(define c1 (gen-counter))
		(define c2 (gen-counter))
		(list (c1) (c1) (c2) (c1))
		`,
		'(1 2 1 3)'
	);
});

// 4. 적절한 꼬리 재귀 (TCO)
test('R7RS 적절한 꼬리 재귀 (100,000회 누적 재귀 및 상호 재귀)', () => {
	expectEval(
		`
		(define (sum-iter n acc)
		  (if (= n 0)
		      acc
		      (sum-iter (- n 1) (+ acc n))))
		(sum-iter 100000 0)
		`,
		'5000050000'
	);
	expectEval(
		`
		(letrec ((even? (lambda (n) (if (zero? n) #t (odd? (- n 1)))))
		         (odd?  (lambda (n) (if (zero? n) #f (even? (- n 1))))))
		  (even? 50000))
		`,
		'#t'
	);
});

// 5. 핵심 및 파생 구문
test('R7RS lambda 가변 인자, 점 나머지 인자, 내부 define', () => {
	expectEval(`((lambda x x) 3 4 5 6)`, '(3 4 5 6)');
	expectEval(`((lambda (x y . z) z) 3 4 5 6)`, '(5 6)');
	expectEval(
		`
		(define (f a . rest) (cons a rest))
		(f 1 2 3)
		`,
		'(1 2 3)'
	);
	expectEval(
		`
		(let ((x 5))
		  (define foo (lambda (y) (bar x y)))
		  (define bar (lambda (a b) (+ (* a b) a)))
		  (foo (+ x 3)))
		`,
		'45'
	);
});

test('R7RS 단락 평가 (and, or) 및 조건문 (cond, case, when, unless)', () => {
	expectEval(`(or #t (/ 1 0))`, '#t');
	expectEval(`(and #f (/ 1 0))`, '#f');
	expectEval(`(and)`, '#t');
	expectEval(`(or)`, '#f');
	expectEval(`(and 1 2 'c '(f g))`, '(f g)');
	expectEval(`(cond ((assv 'b '((a 1) (b 2))) => cadr) (else #f))`, '2');
	expectEval(
		`
		(let ((count 0))
		  (cond ((begin (set! count (+ count 1)) count)))
		  count)
		`,
		'1'
	);
	expectEval(
		`
		(case (* 2 3)
		  ((2 3 5 7) 'prime)
		  ((1 4 6 8 9) 'composite))
		`,
		'composite'
	);
	expectEval(
		`
		(case (car '(c d))
		  ((a e i o u) 'vowel)
		  ((w y) 'semivowel)
		  (else => (lambda (x) x)))
		`,
		'c'
	);
	expectEval(
		`
		(let ((x 0))
		  (when #t (set! x (+ x 1)) (set! x (+ x 2)))
		  (unless #t (set! x 99))
		  x)
		`,
		'3'
	);
});

test('R7RS 바인딩 (named let, let*, letrec*, let-values, do)', () => {
	expectEval(
		`
		(let loop ((numbers '(3 -2 1 6 -5)) (nonneg '()) (neg '()))
		  (cond ((null? numbers) (list nonneg neg))
		        ((>= (car numbers) 0) (loop (cdr numbers) (cons (car numbers) nonneg) neg))
		        (else (loop (cdr numbers) nonneg (cons (car numbers) neg)))))
		`,
		'((6 1 3) (-5 -2))'
	);
	expectEval(
		`
		(letrec* ((p (lambda (x) (+ 1 (q (- x 1)))))
		          (q (lambda (y) (if (zero? y) 0 (+ 1 (p (- y 1))))))
		          (x (p 5))
		          (y x))
		  y)
		`,
		'5'
	);
	expectEval(
		`
		(let-values (((root rem) (exact-integer-sqrt 32)))
		  (* root rem))
		`,
		'35'
	);
	expectEval(
		`
		(do ((vec (make-vector 5))
		     (i 0 (+ i 1)))
		    ((= i 5) vec)
		  (vector-set! vec i i))
		`,
		'#(0 1 2 3 4)'
	);
});

test('R7RS 준인용 (quasiquote, unquote, unquote-splicing, 중첩)', () => {
	expectEval('`(list ,(+ 1 2) 4)', '(list 3 4)');
	expectEval("(let ((name 'a)) `(list ,name ',name))", '(list a (quote a))');
	expectEval("`(a ,(+ 1 2) ,@(map abs '(4 -5 6)) b)", '(a 3 4 5 6 b)');
	expectEval("`#(10 5 ,(sqrt 4) ,@(map sqrt '(16 9)) 8)", '#(10 5 2 4 3 8)');
	expectEval('`(a `(b ,(+ 1 2) ,(foo ,(+ 1 3) d) e) f)', '(a (quasiquote (b (unquote (+ 1 2)) (unquote (foo 4 d)) e)) f)');
});

// 6. 수치 탑 (실수 범위)
test('R7RS 수치 탑 (임의 정밀도 정수, 유리수, 부동소수점, 전이성)', () => {
	expectEval(`(/ 3 4)`, '3/4');
	expectEval(`(+ 1/3 1/6)`, '1/2');
	expectEval(`(exact? 3/4)`, '#t');
	expectEval(`(inexact? 3.0)`, '#t');
	expectEval(`(exact? #e3.0)`, '#t');
	expectEval(`(exact-integer? 32)`, '#t');
	expectEval(`(exact-integer? 32.0)`, '#f');
	expectEval(`(exact-integer? 32/5)`, '#f');
	expectEval(`(rational? +inf.0)`, '#f');
	expectEval(`(real? +inf.0)`, '#t');
	expectEval(`(finite? +inf.0)`, '#f');
	expectEval(`(infinite? -inf.0)`, '#t');
	expectEval(`(nan? +nan.0)`, '#t');
	expectEval(`(< 1 2 3 4)`, '#t');
	expectEval(`(< 1 2 2 4)`, '#f');
	expectEval(`(let ((big (expt 2 100))) (= (- big 1) (inexact big)))`, '#f');
	expectEval(`#x1c`, '28');
	expectEval(`#b1010`, '10');
	expectEval(`#o17`, '15');
	expectEval(`(string->number "100" 16)`, '256');
	expectEval(`(number->string 255 16)`, '"ff"');
	expectEval(`(round 3.5)`, '4.0');
	expectEval(`(round 7/2)`, '4');
	expectEval(`(let-values (((q r) (floor/ -5 2))) (list q r))`, '(-3 1)');
	expectEval(`(let-values (((q r) (truncate/ -5 2))) (list q r))`, '(-2 -1)');
	expectEval(`(gcd 32 -36)`, '4');
	expectEval(`(lcm 32 -36)`, '288');
	expectEval(`(rationalize (exact 0.3) 1/10)`, '1/3');
});

// 7. 자료구조, 순환 구조, 고차 함수
test('R7RS 리스트, 변이, 순환 구조, 다중 리스트 map', () => {
	expectEval(`(equal? '#1=(a b . #1#) '#2=(a b a b . #2#))`, '#t');
	expectEval(
		`
		(let ((x (list 'a 'b 'c)))
		  (set-cdr! (cddr x) x)
		  (list? x))
		`,
		'#f'
	);
	expectEval(`(map + '(1 2 3) '(4 5 6 7))`, '(5 7 9)');
	expectEval(`(member "B" '("a" "b" "c") string-ci=?)`, '("b" "c")');
	expectEval(`(assoc 2.0 '((1 1) (2 4) (3 9)) =)`, '(2 4)');
	expectEval(`(apply + 1 2 '(3 4))`, '10');
	expectEval(`(string-map char-foldcase "AbdEgH")`, '"abdegh"');
	expectEval(`(vector-map + '#(1 2 3) '#(4 5 6 7))`, '#(5 7 9)');
	expectEval(`(utf8->string (string->utf8 "한글λ"))`, '"한글λ"');
});

// 8. 포트 및 display/write 분리
test('R7RS 포트 입출력 및 display vs write 분리', () => {
	expectEval(
		`
		(let ((p (open-output-string)))
		  (display "hello " p)
		  (write "world" p)
		  (get-output-string p))
		`,
		'"hello \\"world\\""'
	);
	expectEval(
		`
		(let ((p (open-input-string "line1\\nline2")))
		  (list (read-line p) (read-line p) (eof-object? (read-line p))))
		`,
		'("line1" "line2" #t)'
	);
});

console.log(`\n============================================================`);
console.log(`R7RS 테스트 결과: 통과 ${passed} / 실패 ${failed}`);
console.log(`============================================================\n`);

if (failed > 0) {
	process.exit(1);
}
