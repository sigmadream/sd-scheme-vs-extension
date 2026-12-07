import type { Environment } from './environment';

export interface SourceLocation {
	line: number;
	column: number;
}

export class SchemeError extends Error {
	public readonly errorType: 'runtime' | 'syntax' | 'read' | 'file';
	public readonly irritants: SchemeValue[];
	public readonly location?: SourceLocation;

	constructor(
		message: string,
		errorType: 'runtime' | 'syntax' | 'read' | 'file' = 'runtime',
		irritants: SchemeValue[] = [],
		location?: SourceLocation
	) {
		const locPrefix = location ? `[${location.line}:${location.column}] ` : '';
		super(`${locPrefix}${message}`);
		this.name = 'SchemeError';
		this.errorType = errorType;
		this.irritants = irritants;
		this.location = location;
	}
}

export interface SchemeBoolean {
	readonly tag: 'boolean';
	readonly value: boolean;
}

export interface SchemeNull {
	readonly tag: 'null';
}

export interface SchemeUnspecified {
	readonly tag: 'unspecified';
}

export interface SchemeEof {
	readonly tag: 'eof';
}

export interface SchemeSymbol {
	readonly tag: 'symbol';
	readonly name: string;
}

export interface SchemeChar {
	readonly tag: 'char';
	readonly codePoint: number;
}

export interface SchemeString {
	readonly tag: 'string';
	readonly chars: number[];
	readonly mutable: boolean;
}

export interface SchemePair {
	readonly tag: 'pair';
	car: SchemeValue;
	cdr: SchemeValue;
	readonly mutable: boolean;
}

export interface SchemeVector {
	readonly tag: 'vector';
	readonly elements: SchemeValue[];
	readonly mutable: boolean;
}

export interface SchemeBytevector {
	readonly tag: 'bytevector';
	readonly bytes: Uint8Array;
	readonly mutable: boolean;
}

export interface SchemeExactInt {
	readonly tag: 'number';
	readonly kind: 'exact-int';
	readonly value: bigint;
}

export interface SchemeExactRat {
	readonly tag: 'number';
	readonly kind: 'exact-rat';
	readonly num: bigint;
	readonly den: bigint; // 항상 den > 1n, gcd(|num|, den) === 1n
}

export interface SchemeInexactReal {
	readonly tag: 'number';
	readonly kind: 'inexact-real';
	readonly value: number;
}

export type SchemeNumber = SchemeExactInt | SchemeExactRat | SchemeInexactReal;

export interface SchemeValues {
	readonly tag: 'values';
	readonly values: SchemeValue[];
}

export interface SchemePort {
	readonly tag: 'port';
	readonly direction: 'input' | 'output';
	readonly portType: 'textual' | 'binary';
	open: boolean;
	// 텍스트 입력/출력 버퍼
	textBuffer?: string;
	textPos?: number;
	// 바이너리 입력/출력 버퍼
	byteBuffer?: number[];
	bytePos?: number;
	// 외부 출력 핸들러 (표준 출력 포트용)
	writeHandler?: (text: string) => void;
}

export interface EvalContext {
	outputPort: SchemePort;
	inputPort: SchemePort;
	errorPort: SchemePort;
	applyProc: (proc: SchemeProcedure, args: SchemeValue[]) => SchemeValue;
	maxSteps: number;
	steps: number;
}

export interface TailCall {
	readonly tailCallMarker: true;
	readonly kind: 'eval' | 'apply';
	readonly expr?: SchemeValue;
	readonly env?: Environment;
	readonly proc?: SchemeProcedure;
	readonly args?: SchemeValue[];
}

export interface SchemePrimitiveProc {
	readonly tag: 'procedure';
	readonly kind: 'primitive';
	readonly name: string;
	readonly fn: (args: SchemeValue[], ctx: EvalContext) => SchemeValue | TailCall;
}

export interface SchemeClosure {
	readonly tag: 'procedure';
	readonly kind: 'closure';
	readonly name?: string;
	readonly params: string[];
	readonly restParam: string | null;
	readonly body: SchemeValue[];
	readonly env: Environment;
}

export type SchemeProcedure = SchemePrimitiveProc | SchemeClosure;

export type SchemeValue =
	| SchemeBoolean
	| SchemeNull
	| SchemeUnspecified
	| SchemeEof
	| SchemeSymbol
	| SchemeChar
	| SchemeString
	| SchemePair
	| SchemeVector
	| SchemeBytevector
	| SchemeNumber
	| SchemeProcedure
	| SchemeValues
	| SchemePort;

// 싱글턴 값
export const SCHEME_TRUE: SchemeBoolean = Object.freeze({ tag: 'boolean', value: true });
export const SCHEME_FALSE: SchemeBoolean = Object.freeze({ tag: 'boolean', value: false });
export const EMPTY_LIST: SchemeNull = Object.freeze({ tag: 'null' });
export const UNSPECIFIED: SchemeUnspecified = Object.freeze({ tag: 'unspecified' });
export const EOF_OBJECT: SchemeEof = Object.freeze({ tag: 'eof' });

export function makeBoolean(v: boolean): SchemeBoolean {
	return v ? SCHEME_TRUE : SCHEME_FALSE;
}

/** R7RS 6.3절: 오직 #f만 거짓이고 나머지 모든 값은 참 */
export function isTrue(val: SchemeValue): boolean {
	return !(val.tag === 'boolean' && !val.value);
}

