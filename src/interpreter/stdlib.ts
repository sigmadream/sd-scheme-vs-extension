import { Environment } from './environment';
import {
	bigintGcd,
	bigintLcm,
	compareNumbers,
	isEven,
	isExact,
	isExactInteger,
	isFiniteNum,
	isInexact,
	isInfiniteNum,
	isInteger,
	isNanNum,
	isNegative,
	isNumber,
	isOdd,
	isPositive,
	isRational,
	isZero,
	makeExactInt,
	makeInexactReal,
	numAbs,
	numAdd,
	numCeiling,
	numDenominator,
	numDiv,
	numExactIntegerSqrt,
	numExpt,
	numFloor,
	numFloorDiv,
	numMul,
	numNeg,
	numNumerator,
	numRationalize,
	numRound,
	numSqrt,
	numSub,
	numTruncate,
	numTruncateDiv,
	numberToString,
	parseNumber,
	toExact,
	toInexact,
	toJsNumber
} from './numeric';
import { displayValue, writeValue } from './printer';
import { readOne } from './reader';
import {
	arrayToList,
	EMPTY_LIST,
	EOF_OBJECT,
	EvalContext,
	internSymbol,
	isProperList,
	isTrue,
	listToArray,
	makeApplyTailCall,
	makeBoolean,
	makeBytevector,
	makeChar,
	makeInputBytevectorPort,
	makeInputStringPort,
	makeOutputBytevectorPort,
	makeOutputStringPort,
	makePair,
	makeString,
	makeStringFromCodePoints,
	makeValues,
	makeVector,
	SchemeBytevector,
	SchemeChar,
	SchemeError,
	SchemeExactInt,
	SchemeNumber,
	SchemePair,
	SchemePort,
	SchemePrimitiveProc,
	SchemeProcedure,
	SchemeString,
	SchemeSymbol,
	SchemeValue,
	SchemeVector,
	stringToJs,
	TailCall,
	UNSPECIFIED
} from './types';

function expectArity(name: string, args: SchemeValue[], min: number, max?: number): void {
	if (args.length < min || (max !== undefined && args.length > max)) {
		if (max === undefined) {
			throw new SchemeError(`${name}: expected at least ${min} argument(s), got ${args.length}`);
		}
		if (min === max) {
			throw new SchemeError(`${name}: expected ${min} argument(s), got ${args.length}`);
		}
		throw new SchemeError(`${name}: expected ${min} to ${max} argument(s), got ${args.length}`);
	}
}

function expectNumber(name: string, v: SchemeValue): SchemeNumber {
	if (!isNumber(v)) {
		throw new SchemeError(`${name}: expected a number, got ${writeValue(v)}`);
	}
	return v;
}

function expectExactIndex(name: string, v: SchemeValue, maxInclusive?: number): number {
	if (!isExactInteger(v) || v.value < 0n || v.value > BigInt(Number.MAX_SAFE_INTEGER)) {
		throw new SchemeError(`${name}: expected an exact non-negative integer, got ${writeValue(v)}`);
	}
	const n = Number(v.value);
	if (maxInclusive !== undefined && n > maxInclusive) {
		throw new SchemeError(`${name}: index ${n} out of range (max ${maxInclusive})`);
	}
	return n;
}

function expectPair(name: string, v: SchemeValue): SchemePair {
	if (v.tag !== 'pair') {
		throw new SchemeError(`${name}: expected a pair, got ${writeValue(v)}`);
	}
	return v;
}

function expectSymbol(name: string, v: SchemeValue): SchemeSymbol {
	if (v.tag !== 'symbol') {
		throw new SchemeError(`${name}: expected a symbol, got ${writeValue(v)}`);
	}
	return v;
}

function expectChar(name: string, v: SchemeValue): SchemeChar {
	if (v.tag !== 'char') {
		throw new SchemeError(`${name}: expected a character, got ${writeValue(v)}`);
	}
	return v;
}

function expectString(name: string, v: SchemeValue): SchemeString {
	if (v.tag !== 'string') {
		throw new SchemeError(`${name}: expected a string, got ${writeValue(v)}`);
	}
	return v;
}

function expectVector(name: string, v: SchemeValue): SchemeVector {
	if (v.tag !== 'vector') {
		throw new SchemeError(`${name}: expected a vector, got ${writeValue(v)}`);
	}
	return v;
}

function expectBytevector(name: string, v: SchemeValue): SchemeBytevector {
	if (v.tag !== 'bytevector') {
		throw new SchemeError(`${name}: expected a bytevector, got ${writeValue(v)}`);
	}
	return v;
}

function expectProcedure(name: string, v: SchemeValue): SchemeProcedure {
	if (v.tag !== 'procedure') {
		throw new SchemeError(`${name}: expected a procedure, got ${writeValue(v)}`);
	}
	return v;
}

function expectByte(name: string, v: SchemeValue): number {
	if (!isExactInteger(v) || v.value < 0n || v.value > 255n) {
		throw new SchemeError(`${name}: expected an exact integer between 0 and 255, got ${writeValue(v)}`);
	}
	return Number(v.value);
}

function expectPort(name: string, v: SchemeValue): SchemePort {
	if (v.tag !== 'port') {
		throw new SchemeError(`${name}: expected a port, got ${writeValue(v)}`);
	}
	return v;
}

function parseSliceRange(name: string, args: SchemeValue[], startArgIdx: number, len: number): [number, number] {
	const start = args.length > startArgIdx ? expectExactIndex(name, args[startArgIdx], len) : 0;
	const end = args.length > startArgIdx + 1 ? expectExactIndex(name, args[startArgIdx + 1], len) : len;
	if (start > end) {
		throw new SchemeError(`${name}: start (${start}) is greater than end (${end})`);
	}
	return [start, end];
}

// --- R7RS 6.1절 동치 술어 ---

export function isEq(a: SchemeValue, b: SchemeValue): boolean {
	if (a === b) {
		return true;
	}
	if (a.tag !== b.tag) {
		return false;
	}
	if (a.tag === 'boolean' && b.tag === 'boolean') {
		return a.value === b.value;
	}
	if (a.tag === 'symbol' && b.tag === 'symbol') {
		return a.name === b.name;
	}
	if (a.tag === 'null' && b.tag === 'null') {
		return true;
	}
	if (a.tag === 'char' && b.tag === 'char') {
		return a.codePoint === b.codePoint;
	}
	return false;
}

export function isEqv(a: SchemeValue, b: SchemeValue): boolean {
	if (isEq(a, b)) {
		return true;
	}
	if (a.tag !== b.tag) {
		return false;
	}
	if (a.tag === 'number' && b.tag === 'number') {
		if (a.kind !== b.kind) {
			return false;
		}
		if (a.kind === 'exact-int' && b.kind === 'exact-int') {
			return a.value === b.value;
		}
		if (a.kind === 'exact-rat' && b.kind === 'exact-rat') {
			return a.num === b.num && a.den === b.den;
		}
		if (a.kind === 'inexact-real' && b.kind === 'inexact-real') {
			// R7RS 6.1절: IEEE 754 부호 있는 0(-0.0 vs 0.0) 구분, NaN은 #f
			if (Number.isNaN(a.value) || Number.isNaN(b.value)) {
				return false;
			}
			return Object.is(a.value, b.value);
		}
	}
	return false;
}

