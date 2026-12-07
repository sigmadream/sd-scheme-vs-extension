import * as vscode from 'vscode';
import { getEnvironment, writeValue } from './scheme';

interface SchemeDocItem {
	readonly name: string;
	readonly signature: string;
	readonly kind: 'keyword' | 'function';
	readonly description: string;
}

const SCHEME_DOCS: readonly SchemeDocItem[] = [
	// Special forms
	{ name: 'define', signature: '(define <var> <expr>) | (define (<name> <args>...) <body>...)', kind: 'keyword', description: 'Binds a variable or defines a procedure in the current scope.' },
	{ name: 'define-values', signature: '(define-values (<var>...) <expr>)', kind: 'keyword', description: 'Binds multiple variables from a multi-value expression.' },
	{ name: 'lambda', signature: '(lambda <formals> <body>...)', kind: 'keyword', description: 'Creates an anonymous procedure (closure).' },
	{ name: 'if', signature: '(if <test> <consequent> [<alternate>])', kind: 'keyword', description: 'Conditional expression. Only #f is treated as false in R7RS.' },
	{ name: 'cond', signature: '(cond (<test> <expr>...)... [(else <expr>...)])', kind: 'keyword', description: 'Multi-branch conditional supporting => recipient clauses.' },
	{ name: 'case', signature: '(case <key> ((<datum>...) <expr>...)... [(else <expr>...)])', kind: 'keyword', description: 'Matches key against datum lists using eqv?.' },
	{ name: 'when', signature: '(when <test> <expr>...)', kind: 'keyword', description: 'Evaluates expressions sequentially when test is truthy.' },
	{ name: 'unless', signature: '(unless <test> <expr>...)', kind: 'keyword', description: 'Evaluates expressions sequentially when test is #f.' },
	{ name: 'and', signature: '(and <expr>...)', kind: 'keyword', description: 'Short-circuit logical conjunction returning #f or the last value.' },
	{ name: 'or', signature: '(or <expr>...)', kind: 'keyword', description: 'Short-circuit logical disjunction returning the first truthy value or #f.' },
	{ name: 'let', signature: '(let ((<var> <init>)...) <body>...) | (let <tag> ((<var> <init>)...) <body>...)', kind: 'keyword', description: 'Local variable binding or named-let loop.' },
	{ name: 'let*', signature: '(let* ((<var> <init>)...) <body>...)', kind: 'keyword', description: 'Sequential local variable bindings.' },
	{ name: 'letrec', signature: '(letrec ((<var> <init>)...) <body>...)', kind: 'keyword', description: 'Mutually recursive local bindings.' },
	{ name: 'letrec*', signature: '(letrec* ((<var> <init>)...) <body>...)', kind: 'keyword', description: 'Sequential mutually recursive local bindings.' },
	{ name: 'let-values', signature: '(let-values ((<formals> <init>)...) <body>...)', kind: 'keyword', description: 'Binds multiple return values locally.' },
	{ name: 'let*-values', signature: '(let*-values ((<formals> <init>)...) <body>...)', kind: 'keyword', description: 'Sequentially binds multiple return values locally.' },
	{ name: 'begin', signature: '(begin <expr>...)', kind: 'keyword', description: 'Evaluates expressions in order and returns the last result.' },
	{ name: 'do', signature: '(do ((<var> <init> [<step>])...) (<test> <expr>...) <cmd>...)', kind: 'keyword', description: 'Iteration construct with loop variables and termination clause.' },
	{ name: 'set!', signature: '(set! <var> <expr>)', kind: 'keyword', description: 'Mutates an existing variable binding.' },
	{ name: 'quote', signature: '(quote <datum>) | \'<datum>', kind: 'keyword', description: 'Returns a literal datum without evaluating it.' },
	{ name: 'quasiquote', signature: '(quasiquote <template>) | `<template>', kind: 'keyword', description: 'Constructs a template with unquote (,) and unquote-splicing (,@).' },

	// Core procedures
	{ name: 'map', signature: '(map <proc> <list1> <list2>...)', kind: 'function', description: 'Applies proc element-wise across one or more lists.' },
	{ name: 'for-each', signature: '(for-each <proc> <list1> <list2>...)', kind: 'function', description: 'Applies proc element-wise for side effects.' },
	{ name: 'apply', signature: '(apply <proc> <arg>... <list>)', kind: 'function', description: 'Calls proc with arguments unpacked from the final list.' },
	{ name: 'values', signature: '(values <obj>...)', kind: 'function', description: 'Delivers zero or more values to its continuation.' },
	{ name: 'call-with-values', signature: '(call-with-values <producer> <consumer>)', kind: 'function', description: 'Passes all values returned by producer to consumer.' },

	// Lists & pairs
	{ name: 'cons', signature: '(cons <obj1> <obj2>)', kind: 'function', description: 'Allocates a new pair with car obj1 and cdr obj2.' },
	{ name: 'car', signature: '(car <pair>)', kind: 'function', description: 'Returns the first element of a pair.' },
	{ name: 'cdr', signature: '(cdr <pair>)', kind: 'function', description: 'Returns the second element (rest) of a pair.' },
	{ name: 'cadr', signature: '(cadr <pair>)', kind: 'function', description: 'Equivalent to (car (cdr pair)).' },
	{ name: 'list', signature: '(list <obj>...)', kind: 'function', description: 'Constructs a newly allocated list of its arguments.' },
	{ name: 'length', signature: '(length <list>)', kind: 'function', description: 'Returns the number of elements in a proper list.' },
	{ name: 'append', signature: '(append <list>...)', kind: 'function', description: 'Concatenates lists into a new list.' },
	{ name: 'reverse', signature: '(reverse <list>)', kind: 'function', description: 'Returns a new list with elements in reverse order.' },
	{ name: 'list-ref', signature: '(list-ref <list> <k>)', kind: 'function', description: 'Returns the k-th element of list (0-indexed).' },
	{ name: 'list-tail', signature: '(list-tail <list> <k>)', kind: 'function', description: 'Returns the sublist obtained by omitting the first k elements.' },
	{ name: 'null?', signature: '(null? <obj>)', kind: 'function', description: 'Returns #t if obj is the empty list \'().' },
	{ name: 'pair?', signature: '(pair? <obj>)', kind: 'function', description: 'Returns #t if obj is a pair.' },
	{ name: 'list?', signature: '(list? <obj>)', kind: 'function', description: 'Returns #t if obj is a proper finite list.' },
	{ name: 'member', signature: '(member <obj> <list> [<compare>])', kind: 'function', description: 'Finds the first sublist whose car matches obj using compare (default equal?).' },
	{ name: 'assoc', signature: '(assoc <obj> <alist> [<compare>])', kind: 'function', description: 'Finds the first pair in alist whose car matches obj.' },
	{ name: 'set-car!', signature: '(set-car! <pair> <obj>)', kind: 'function', description: 'Mutates the car field of a pair.' },
	{ name: 'set-cdr!', signature: '(set-cdr! <pair> <obj>)', kind: 'function', description: 'Mutates the cdr field of a pair.' },

	// Equivalence & predicates
	{ name: 'eq?', signature: '(eq? <obj1> <obj2>)', kind: 'function', description: 'Fast pointer/identity equivalence predicate.' },
	{ name: 'eqv?', signature: '(eqv? <obj1> <obj2>)', kind: 'function', description: 'Operational equivalence predicate.' },
	{ name: 'equal?', signature: '(equal? <obj1> <obj2>)', kind: 'function', description: 'Structural deep equality predicate (cycle-safe).' },
	{ name: 'not', signature: '(not <obj>)', kind: 'function', description: 'Returns #t if obj is #f, otherwise #f.' },

	// Numbers
	{ name: 'exact?', signature: '(exact? <z>)', kind: 'function', description: 'Returns #t if z is an exact number (integer or rational).' },
	{ name: 'inexact?', signature: '(inexact? <z>)', kind: 'function', description: 'Returns #t if z is an inexact floating-point number.' },
	{ name: 'exact-integer?', signature: '(exact-integer? <z>)', kind: 'function', description: 'Returns #t if z is both exact and an integer.' },
	{ name: 'floor/', signature: '(floor/ <n1> <n2>)', kind: 'function', description: 'Returns two values: floor quotient and floor remainder.' },
	{ name: 'truncate/', signature: '(truncate/ <n1> <n2>)', kind: 'function', description: 'Returns two values: truncate quotient and truncate remainder.' },
	{ name: 'gcd', signature: '(gcd <n>...)', kind: 'function', description: 'Returns the greatest common divisor of its integer arguments.' },
	{ name: 'lcm', signature: '(lcm <n>...)', kind: 'function', description: 'Returns the least common multiple of its integer arguments.' },
	{ name: 'expt', signature: '(expt <z1> <z2>)', kind: 'function', description: 'Returns z1 raised to the power z2.' },
	{ name: 'exact-integer-sqrt', signature: '(exact-integer-sqrt <k>)', kind: 'function', description: 'Returns two values s and r such that k = s^2 + r.' },
	{ name: 'number->string', signature: '(number->string <z> [<radix>])', kind: 'function', description: 'Converts a number to its string representation in radix (2, 8, 10, 16).' },
	{ name: 'string->number', signature: '(string->number <str> [<radix>])', kind: 'function', description: 'Parses a string as a number, or returns #f if invalid.' },

	// Strings, vectors, bytevectors, I/O
	{ name: 'string-append', signature: '(string-append <str>...)', kind: 'function', description: 'Concatenates strings into a new string.' },
	{ name: 'substring', signature: '(substring <str> <start> <end>)', kind: 'function', description: 'Returns a newly allocated substring from start to end.' },
	{ name: 'vector', signature: '(vector <obj>...)', kind: 'function', description: 'Returns a newly allocated vector containing its arguments.' },
	{ name: 'make-vector', signature: '(make-vector <k> [<fill>])', kind: 'function', description: 'Returns a vector of length k optionally initialized with fill.' },
	{ name: 'vector-ref', signature: '(vector-ref <vec> <k>)', kind: 'function', description: 'Returns the k-th element of vector.' },
	{ name: 'vector-set!', signature: '(vector-set! <vec> <k> <obj>)', kind: 'function', description: 'Stores obj at index k of vector.' },
	{ name: 'bytevector', signature: '(bytevector <byte>...)', kind: 'function', description: 'Returns a newly allocated bytevector of unsigned 8-bit integers.' },
	{ name: 'string->utf8', signature: '(string->utf8 <str> [<start> [<end>]])', kind: 'function', description: 'Encodes a string as a UTF-8 bytevector.' },
	{ name: 'utf8->string', signature: '(utf8->string <bv> [<start> [<end>]])', kind: 'function', description: 'Decodes a UTF-8 bytevector into a string.' },
	{ name: 'display', signature: '(display <obj> [<port>])', kind: 'function', description: 'Writes a human-readable representation of obj to port.' },
	{ name: 'write', signature: '(write <obj> [<port>])', kind: 'function', description: 'Writes a machine-readable (datum) representation of obj to port.' },
	{ name: 'newline', signature: '(newline [<port>])', kind: 'function', description: 'Writes a newline character to port.' },
	{ name: 'open-output-string', signature: '(open-output-string)', kind: 'function', description: 'Returns a textual output port that accumulates characters in a string.' },
	{ name: 'get-output-string', signature: '(get-output-string <port>)', kind: 'function', description: 'Returns the accumulated string from a string output port.' }
];