// 심볼 인터닝 테이블 (R7RS 6.5절)
const symbolTable = new Map<string, SchemeSymbol>();

export function internSymbol(name: string): SchemeSymbol {
	let sym = symbolTable.get(name);
	if (!sym) {
		sym = Object.freeze({ tag: 'symbol', name });
		symbolTable.set(name, sym);
	}
	return sym;
}

export function makeChar(codePoint: number): SchemeChar {
	if (!Number.isInteger(codePoint) || codePoint < 0 || codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
		throw new SchemeError(`Invalid Unicode scalar value: ${codePoint}`);
	}
	return { tag: 'char', codePoint };
}

export function makeString(str: string, mutable = true): SchemeString {
	const chars: number[] = [];
	for (const ch of str) {
		const cp = ch.codePointAt(0);
		if (cp !== undefined) {
			chars.push(cp);
		}
	}
	return { tag: 'string', chars, mutable };
}

export function makeStringFromCodePoints(chars: number[], mutable = true): SchemeString {
	return { tag: 'string', chars: [...chars], mutable };
}

export function stringToJs(s: SchemeString): string {
	return String.fromCodePoint(...s.chars);
}

export function makePair(car: SchemeValue, cdr: SchemeValue, mutable = true): SchemePair {
	return { tag: 'pair', car, cdr, mutable };
}

export function makeVector(elements: SchemeValue[], mutable = true): SchemeVector {
	return { tag: 'vector', elements: [...elements], mutable };
}

export function makeBytevector(bytes: Uint8Array | number[], mutable = true): SchemeBytevector {
	const arr = bytes instanceof Uint8Array ? new Uint8Array(bytes) : new Uint8Array(bytes);
	return { tag: 'bytevector', bytes: arr, mutable };
}

export function makeValues(values: SchemeValue[]): SchemeValue {
	if (values.length === 1) {
		return values[0];
	}
	return { tag: 'values', values };
}

export function unpackSingleValue(val: SchemeValue): SchemeValue {
	if (val.tag === 'values') {
		if (val.values.length === 1) {
			return val.values[0];
		}
		if (val.values.length === 0) {
			return UNSPECIFIED;
		}
		return val.values[0];
	}
	return val;
}

export function arrayToList(items: SchemeValue[], tail: SchemeValue = EMPTY_LIST, mutable = true): SchemeValue {
	let result: SchemeValue = tail;
	for (let i = items.length - 1; i >= 0; i--) {
		result = makePair(items[i], result, mutable);
	}
	return result;
}

/** Floyd 순환 탐지 알고리즘을 이용한 R7RS 6.4절 list? 판정 */
export function isProperList(val: SchemeValue): boolean {
	let slow: SchemeValue = val;
	let fast: SchemeValue = val;

	while (true) {
		if (fast.tag === 'null') {
			return true;
		}
		if (fast.tag !== 'pair') {
			return false;
		}
		fast = fast.cdr;
		if (fast.tag === 'null') {
			return true;
		}
		if (fast.tag !== 'pair') {
			return false;
		}
		fast = fast.cdr;
		slow = (slow as SchemePair).cdr;
		if (slow === fast) {
			return false;
		}
	}
}

export function listToArray(val: SchemeValue, procName = 'list'): SchemeValue[] {
	const result: SchemeValue[] = [];
	let slow: SchemeValue = val;
	let fast: SchemeValue = val;
	let step = false;

	while (fast.tag === 'pair') {
		result.push(fast.car);
		fast = fast.cdr;
		if (step) {
			slow = (slow as SchemePair).cdr;
			if (slow === fast) {
				throw new SchemeError(`${procName}: circular list is not allowed`);
			}
		}
		step = !step;
	}
	if (fast.tag !== 'null') {
		throw new SchemeError(`${procName}: expected a proper list`);
	}
	return result;
}

export function isTailCall(val: SchemeValue | TailCall): val is TailCall {
	return typeof val === 'object' && val !== null && 'tailCallMarker' in val && val.tailCallMarker === true;
}

export function makeEvalTailCall(expr: SchemeValue, env: Environment): TailCall {
	return { tailCallMarker: true, kind: 'eval', expr, env };
}

export function makeApplyTailCall(proc: SchemeProcedure, args: SchemeValue[]): TailCall {
	return { tailCallMarker: true, kind: 'apply', proc, args };
}

export function makeOutputStringPort(): SchemePort {
	return {
		tag: 'port',
		direction: 'output',
		portType: 'textual',
		open: true,
		textBuffer: ''
	};
}

export function makeInputStringPort(text: string): SchemePort {
	return {
		tag: 'port',
		direction: 'input',
		portType: 'textual',
		open: true,
		textBuffer: text,
		textPos: 0
	};
}

export function makeConsoleOutputPort(writeHandler: (text: string) => void): SchemePort {
	return {
		tag: 'port',
		direction: 'output',
		portType: 'textual',
		open: true,
		writeHandler
	};
}

export function makeOutputBytevectorPort(): SchemePort {
	return {
		tag: 'port',
		direction: 'output',
		portType: 'binary',
		open: true,
		byteBuffer: []
	};
}

export function makeInputBytevectorPort(bv: SchemeBytevector): SchemePort {
	return {
		tag: 'port',
		direction: 'input',
		portType: 'binary',
		open: true,
		byteBuffer: Array.from(bv.bytes),
		bytePos: 0
	};
}