/** R7RS 6.1절 equal?: 순환 자료구조에서도 항상 종료됨 */
export function isEqual(a: SchemeValue, b: SchemeValue): boolean {
	const seen = new Map<SchemeValue, Set<SchemeValue>>();

	function check(x: SchemeValue, y: SchemeValue): boolean {
		if (isEqv(x, y)) {
			return true;
		}
		if (x.tag !== y.tag) {
			return false;
		}
		if (x.tag === 'string' && y.tag === 'string') {
			if (x.chars.length !== y.chars.length) {
				return false;
			}
			for (let i = 0; i < x.chars.length; i++) {
				if (x.chars[i] !== y.chars[i]) {
					return false;
				}
			}
			return true;
		}
		if (x.tag === 'bytevector' && y.tag === 'bytevector') {
			if (x.bytes.length !== y.bytes.length) {
				return false;
			}
			for (let i = 0; i < x.bytes.length; i++) {
				if (x.bytes[i] !== y.bytes[i]) {
					return false;
				}
			}
			return true;
		}
		if (x.tag === 'pair' && y.tag === 'pair') {
			let set = seen.get(x);
			if (set?.has(y)) {
				return true;
			}
			if (!set) {
				set = new Set();
				seen.set(x, set);
			}
			set.add(y);
			return check(x.car, y.car) && check(x.cdr, y.cdr);
		}
		if (x.tag === 'vector' && y.tag === 'vector') {
			if (x.elements.length !== y.elements.length) {
				return false;
			}
			let set = seen.get(x);
			if (set?.has(y)) {
				return true;
			}
			if (!set) {
				set = new Set();
				seen.set(x, set);
			}
			set.add(y);
			for (let i = 0; i < x.elements.length; i++) {
				if (!check(x.elements[i], y.elements[i])) {
					return false;
				}
			}
			return true;
		}
		return false;
	}

	return check(a, b);
}

function writeTextToPort(port: SchemePort, text: string, procName: string): void {
	if (port.direction !== 'output' || port.portType !== 'textual') {
		throw new SchemeError(`${procName}: expected a textual output port`);
	}
	if (!port.open) {
		throw new SchemeError(`${procName}: port is closed`);
	}
	if (port.writeHandler) {
		port.writeHandler(text);
	} else {
		port.textBuffer = (port.textBuffer ?? '') + text;
	}
}