const DOC_MAP = new Map<string, SchemeDocItem>(SCHEME_DOCS.map(item => [item.name, item]));
const SCHEME_WORD_PATTERN = /[a-zA-Z0-9!$%&*+\-./:<=>?@^_~]+/;

export function registerLanguageFeatures(): vscode.Disposable[] {
	const selector: vscode.DocumentSelector = { language: 'scheme' };

	const completionProvider = vscode.languages.registerCompletionItemProvider(selector, {
		provideCompletionItems(): vscode.CompletionItem[] {
			const items: vscode.CompletionItem[] = [];
			const seen = new Set<string>();

			for (const doc of SCHEME_DOCS) {
				seen.add(doc.name);
				const item = new vscode.CompletionItem(
					doc.name,
					doc.kind === 'keyword'
						? vscode.CompletionItemKind.Keyword
						: vscode.CompletionItemKind.Function
				);
				item.detail = doc.signature;
				item.documentation = new vscode.MarkdownString(doc.description);
				items.push(item);
			}

			// 현재 실행 환경에 정의된 사용자 바인딩 및 기타 내장 프로시저 추가
			const env = getEnvironment();
			for (const [name, value] of env.getAllEntries()) {
				if (seen.has(name)) {
					continue;
				}
				seen.add(name);
				const kind = value.tag === 'procedure'
					? vscode.CompletionItemKind.Function
					: vscode.CompletionItemKind.Variable;
				const item = new vscode.CompletionItem(name, kind);
				item.detail = writeValue(value);
				items.push(item);
			}

			return items;
		}
	});

	const hoverProvider = vscode.languages.registerHoverProvider(selector, {
		provideHover(document: vscode.TextDocument, position: vscode.Position): vscode.Hover | undefined {
			const range = document.getWordRangeAtPosition(position, SCHEME_WORD_PATTERN);
			if (!range) {
				return undefined;
			}
			const word = document.getText(range);

			const doc = DOC_MAP.get(word);
			if (doc) {
				const md = new vscode.MarkdownString();
				md.appendCodeblock(doc.signature, 'scheme');
				md.appendMarkdown(doc.description);
				return new vscode.Hover(md, range);
			}

			const env = getEnvironment();
			if (env.has(word)) {
				const value = env.lookup(word);
				const md = new vscode.MarkdownString();
				md.appendCodeblock(`${word} => ${writeValue(value)}`, 'scheme');
				md.appendMarkdown('R7RS current environment binding');
				return new vscode.Hover(md, range);
			}

			return undefined;
		}
	});

	return [completionProvider, hoverProvider];
}