export function createR7RSBaseEnvironment(): Environment {
	const env = new Environment(null);

	function def(name: string, fn: (args: SchemeValue[], ctx: EvalContext) => SchemeValue | TailCall): void {
		const proc: SchemePrimitiveProc = { tag: 'procedure', kind: 'primitive', name, fn };
		env.define(name, proc);
	}

	// ============================================================
	// 6.1 동치 술어
	// ============================================================
	def('eq?', args => {
		expectArity('eq?', args, 2, 2);
		return makeBoolean(isEq(args[0], args[1]));
	});
	def('eqv?', args => {
		expectArity('eqv?', args, 2, 2);
		return makeBoolean(isEqv(args[0], args[1]));
	});
	def('equal?', args => {
		expectArity('equal?', args, 2, 2);
		return makeBoolean(isEqual(args[0], args[1]));
	});

	// ============================================================
	// 6.2 수치 연산 (실수 범위 지원)
	// ============================================================
	def('number?', args => {
		expectArity('number?', args, 1, 1);
		return makeBoolean(isNumber(args[0]));
	});
	def('complex?', args => {
		expectArity('complex?', args, 1, 1);
		return makeBoolean(isNumber(args[0]));
	});
	def('real?', args => {
		expectArity('real?', args, 1, 1);
		return makeBoolean(isNumber(args[0]));
	});
	def('rational?', args => {
		expectArity('rational?', args, 1, 1);
		return makeBoolean(isNumber(args[0]) && isRational(args[0]));
	});
	def('integer?', args => {
		expectArity('integer?', args, 1, 1);
		return makeBoolean(isNumber(args[0]) && isInteger(args[0]));
	});
	def('exact?', args => {
		expectArity('exact?', args, 1, 1);
		return makeBoolean(isExact(expectNumber('exact?', args[0])));
	});
	def('inexact?', args => {
		expectArity('inexact?', args, 1, 1);
		return makeBoolean(isInexact(expectNumber('inexact?', args[0])));
	});
	def('exact-integer?', args => {
		expectArity('exact-integer?', args, 1, 1);
		return makeBoolean(isExactInteger(args[0]));
	});
	def('finite?', args => {
		expectArity('finite?', args, 1, 1);
		return makeBoolean(isFiniteNum(expectNumber('finite?', args[0])));
	});
	def('infinite?', args => {
		expectArity('infinite?', args, 1, 1);
		return makeBoolean(isInfiniteNum(expectNumber('infinite?', args[0])));
	});
	def('nan?', args => {
		expectArity('nan?', args, 1, 1);
		return makeBoolean(isNanNum(expectNumber('nan?', args[0])));
	});

	// 전이적 가변 인자 비교
	function defNumCompare(name: string, check: (cmp: number) => boolean): void {
		def(name, args => {
			expectArity(name, args, 2);
			const nums = args.map(a => expectNumber(name, a));
			for (let i = 0; i < nums.length - 1; i++) {
				const cmp = compareNumbers(nums[i], nums[i + 1]);
				if (cmp === null || !check(cmp)) {
					return makeBoolean(false);
				}
			}
			return makeBoolean(true);
		});
	}
	defNumCompare('=', cmp => cmp === 0);
	defNumCompare('<', cmp => cmp < 0);
	defNumCompare('>', cmp => cmp > 0);
	defNumCompare('<=', cmp => cmp <= 0);
	defNumCompare('>=', cmp => cmp >= 0);

	def('zero?', args => {
		expectArity('zero?', args, 1, 1);
		return makeBoolean(isZero(expectNumber('zero?', args[0])));
	});
	def('positive?', args => {
		expectArity('positive?', args, 1, 1);
		return makeBoolean(isPositive(expectNumber('positive?', args[0])));
	});
	def('negative?', args => {
		expectArity('negative?', args, 1, 1);
		return makeBoolean(isNegative(expectNumber('negative?', args[0])));
	});
	def('odd?', args => {
		expectArity('odd?', args, 1, 1);
		return makeBoolean(isOdd(expectNumber('odd?', args[0])));
	});
	def('even?', args => {
		expectArity('even?', args, 1, 1);
		return makeBoolean(isEven(expectNumber('even?', args[0])));
	});

	def('max', args => {
		expectArity('max', args, 1);
		const nums = args.map(a => expectNumber('max', a));
		let best = nums[0];
		let anyInexact = isInexact(best);
		for (let i = 1; i < nums.length; i++) {
			if (isInexact(nums[i])) {
				anyInexact = true;
			}
			if (isNanNum(best) || isNanNum(nums[i])) {
				return makeInexactReal(Number.NaN);
			}
			if (compareNumbers(nums[i], best)! > 0) {
				best = nums[i];
			}
		}
		return anyInexact ? toInexact(best) : best;
	});
	def('min', args => {
		expectArity('min', args, 1);
		const nums = args.map(a => expectNumber('min', a));
		let best = nums[0];
		let anyInexact = isInexact(best);
		for (let i = 1; i < nums.length; i++) {
			if (isInexact(nums[i])) {
				anyInexact = true;
			}
			if (isNanNum(best) || isNanNum(nums[i])) {
				return makeInexactReal(Number.NaN);
			}
			if (compareNumbers(nums[i], best)! < 0) {
				best = nums[i];
			}
		}
		return anyInexact ? toInexact(best) : best;
	});

	def('+', args => {
		let acc: SchemeNumber = makeExactInt(0n);
		for (const a of args) {
			acc = numAdd(acc, expectNumber('+', a));
		}
		return acc;
	});
	def('*', args => {
		let acc: SchemeNumber = makeExactInt(1n);
		for (const a of args) {
			acc = numMul(acc, expectNumber('*', a));
		}
		return acc;
	});
	def('-', args => {
		expectArity('-', args, 1);
		if (args.length === 1) {
			return numNeg(expectNumber('-', args[0]));
		}
		let acc = expectNumber('-', args[0]);
		for (let i = 1; i < args.length; i++) {
			acc = numSub(acc, expectNumber('-', args[i]));
		}
		return acc;
	});
	def('/', args => {
		expectArity('/', args, 1);
		if (args.length === 1) {
			return numDiv(makeExactInt(1n), expectNumber('/', args[0]));
		}
		let acc = expectNumber('/', args[0]);
		for (let i = 1; i < args.length; i++) {
			acc = numDiv(acc, expectNumber('/', args[i]));
		}
		return acc;
	});
	def('abs', args => {
		expectArity('abs', args, 1, 1);
		return numAbs(expectNumber('abs', args[0]));
	});

	def('floor/', args => {
		expectArity('floor/', args, 2, 2);
		const [q, r] = numFloorDiv(expectNumber('floor/', args[0]), expectNumber('floor/', args[1]));
		return makeValues([q, r]);
	});
	def('floor-quotient', args => {
		expectArity('floor-quotient', args, 2, 2);
		return numFloorDiv(expectNumber('floor-quotient', args[0]), expectNumber('floor-quotient', args[1]))[0];
	});
	def('floor-remainder', args => {
		expectArity('floor-remainder', args, 2, 2);
		return numFloorDiv(expectNumber('floor-remainder', args[0]), expectNumber('floor-remainder', args[1]))[1];
	});
	def('truncate/', args => {
		expectArity('truncate/', args, 2, 2);
		const [q, r] = numTruncateDiv(expectNumber('truncate/', args[0]), expectNumber('truncate/', args[1]));
		return makeValues([q, r]);
	});
	def('truncate-quotient', args => {
		expectArity('truncate-quotient', args, 2, 2);
		return numTruncateDiv(expectNumber('truncate-quotient', args[0]), expectNumber('truncate-quotient', args[1]))[0];
	});
	def('truncate-remainder', args => {
		expectArity('truncate-remainder', args, 2, 2);
		return numTruncateDiv(expectNumber('truncate-remainder', args[0]), expectNumber('truncate-remainder', args[1]))[1];
	});
	def('quotient', args => {
		expectArity('quotient', args, 2, 2);
		return numTruncateDiv(expectNumber('quotient', args[0]), expectNumber('quotient', args[1]))[0];
	});
	def('remainder', args => {
		expectArity('remainder', args, 2, 2);
		return numTruncateDiv(expectNumber('remainder', args[0]), expectNumber('remainder', args[1]))[1];
	});
	def('modulo', args => {
		expectArity('modulo', args, 2, 2);
		return numFloorDiv(expectNumber('modulo', args[0]), expectNumber('modulo', args[1]))[1];
	});

	def('gcd', args => {
		if (args.length === 0) {
			return makeExactInt(0n);
		}
		let anyInexact = false;
		let acc = 0n;
		for (const a of args) {
			const n = expectNumber('gcd', a);
			if (!isInteger(n)) {
				throw new SchemeError('gcd: expected integer arguments');
			}
			if (isInexact(n)) {
				anyInexact = true;
			}
			acc = bigintGcd(acc, (toExact(n) as SchemeExactInt).value);
		}
		const res = makeExactInt(acc);
		return anyInexact ? toInexact(res) : res;
	});
	def('lcm', args => {
		if (args.length === 0) {
			return makeExactInt(1n);
		}
		let anyInexact = false;
		let acc = 1n;
		for (const a of args) {
			const n = expectNumber('lcm', a);
			if (!isInteger(n)) {
				throw new SchemeError('lcm: expected integer arguments');
			}
			if (isInexact(n)) {
				anyInexact = true;
			}
			acc = bigintLcm(acc, (toExact(n) as SchemeExactInt).value);
		}
		const res = makeExactInt(acc);
		return anyInexact ? toInexact(res) : res;
	});

	def('numerator', args => {
		expectArity('numerator', args, 1, 1);
		return numNumerator(expectNumber('numerator', args[0]));
	});
	def('denominator', args => {
		expectArity('denominator', args, 1, 1);
		return numDenominator(expectNumber('denominator', args[0]));
	});
	def('floor', args => {
		expectArity('floor', args, 1, 1);
		return numFloor(expectNumber('floor', args[0]));
	});
	def('ceiling', args => {
		expectArity('ceiling', args, 1, 1);
		return numCeiling(expectNumber('ceiling', args[0]));
	});
	def('truncate', args => {
		expectArity('truncate', args, 1, 1);
		return numTruncate(expectNumber('truncate', args[0]));
	});
	def('round', args => {
		expectArity('round', args, 1, 1);
		return numRound(expectNumber('round', args[0]));
	});
	def('rationalize', args => {
		expectArity('rationalize', args, 2, 2);
		return numRationalize(expectNumber('rationalize', args[0]), expectNumber('rationalize', args[1]));
	});
	def('square', args => {
		expectArity('square', args, 1, 1);
		const n = expectNumber('square', args[0]);
		return numMul(n, n);
	});
	def('sqrt', args => {
		expectArity('sqrt', args, 1, 1);
		return numSqrt(expectNumber('sqrt', args[0]));
	});
	def('exact-integer-sqrt', args => {
		expectArity('exact-integer-sqrt', args, 1, 1);
		const [s, r] = numExactIntegerSqrt(expectNumber('exact-integer-sqrt', args[0]));
		return makeValues([s, r]);
	});
	def('expt', args => {
		expectArity('expt', args, 2, 2);
		return numExpt(expectNumber('expt', args[0]), expectNumber('expt', args[1]));
	});
	def('exact', args => {
		expectArity('exact', args, 1, 1);
		return toExact(expectNumber('exact', args[0]));
	});
	def('inexact', args => {
		expectArity('inexact', args, 1, 1);
		return toInexact(expectNumber('inexact', args[0]));
	});

	// (scheme inexact) 초월 함수
	def('exp', args => {
		expectArity('exp', args, 1, 1);
		return makeInexactReal(Math.exp(toJsNumber(expectNumber('exp', args[0]))));
	});
	def('log', args => {
		expectArity('log', args, 1, 2);
		const x = toJsNumber(expectNumber('log', args[0]));
		if (args.length === 1) {
			return makeInexactReal(Math.log(x));
		}
		const base = toJsNumber(expectNumber('log', args[1]));
		return makeInexactReal(Math.log(x) / Math.log(base));
	});
	def('sin', args => {
		expectArity('sin', args, 1, 1);
		return makeInexactReal(Math.sin(toJsNumber(expectNumber('sin', args[0]))));
	});
	def('cos', args => {
		expectArity('cos', args, 1, 1);
		return makeInexactReal(Math.cos(toJsNumber(expectNumber('cos', args[0]))));
	});
	def('tan', args => {
		expectArity('tan', args, 1, 1);
		return makeInexactReal(Math.tan(toJsNumber(expectNumber('tan', args[0]))));
	});
	def('asin', args => {
		expectArity('asin', args, 1, 1);
		return makeInexactReal(Math.asin(toJsNumber(expectNumber('asin', args[0]))));
	});
	def('acos', args => {
		expectArity('acos', args, 1, 1);
		return makeInexactReal(Math.acos(toJsNumber(expectNumber('acos', args[0]))));
	});
	def('atan', args => {
		expectArity('atan', args, 1, 2);
		const y = toJsNumber(expectNumber('atan', args[0]));
		if (args.length === 1) {
			return makeInexactReal(Math.atan(y));
		}
		const x = toJsNumber(expectNumber('atan', args[1]));
		return makeInexactReal(Math.atan2(y, x));
	});

	def('number->string', args => {
		expectArity('number->string', args, 1, 2);
		const n = expectNumber('number->string', args[0]);
		const radix = args.length === 2 ? expectExactIndex('number->string', args[1]) : 10;
		return makeString(numberToString(n, radix), true);
	});
	def('string->number', args => {
		expectArity('string->number', args, 1, 2);
		const s = stringToJs(expectString('string->number', args[0]));
		const radix = args.length === 2 ? expectExactIndex('string->number', args[1]) : 10;
		if (radix !== 2 && radix !== 8 && radix !== 10 && radix !== 16) {
			throw new SchemeError(`string->number: invalid radix ${radix}`);
		}
		const parsed = parseNumber(s, radix);
		return parsed ?? makeBoolean(false);
	});

	// ============================================================
	// 6.3 불리언
	// ============================================================
	def('not', args => {
		expectArity('not', args, 1, 1);
		return makeBoolean(!isTrue(args[0]));
	});
	def('boolean?', args => {
		expectArity('boolean?', args, 1, 1);
		return makeBoolean(args[0].tag === 'boolean');
	});
	def('boolean=?', args => {
		expectArity('boolean=?', args, 2);
		if (args[0].tag !== 'boolean') {
			return makeBoolean(false);
		}
		const first = args[0].value;
		for (let i = 1; i < args.length; i++) {
			const item = args[i];
			if (item.tag !== 'boolean' || item.value !== first) {
				return makeBoolean(false);
			}
		}
		return makeBoolean(true);
	});

	// ============================================================
	// 6.4 쌍과 리스트 (+ scheme cxr)
	// ============================================================
	def('pair?', args => {
		expectArity('pair?', args, 1, 1);
		return makeBoolean(args[0].tag === 'pair');
	});
	def('cons', args => {
		expectArity('cons', args, 2, 2);
		return makePair(args[0], args[1], true);
	});
	def('car', args => {
		expectArity('car', args, 1, 1);
		return expectPair('car', args[0]).car;
	});
	def('cdr', args => {
		expectArity('cdr', args, 1, 1);
		return expectPair('cdr', args[0]).cdr;
	});
	def('set-car!', args => {
		expectArity('set-car!', args, 2, 2);
		const pair = expectPair('set-car!', args[0]);
		if (!pair.mutable) {
			throw new SchemeError('set-car!: cannot mutate an immutable pair');
		}
		pair.car = args[1];
		return UNSPECIFIED;
	});
	def('set-cdr!', args => {
		expectArity('set-cdr!', args, 2, 2);
		const pair = expectPair('set-cdr!', args[0]);
		if (!pair.mutable) {
			throw new SchemeError('set-cdr!: cannot mutate an immutable pair');
		}
		pair.cdr = args[1];
		return UNSPECIFIED;
	});

	// caar ~ cddddr (2~4단계 합성 접근자)
	const adChoices = ['a', 'd'];
	for (let len = 2; len <= 4; len++) {
		const generate = (prefix: string) => {
			if (prefix.length === len) {
				const name = `c${prefix}r`;
				def(name, args => {
					expectArity(name, args, 1, 1);
					let curr = args[0];
					for (let i = prefix.length - 1; i >= 0; i--) {
						const p = expectPair(name, curr);
						curr = prefix[i] === 'a' ? p.car : p.cdr;
					}
					return curr;
				});
				return;
			}
			for (const ch of adChoices) {
				generate(prefix + ch);
			}
		};
		generate('');
	}

	def('null?', args => {
		expectArity('null?', args, 1, 1);
		return makeBoolean(args[0].tag === 'null');
	});
	def('list?', args => {
		expectArity('list?', args, 1, 1);
		return makeBoolean(isProperList(args[0]));
	});
	def('make-list', args => {
		expectArity('make-list', args, 1, 2);
		const k = expectExactIndex('make-list', args[0]);
		const fill = args.length === 2 ? args[1] : UNSPECIFIED;
		return arrayToList(new Array(k).fill(fill), EMPTY_LIST, true);
	});
	def('list', args => arrayToList(args, EMPTY_LIST, true));
	def('length', args => {
		expectArity('length', args, 1, 1);
		return makeExactInt(BigInt(listToArray(args[0], 'length').length));
	});
	def('append', args => {
		if (args.length === 0) {
			return EMPTY_LIST;
		}
		if (args.length === 1) {
			return args[0];
		}
		const allItems: SchemeValue[] = [];
		for (let i = 0; i < args.length - 1; i++) {
			allItems.push(...listToArray(args[i], 'append'));
		}
		return arrayToList(allItems, args[args.length - 1], true);
	});
	def('reverse', args => {
		expectArity('reverse', args, 1, 1);
		const items = listToArray(args[0], 'reverse').reverse();
		return arrayToList(items, EMPTY_LIST, true);
	});
	def('list-tail', args => {
		expectArity('list-tail', args, 2, 2);
		const k = expectExactIndex('list-tail', args[1]);
		let curr = args[0];
		for (let i = 0; i < k; i++) {
			curr = expectPair('list-tail', curr).cdr;
		}
		return curr;
	});
	def('list-ref', args => {
		expectArity('list-ref', args, 2, 2);
		const k = expectExactIndex('list-ref', args[1]);
		let curr = args[0];
		for (let i = 0; i < k; i++) {
			curr = expectPair('list-ref', curr).cdr;
		}
		return expectPair('list-ref', curr).car;
	});
	def('list-set!', args => {
		expectArity('list-set!', args, 3, 3);
		const k = expectExactIndex('list-set!', args[1]);
		let curr = args[0];
		for (let i = 0; i < k; i++) {
			curr = expectPair('list-set!', curr).cdr;
		}
		const pair = expectPair('list-set!', curr);
		if (!pair.mutable) {
			throw new SchemeError('list-set!: cannot mutate an immutable list');
		}
		pair.car = args[2];
		return UNSPECIFIED;
	});
	def('list-copy', args => {
		expectArity('list-copy', args, 1, 1);
		if (args[0].tag !== 'pair') {
			return args[0];
		}
		const items: SchemeValue[] = [];
		let slow: SchemeValue = args[0];
		let fast: SchemeValue = args[0];
		let step = false;
		while (fast.tag === 'pair') {
			items.push(fast.car);
			fast = fast.cdr;
			if (step) {
				slow = (slow as SchemePair).cdr;
				if (slow === fast) {
					throw new SchemeError('list-copy: circular list is not allowed');
				}
			}
			step = !step;
		}
		return arrayToList(items, fast, true);
	});

	function defMember(name: string, defaultCmp: (a: SchemeValue, b: SchemeValue) => boolean, allowCustomCmp: boolean): void {
		def(name, (args, ctx) => {
			expectArity(name, args, 2, allowCustomCmp ? 3 : 2);
			const target = args[0];
			const customProc = args.length === 3 ? expectProcedure(name, args[2]) : null;
			let curr = args[1];
			while (curr.tag === 'pair') {
				const matched = customProc
					? isTrue(ctx.applyProc(customProc, [target, curr.car]))
					: defaultCmp(target, curr.car);
				if (matched) {
					return curr;
				}
				curr = curr.cdr;
			}
			if (curr.tag !== 'null') {
				throw new SchemeError(`${name}: expected a proper list`);
			}
			return makeBoolean(false);
		});
	}
	defMember('memq', isEq, false);
	defMember('memv', isEqv, false);
	defMember('member', isEqual, true);

	function defAssoc(name: string, defaultCmp: (a: SchemeValue, b: SchemeValue) => boolean, allowCustomCmp: boolean): void {
		def(name, (args, ctx) => {
			expectArity(name, args, 2, allowCustomCmp ? 3 : 2);
			const target = args[0];
			const customProc = args.length === 3 ? expectProcedure(name, args[2]) : null;
			let curr = args[1];
			while (curr.tag === 'pair') {
				const entry = expectPair(name, curr.car);
				const matched = customProc
					? isTrue(ctx.applyProc(customProc, [target, entry.car]))
					: defaultCmp(target, entry.car);
				if (matched) {
					return entry;
				}
				curr = curr.cdr;
			}
			if (curr.tag !== 'null') {
				throw new SchemeError(`${name}: expected an association list`);
			}
			return makeBoolean(false);
		});
	}
	defAssoc('assq', isEq, false);
	defAssoc('assv', isEqv, false);
	defAssoc('assoc', isEqual, true);

	// ============================================================
	// 6.5 심볼
	// ============================================================
	def('symbol?', args => {
		expectArity('symbol?', args, 1, 1);
		return makeBoolean(args[0].tag === 'symbol');
	});
	def('symbol=?', args => {
		expectArity('symbol=?', args, 2);
		const first = expectSymbol('symbol=?', args[0]).name;
		for (let i = 1; i < args.length; i++) {
			if (expectSymbol('symbol=?', args[i]).name !== first) {
				return makeBoolean(false);
			}
		}
		return makeBoolean(true);
	});
	def('symbol->string', args => {
		expectArity('symbol->string', args, 1, 1);
		// R7RS 6.5절: symbol->string이 반환하는 문자열은 불변
		return makeString(expectSymbol('symbol->string', args[0]).name, false);
	});
	def('string->symbol', args => {
		expectArity('string->symbol', args, 1, 1);
		return internSymbol(stringToJs(expectString('string->symbol', args[0])));
	});

	// ============================================================
	// 6.6 문자 (+ scheme char)
	// ============================================================
	def('char?', args => {
		expectArity('char?', args, 1, 1);
		return makeBoolean(args[0].tag === 'char');
	});
	function foldChar(cp: number): number {
		const lower = String.fromCodePoint(cp).toLowerCase();
		return lower.codePointAt(0) ?? cp;
	}
	function defCharCompare(name: string, ci: boolean, pred: (a: number, b: number) => boolean): void {
		def(name, args => {
			expectArity(name, args, 2);
			const cps = args.map(a => {
				const cp = expectChar(name, a).codePoint;
				return ci ? foldChar(cp) : cp;
			});
			for (let i = 0; i < cps.length - 1; i++) {
				if (!pred(cps[i], cps[i + 1])) {
					return makeBoolean(false);
				}
			}
			return makeBoolean(true);
		});
	}
	defCharCompare('char=?', false, (a, b) => a === b);
	defCharCompare('char<?', false, (a, b) => a < b);
	defCharCompare('char>?', false, (a, b) => a > b);
	defCharCompare('char<=?', false, (a, b) => a <= b);
	defCharCompare('char>=?', false, (a, b) => a >= b);
	defCharCompare('char-ci=?', true, (a, b) => a === b);
	defCharCompare('char-ci<?', true, (a, b) => a < b);
	defCharCompare('char-ci>?', true, (a, b) => a > b);
	defCharCompare('char-ci<=?', true, (a, b) => a <= b);
	defCharCompare('char-ci>=?', true, (a, b) => a >= b);

	def('char-alphabetic?', args => {
		expectArity('char-alphabetic?', args, 1, 1);
		return makeBoolean(/^\p{Alphabetic}$/u.test(String.fromCodePoint(expectChar('char-alphabetic?', args[0]).codePoint)));
	});
	def('char-numeric?', args => {
		expectArity('char-numeric?', args, 1, 1);
		return makeBoolean(/^\p{Nd}$/u.test(String.fromCodePoint(expectChar('char-numeric?', args[0]).codePoint)));
	});
	def('char-whitespace?', args => {
		expectArity('char-whitespace?', args, 1, 1);
		return makeBoolean(/^\s$/u.test(String.fromCodePoint(expectChar('char-whitespace?', args[0]).codePoint)));
	});
	def('char-upper-case?', args => {
		expectArity('char-upper-case?', args, 1, 1);
		return makeBoolean(/^\p{Uppercase}$/u.test(String.fromCodePoint(expectChar('char-upper-case?', args[0]).codePoint)));
	});
	def('char-lower-case?', args => {
		expectArity('char-lower-case?', args, 1, 1);
		return makeBoolean(/^\p{Lowercase}$/u.test(String.fromCodePoint(expectChar('char-lower-case?', args[0]).codePoint)));
	});
	def('digit-value', args => {
		expectArity('digit-value', args, 1, 1);
		const ch = String.fromCodePoint(expectChar('digit-value', args[0]).codePoint);
		if (ch >= '0' && ch <= '9') {
			return makeExactInt(BigInt(ch.charCodeAt(0) - 48));
		}
		return makeBoolean(false);
	});
	def('char->integer', args => {
		expectArity('char->integer', args, 1, 1);
		return makeExactInt(BigInt(expectChar('char->integer', args[0]).codePoint));
	});
	def('integer->char', args => {
		expectArity('integer->char', args, 1, 1);
		return makeChar(expectExactIndex('integer->char', args[0], 0x10ffff));
	});
	def('char-upcase', args => {
		expectArity('char-upcase', args, 1, 1);
		const cp = expectChar('char-upcase', args[0]).codePoint;
		const up = String.fromCodePoint(cp).toUpperCase();
		return makeChar(up.codePointAt(0) ?? cp);
	});
	def('char-downcase', args => {
		expectArity('char-downcase', args, 1, 1);
		const cp = expectChar('char-downcase', args[0]).codePoint;
		const dn = String.fromCodePoint(cp).toLowerCase();
		return makeChar(dn.codePointAt(0) ?? cp);
	});
	def('char-foldcase', args => {
		expectArity('char-foldcase', args, 1, 1);
		return makeChar(foldChar(expectChar('char-foldcase', args[0]).codePoint));
	});

	// ============================================================
	// 6.7 문자열 (+ scheme char)
	// ============================================================
	def('string?', args => {
		expectArity('string?', args, 1, 1);
		return makeBoolean(args[0].tag === 'string');
	});
	def('make-string', args => {
		expectArity('make-string', args, 1, 2);
		const k = expectExactIndex('make-string', args[0]);
		const fill = args.length === 2 ? expectChar('make-string', args[1]).codePoint : 0x20;
		return makeStringFromCodePoints(new Array(k).fill(fill), true);
	});
	def('string', args => {
		const cps = args.map(a => expectChar('string', a).codePoint);
		return makeStringFromCodePoints(cps, true);
	});
	def('string-length', args => {
		expectArity('string-length', args, 1, 1);
		return makeExactInt(BigInt(expectString('string-length', args[0]).chars.length));
	});
	def('string-ref', args => {
		expectArity('string-ref', args, 2, 2);
		const s = expectString('string-ref', args[0]);
		const k = expectExactIndex('string-ref', args[1], s.chars.length - 1);
		return makeChar(s.chars[k]);
	});
	def('string-set!', args => {
		expectArity('string-set!', args, 3, 3);
		const s = expectString('string-set!', args[0]);
		if (!s.mutable) {
			throw new SchemeError('string-set!: cannot mutate an immutable string');
		}
		const k = expectExactIndex('string-set!', args[1], s.chars.length - 1);
		s.chars[k] = expectChar('string-set!', args[2]).codePoint;
		return UNSPECIFIED;
	});

	function defStringCompare(name: string, ci: boolean, pred: (a: string, b: string) => boolean): void {
		def(name, args => {
			expectArity(name, args, 2);
			const strs = args.map(a => {
				const raw = stringToJs(expectString(name, a));
				return ci ? raw.toLowerCase() : raw;
			});
			for (let i = 0; i < strs.length - 1; i++) {
				if (!pred(strs[i], strs[i + 1])) {
					return makeBoolean(false);
				}
			}
			return makeBoolean(true);
		});
	}
	defStringCompare('string=?', false, (a, b) => a === b);
	defStringCompare('string<?', false, (a, b) => a < b);
	defStringCompare('string>?', false, (a, b) => a > b);
	defStringCompare('string<=?', false, (a, b) => a <= b);
	defStringCompare('string>=?', false, (a, b) => a >= b);
	defStringCompare('string-ci=?', true, (a, b) => a === b);
	defStringCompare('string-ci<?', true, (a, b) => a < b);
	defStringCompare('string-ci>?', true, (a, b) => a > b);
	defStringCompare('string-ci<=?', true, (a, b) => a <= b);
	defStringCompare('string-ci>=?', true, (a, b) => a >= b);

	def('string-upcase', args => {
		expectArity('string-upcase', args, 1, 1);
		return makeString(stringToJs(expectString('string-upcase', args[0])).toUpperCase(), true);
	});
	def('string-downcase', args => {
		expectArity('string-downcase', args, 1, 1);
		return makeString(stringToJs(expectString('string-downcase', args[0])).toLowerCase(), true);
	});
	def('string-foldcase', args => {
		expectArity('string-foldcase', args, 1, 1);
		return makeString(stringToJs(expectString('string-foldcase', args[0])).toLowerCase(), true);
	});
	def('substring', args => {
		expectArity('substring', args, 3, 3);
		const s = expectString('substring', args[0]);
		const [start, end] = parseSliceRange('substring', args, 1, s.chars.length);
		return makeStringFromCodePoints(s.chars.slice(start, end), true);
	});
	def('string-append', args => {
		const chars: number[] = [];
		for (const a of args) {
			chars.push(...expectString('string-append', a).chars);
		}
		return makeStringFromCodePoints(chars, true);
	});
	def('string->list', args => {
		expectArity('string->list', args, 1, 3);
		const s = expectString('string->list', args[0]);
		const [start, end] = parseSliceRange('string->list', args, 1, s.chars.length);
		return arrayToList(s.chars.slice(start, end).map(makeChar), EMPTY_LIST, true);
	});
	def('list->string', args => {
		expectArity('list->string', args, 1, 1);
		const items = listToArray(args[0], 'list->string').map(c => expectChar('list->string', c).codePoint);
		return makeStringFromCodePoints(items, true);
	});
	def('string-copy', args => {
		expectArity('string-copy', args, 1, 3);
		const s = expectString('string-copy', args[0]);
		const [start, end] = parseSliceRange('string-copy', args, 1, s.chars.length);
		return makeStringFromCodePoints(s.chars.slice(start, end), true);
	});
	def('string-copy!', args => {
		expectArity('string-copy!', args, 3, 5);
		const to = expectString('string-copy!', args[0]);
		if (!to.mutable) {
			throw new SchemeError('string-copy!: destination string is immutable');
		}
		const at = expectExactIndex('string-copy!', args[1], to.chars.length);
		const from = expectString('string-copy!', args[2]);
		const [start, end] = parseSliceRange('string-copy!', args, 3, from.chars.length);
		const count = end - start;
		if (to.chars.length - at < count) {
			throw new SchemeError('string-copy!: destination range overflow');
		}
		const slice = from.chars.slice(start, end);
		for (let i = 0; i < count; i++) {
			to.chars[at + i] = slice[i];
		}
		return UNSPECIFIED;
	});
	def('string-fill!', args => {
		expectArity('string-fill!', args, 2, 4);
		const s = expectString('string-fill!', args[0]);
		if (!s.mutable) {
			throw new SchemeError('string-fill!: string is immutable');
		}
		const fill = expectChar('string-fill!', args[1]).codePoint;
		const [start, end] = parseSliceRange('string-fill!', args, 2, s.chars.length);
		for (let i = start; i < end; i++) {
			s.chars[i] = fill;
		}
		return UNSPECIFIED;
	});

	// ============================================================
	// 6.8 벡터
	// ============================================================
	def('vector?', args => {
		expectArity('vector?', args, 1, 1);
		return makeBoolean(args[0].tag === 'vector');
	});
	def('make-vector', args => {
		expectArity('make-vector', args, 1, 2);
		const k = expectExactIndex('make-vector', args[0]);
		const fill = args.length === 2 ? args[1] : UNSPECIFIED;
		return makeVector(new Array(k).fill(fill), true);
	});
	def('vector', args => makeVector(args, true));
	def('vector-length', args => {
		expectArity('vector-length', args, 1, 1);
		return makeExactInt(BigInt(expectVector('vector-length', args[0]).elements.length));
	});
	def('vector-ref', args => {
		expectArity('vector-ref', args, 2, 2);
		const v = expectVector('vector-ref', args[0]);
		const k = expectExactIndex('vector-ref', args[1], v.elements.length - 1);
		return v.elements[k];
	});
	def('vector-set!', args => {
		expectArity('vector-set!', args, 3, 3);
		const v = expectVector('vector-set!', args[0]);
		if (!v.mutable) {
			throw new SchemeError('vector-set!: cannot mutate an immutable vector');
		}
		const k = expectExactIndex('vector-set!', args[1], v.elements.length - 1);
		v.elements[k] = args[2];
		return UNSPECIFIED;
	});
	def('vector->list', args => {
		expectArity('vector->list', args, 1, 3);
		const v = expectVector('vector->list', args[0]);
		const [start, end] = parseSliceRange('vector->list', args, 1, v.elements.length);
		return arrayToList(v.elements.slice(start, end), EMPTY_LIST, true);
	});
	def('list->vector', args => {
		expectArity('list->vector', args, 1, 1);
		return makeVector(listToArray(args[0], 'list->vector'), true);
	});
	def('vector->string', args => {
		expectArity('vector->string', args, 1, 3);
		const v = expectVector('vector->string', args[0]);
		const [start, end] = parseSliceRange('vector->string', args, 1, v.elements.length);
		const cps = v.elements.slice(start, end).map(el => expectChar('vector->string', el).codePoint);
		return makeStringFromCodePoints(cps, true);
	});
	def('string->vector', args => {
		expectArity('string->vector', args, 1, 3);
		const s = expectString('string->vector', args[0]);
		const [start, end] = parseSliceRange('string->vector', args, 1, s.chars.length);
		return makeVector(s.chars.slice(start, end).map(makeChar), true);
	});
	def('vector-copy', args => {
		expectArity('vector-copy', args, 1, 3);
		const v = expectVector('vector-copy', args[0]);
		const [start, end] = parseSliceRange('vector-copy', args, 1, v.elements.length);
		return makeVector(v.elements.slice(start, end), true);
	});
	def('vector-copy!', args => {
		expectArity('vector-copy!', args, 3, 5);
		const to = expectVector('vector-copy!', args[0]);
		if (!to.mutable) {
			throw new SchemeError('vector-copy!: destination vector is immutable');
		}
		const at = expectExactIndex('vector-copy!', args[1], to.elements.length);
		const from = expectVector('vector-copy!', args[2]);
		const [start, end] = parseSliceRange('vector-copy!', args, 3, from.elements.length);
		const count = end - start;
		if (to.elements.length - at < count) {
			throw new SchemeError('vector-copy!: destination range overflow');
		}
		const slice = from.elements.slice(start, end);
		for (let i = 0; i < count; i++) {
			to.elements[at + i] = slice[i];
		}
		return UNSPECIFIED;
	});
	def('vector-append', args => {
		const els: SchemeValue[] = [];
		for (const a of args) {
			els.push(...expectVector('vector-append', a).elements);
		}
		return makeVector(els, true);
	});
	def('vector-fill!', args => {
		expectArity('vector-fill!', args, 2, 4);
		const v = expectVector('vector-fill!', args[0]);
		if (!v.mutable) {
			throw new SchemeError('vector-fill!: vector is immutable');
		}
		const fill = args[1];
		const [start, end] = parseSliceRange('vector-fill!', args, 2, v.elements.length);
		for (let i = start; i < end; i++) {
			v.elements[i] = fill;
		}
		return UNSPECIFIED;
	});

	// ============================================================
	// 6.9 바이트벡터
	// ============================================================
	def('bytevector?', args => {
		expectArity('bytevector?', args, 1, 1);
		return makeBoolean(args[0].tag === 'bytevector');
	});
	def('make-bytevector', args => {
		expectArity('make-bytevector', args, 1, 2);
		const k = expectExactIndex('make-bytevector', args[0]);
		const fill = args.length === 2 ? expectByte('make-bytevector', args[1]) : 0;
		const arr = new Uint8Array(k);
		arr.fill(fill);
		return makeBytevector(arr, true);
	});
	def('bytevector', args => {
		const bytes = args.map(a => expectByte('bytevector', a));
		return makeBytevector(bytes, true);
	});
	def('bytevector-length', args => {
		expectArity('bytevector-length', args, 1, 1);
		return makeExactInt(BigInt(expectBytevector('bytevector-length', args[0]).bytes.length));
	});
	def('bytevector-u8-ref', args => {
		expectArity('bytevector-u8-ref', args, 2, 2);
		const bv = expectBytevector('bytevector-u8-ref', args[0]);
		const k = expectExactIndex('bytevector-u8-ref', args[1], bv.bytes.length - 1);
		return makeExactInt(BigInt(bv.bytes[k]));
	});
	def('bytevector-u8-set!', args => {
		expectArity('bytevector-u8-set!', args, 3, 3);
		const bv = expectBytevector('bytevector-u8-set!', args[0]);
		if (!bv.mutable) {
			throw new SchemeError('bytevector-u8-set!: cannot mutate an immutable bytevector');
		}
		const k = expectExactIndex('bytevector-u8-set!', args[1], bv.bytes.length - 1);
		bv.bytes[k] = expectByte('bytevector-u8-set!', args[2]);
		return UNSPECIFIED;
	});
	def('bytevector-copy', args => {
		expectArity('bytevector-copy', args, 1, 3);
		const bv = expectBytevector('bytevector-copy', args[0]);
		const [start, end] = parseSliceRange('bytevector-copy', args, 1, bv.bytes.length);
		return makeBytevector(bv.bytes.slice(start, end), true);
	});
	def('bytevector-copy!', args => {
		expectArity('bytevector-copy!', args, 3, 5);
		const to = expectBytevector('bytevector-copy!', args[0]);
		if (!to.mutable) {
			throw new SchemeError('bytevector-copy!: destination bytevector is immutable');
		}
		const at = expectExactIndex('bytevector-copy!', args[1], to.bytes.length);
		const from = expectBytevector('bytevector-copy!', args[2]);
		const [start, end] = parseSliceRange('bytevector-copy!', args, 3, from.bytes.length);
		const count = end - start;
		if (to.bytes.length - at < count) {
			throw new SchemeError('bytevector-copy!: destination range overflow');
		}
		const slice = from.bytes.slice(start, end);
		to.bytes.set(slice, at);
		return UNSPECIFIED;
	});
	def('bytevector-append', args => {
		const bvs = args.map(a => expectBytevector('bytevector-append', a));
		const total = bvs.reduce((acc, b) => acc + b.bytes.length, 0);
		const out = new Uint8Array(total);
		let offset = 0;
		for (const b of bvs) {
			out.set(b.bytes, offset);
			offset += b.bytes.length;
		}
		return makeBytevector(out, true);
	});
	def('utf8->string', args => {
		expectArity('utf8->string', args, 1, 3);
		const bv = expectBytevector('utf8->string', args[0]);
		const [start, end] = parseSliceRange('utf8->string', args, 1, bv.bytes.length);
		const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bv.bytes.slice(start, end));
		return makeString(decoded, true);
	});
	def('string->utf8', args => {
		expectArity('string->utf8', args, 1, 3);
		const s = expectString('string->utf8', args[0]);
		const [start, end] = parseSliceRange('string->utf8', args, 1, s.chars.length);
		const sub = String.fromCodePoint(...s.chars.slice(start, end));
		return makeBytevector(new TextEncoder().encode(sub), true);
	});

	// ============================================================
	// 6.10 제어 프로시저
	// ============================================================
	def('procedure?', args => {
		expectArity('procedure?', args, 1, 1);
		return makeBoolean(args[0].tag === 'procedure');
	});
	def('apply', args => {
		expectArity('apply', args, 2);
		const proc = expectProcedure('apply', args[0]);
		const prefix = args.slice(1, args.length - 1);
		const tailList = listToArray(args[args.length - 1], 'apply');
		return makeApplyTailCall(proc, [...prefix, ...tailList]);
	});
	def('map', (args, ctx) => {
		expectArity('map', args, 2);
		const proc = expectProcedure('map', args[0]);
		const lists = args.slice(1).map(l => listToArray(l, 'map'));
		const minLen = Math.min(...lists.map(l => l.length));
		const results: SchemeValue[] = [];
		for (let i = 0; i < minLen; i++) {
			const callArgs = lists.map(l => l[i]);
			results.push(ctx.applyProc(proc, callArgs));
		}
		return arrayToList(results, EMPTY_LIST, true);
	});
	def('for-each', (args, ctx) => {
		expectArity('for-each', args, 2);
		const proc = expectProcedure('for-each', args[0]);
		const lists = args.slice(1).map(l => listToArray(l, 'for-each'));
		const minLen = Math.min(...lists.map(l => l.length));
		for (let i = 0; i < minLen; i++) {
			const callArgs = lists.map(l => l[i]);
			ctx.applyProc(proc, callArgs);
		}
		return UNSPECIFIED;
	});
	def('string-map', (args, ctx) => {
		expectArity('string-map', args, 2);
		const proc = expectProcedure('string-map', args[0]);
		const strs = args.slice(1).map(s => expectString('string-map', s));
		const minLen = Math.min(...strs.map(s => s.chars.length));
		const out: number[] = [];
		for (let i = 0; i < minLen; i++) {
			const callArgs = strs.map(s => makeChar(s.chars[i]));
			out.push(expectChar('string-map', ctx.applyProc(proc, callArgs)).codePoint);
		}
		return makeStringFromCodePoints(out, true);
	});
	def('string-for-each', (args, ctx) => {
		expectArity('string-for-each', args, 2);
		const proc = expectProcedure('string-for-each', args[0]);
		const strs = args.slice(1).map(s => expectString('string-for-each', s));
		const minLen = Math.min(...strs.map(s => s.chars.length));
		for (let i = 0; i < minLen; i++) {
			const callArgs = strs.map(s => makeChar(s.chars[i]));
			ctx.applyProc(proc, callArgs);
		}
		return UNSPECIFIED;
	});
	def('vector-map', (args, ctx) => {
		expectArity('vector-map', args, 2);
		const proc = expectProcedure('vector-map', args[0]);
		const vecs = args.slice(1).map(v => expectVector('vector-map', v));
		const minLen = Math.min(...vecs.map(v => v.elements.length));
		const out: SchemeValue[] = [];
		for (let i = 0; i < minLen; i++) {
			const callArgs = vecs.map(v => v.elements[i]);
			out.push(ctx.applyProc(proc, callArgs));
		}
		return makeVector(out, true);
	});
	def('vector-for-each', (args, ctx) => {
		expectArity('vector-for-each', args, 2);
		const proc = expectProcedure('vector-for-each', args[0]);
		const vecs = args.slice(1).map(v => expectVector('vector-for-each', v));
		const minLen = Math.min(...vecs.map(v => v.elements.length));
		for (let i = 0; i < minLen; i++) {
			const callArgs = vecs.map(v => v.elements[i]);
			ctx.applyProc(proc, callArgs);
		}
		return UNSPECIFIED;
	});
	def('values', args => makeValues(args));
	def('call-with-values', (args, ctx) => {
		expectArity('call-with-values', args, 2, 2);
		const producer = expectProcedure('call-with-values', args[0]);
		const consumer = expectProcedure('call-with-values', args[1]);
		const produced = ctx.applyProc(producer, []);
		const vals = produced.tag === 'values' ? produced.values : [produced];
		return makeApplyTailCall(consumer, vals);
	});

	// ============================================================
	// 6.11 에러
	// ============================================================
	def('error', args => {
		expectArity('error', args, 1);
		const msg = stringToJs(expectString('error', args[0]));
		const irritants = args.slice(1);
		const suffix = irritants.length > 0 ? `: ${irritants.map(writeValue).join(' ')}` : '';
		throw new SchemeError(`${msg}${suffix}`, 'runtime', irritants);
	});

	// ============================================================
	// 6.13 입출력 및 포트
	// ============================================================
	def('eof-object?', args => {
		expectArity('eof-object?', args, 1, 1);
		return makeBoolean(args[0].tag === 'eof');
	});
	def('eof-object', args => {
		expectArity('eof-object', args, 0, 0);
		return EOF_OBJECT;
	});
	def('port?', args => {
		expectArity('port?', args, 1, 1);
		return makeBoolean(args[0].tag === 'port');
	});
	def('input-port?', args => {
		expectArity('input-port?', args, 1, 1);
		return makeBoolean(args[0].tag === 'port' && args[0].direction === 'input');
	});
	def('output-port?', args => {
		expectArity('output-port?', args, 1, 1);
		return makeBoolean(args[0].tag === 'port' && args[0].direction === 'output');
	});
	def('textual-port?', args => {
		expectArity('textual-port?', args, 1, 1);
		return makeBoolean(args[0].tag === 'port' && args[0].portType === 'textual');
	});
	def('binary-port?', args => {
		expectArity('binary-port?', args, 1, 1);
		return makeBoolean(args[0].tag === 'port' && args[0].portType === 'binary');
	});
	def('input-port-open?', args => {
		expectArity('input-port-open?', args, 1, 1);
		const p = expectPort('input-port-open?', args[0]);
		return makeBoolean(p.direction === 'input' && p.open);
	});
	def('output-port-open?', args => {
		expectArity('output-port-open?', args, 1, 1);
		const p = expectPort('output-port-open?', args[0]);
		return makeBoolean(p.direction === 'output' && p.open);
	});
	def('current-input-port', (args, ctx) => {
		expectArity('current-input-port', args, 0, 0);
		return ctx.inputPort;
	});
	def('current-output-port', (args, ctx) => {
		expectArity('current-output-port', args, 0, 0);
		return ctx.outputPort;
	});
	def('current-error-port', (args, ctx) => {
		expectArity('current-error-port', args, 0, 0);
		return ctx.errorPort;
	});
	def('close-port', args => {
		expectArity('close-port', args, 1, 1);
		expectPort('close-port', args[0]).open = false;
		return UNSPECIFIED;
	});
	def('close-input-port', args => {
		expectArity('close-input-port', args, 1, 1);
		const p = expectPort('close-input-port', args[0]);
		if (p.direction !== 'input') {
			throw new SchemeError('close-input-port: expected an input port');
		}
		p.open = false;
		return UNSPECIFIED;
	});
	def('close-output-port', args => {
		expectArity('close-output-port', args, 1, 1);
		const p = expectPort('close-output-port', args[0]);
		if (p.direction !== 'output') {
			throw new SchemeError('close-output-port: expected an output port');
		}
		p.open = false;
		return UNSPECIFIED;
	});
	def('open-input-string', args => {
		expectArity('open-input-string', args, 1, 1);
		return makeInputStringPort(stringToJs(expectString('open-input-string', args[0])));
	});
	def('open-output-string', args => {
		expectArity('open-output-string', args, 0, 0);
		return makeOutputStringPort();
	});
	def('get-output-string', args => {
		expectArity('get-output-string', args, 1, 1);
		const p = expectPort('get-output-string', args[0]);
		if (p.direction !== 'output' || p.portType !== 'textual' || p.writeHandler) {
			throw new SchemeError('get-output-string: expected a string output port');
		}
		return makeString(p.textBuffer ?? '', true);
	});
	def('open-input-bytevector', args => {
		expectArity('open-input-bytevector', args, 1, 1);
		return makeInputBytevectorPort(expectBytevector('open-input-bytevector', args[0]));
	});
	def('open-output-bytevector', args => {
		expectArity('open-output-bytevector', args, 0, 0);
		return makeOutputBytevectorPort();
	});
	def('get-output-bytevector', args => {
		expectArity('get-output-bytevector', args, 1, 1);
		const p = expectPort('get-output-bytevector', args[0]);
		if (p.direction !== 'output' || p.portType !== 'binary') {
			throw new SchemeError('get-output-bytevector: expected a bytevector output port');
		}
		return makeBytevector(p.byteBuffer ?? [], true);
	});

	def('read', (args, ctx) => {
		expectArity('read', args, 0, 1);
		const p = args.length === 1 ? expectPort('read', args[0]) : ctx.inputPort;
		if (p.direction !== 'input' || p.portType !== 'textual' || !p.open) {
			throw new SchemeError('read: expected an open textual input port');
		}
		const buf = p.textBuffer ?? '';
		const pos = p.textPos ?? 0;
		const rest = buf.slice(pos);
		const val = readOne(rest);
		p.textPos = buf.length;
		return val;
	});
	def('read-char', (args, ctx) => {
		expectArity('read-char', args, 0, 1);
		const p = args.length === 1 ? expectPort('read-char', args[0]) : ctx.inputPort;
		if (p.direction !== 'input' || p.portType !== 'textual' || !p.open) {
			throw new SchemeError('read-char: expected an open textual input port');
		}
		const buf = p.textBuffer ?? '';
		const pos = p.textPos ?? 0;
		if (pos >= buf.length) {
			return EOF_OBJECT;
		}
		const cp = buf.codePointAt(pos)!;
		p.textPos = pos + (cp > 0xffff ? 2 : 1);
		return makeChar(cp);
	});
	def('peek-char', (args, ctx) => {
		expectArity('peek-char', args, 0, 1);
		const p = args.length === 1 ? expectPort('peek-char', args[0]) : ctx.inputPort;
		if (p.direction !== 'input' || p.portType !== 'textual' || !p.open) {
			throw new SchemeError('peek-char: expected an open textual input port');
		}
		const buf = p.textBuffer ?? '';
		const pos = p.textPos ?? 0;
		if (pos >= buf.length) {
			return EOF_OBJECT;
		}
		return makeChar(buf.codePointAt(pos)!);
	});
	def('read-line', (args, ctx) => {
		expectArity('read-line', args, 0, 1);
		const p = args.length === 1 ? expectPort('read-line', args[0]) : ctx.inputPort;
		if (p.direction !== 'input' || p.portType !== 'textual' || !p.open) {
			throw new SchemeError('read-line: expected an open textual input port');
		}
		const buf = p.textBuffer ?? '';
		const pos = p.textPos ?? 0;
		if (pos >= buf.length) {
			return EOF_OBJECT;
		}
		let end = pos;
		while (end < buf.length && buf[end] !== '\n' && buf[end] !== '\r') {
			end++;
		}
		const line = buf.slice(pos, end);
		if (end < buf.length) {
			if (buf[end] === '\r' && buf[end + 1] === '\n') {
				end += 2;
			} else {
				end += 1;
			}
		}
		p.textPos = end;
		return makeString(line, true);
	});

	def('write', (args, ctx) => {
		expectArity('write', args, 1, 2);
		const p = args.length === 2 ? expectPort('write', args[1]) : ctx.outputPort;
		writeTextToPort(p, writeValue(args[0]), 'write');
		return UNSPECIFIED;
	});
	def('write-simple', (args, ctx) => {
		expectArity('write-simple', args, 1, 2);
		const p = args.length === 2 ? expectPort('write-simple', args[1]) : ctx.outputPort;
		writeTextToPort(p, writeValue(args[0]), 'write-simple');
		return UNSPECIFIED;
	});
	def('display', (args, ctx) => {
		expectArity('display', args, 1, 2);
		const p = args.length === 2 ? expectPort('display', args[1]) : ctx.outputPort;
		writeTextToPort(p, displayValue(args[0]), 'display');
		return UNSPECIFIED;
	});
	def('newline', (args, ctx) => {
		expectArity('newline', args, 0, 1);
		const p = args.length === 1 ? expectPort('newline', args[0]) : ctx.outputPort;
		writeTextToPort(p, '\n', 'newline');
		return UNSPECIFIED;
	});
	def('write-char', (args, ctx) => {
		expectArity('write-char', args, 1, 2);
		const ch = expectChar('write-char', args[0]);
		const p = args.length === 2 ? expectPort('write-char', args[1]) : ctx.outputPort;
		writeTextToPort(p, String.fromCodePoint(ch.codePoint), 'write-char');
		return UNSPECIFIED;
	});
	def('write-string', (args, ctx) => {
		expectArity('write-string', args, 1, 4);
		const s = expectString('write-string', args[0]);
		const p = args.length >= 2 ? expectPort('write-string', args[1]) : ctx.outputPort;
		const [start, end] = parseSliceRange('write-string', args, 2, s.chars.length);
		writeTextToPort(p, String.fromCodePoint(...s.chars.slice(start, end)), 'write-string');
		return UNSPECIFIED;
	});
	def('flush-output-port', (args, ctx) => {
		expectArity('flush-output-port', args, 0, 1);
		const p = args.length === 1 ? expectPort('flush-output-port', args[0]) : ctx.outputPort;
		if (p.direction !== 'output' || !p.open) {
			throw new SchemeError('flush-output-port: expected an open output port');
		}
		return UNSPECIFIED;
	});

	return env;
}
