import {
	SchemeError,
	SchemeExactInt,
	SchemeExactRat,
	SchemeInexactReal,
	SchemeNumber,
	SchemeValue
} from './types';

export function bigintAbs(n: bigint): bigint {
	return n < 0n ? -n : n;
}

export function bigintGcd(a: bigint, b: bigint): bigint {
	a = bigintAbs(a);
	b = bigintAbs(b);
	while (b !== 0n) {
		const t = a % b;
		a = b;
		b = t;
	}
	return a;
}

export function bigintLcm(a: bigint, b: bigint): bigint {
	if (a === 0n || b === 0n) {
		return 0n;
	}
	return bigintAbs((a / bigintGcd(a, b)) * b);
}

export function makeExactInt(value: bigint): SchemeExactInt {
	return { tag: 'number', kind: 'exact-int', value };
}

export function makeExactRat(num: bigint, den: bigint): SchemeExactInt | SchemeExactRat {
	if (den === 0n) {
		throw new SchemeError('Division by exact zero');
	}
	if (num === 0n) {
		return makeExactInt(0n);
	}
	if (den < 0n) {
		num = -num;
		den = -den;
	}
	const g = bigintGcd(num, den);
	num /= g;
	den /= g;
	if (den === 1n) {
		return makeExactInt(num);
	}
	return { tag: 'number', kind: 'exact-rat', num, den };
}

export function makeInexactReal(value: number): SchemeInexactReal {
	return { tag: 'number', kind: 'inexact-real', value };
}

export function isNumber(v: SchemeValue): v is SchemeNumber {
	return v.tag === 'number';
}

export function isExact(n: SchemeNumber): n is SchemeExactInt | SchemeExactRat {
	return n.kind === 'exact-int' || n.kind === 'exact-rat';
}

export function isInexact(n: SchemeNumber): n is SchemeInexactReal {
	return n.kind === 'inexact-real';
}

export function isRational(n: SchemeNumber): boolean {
	if (n.kind === 'inexact-real') {
		return Number.isFinite(n.value);
	}
	return true;
}

export function isInteger(n: SchemeNumber): boolean {
	if (n.kind === 'exact-int') {
		return true;
	}
	if (n.kind === 'exact-rat') {
		return false; // 정규화된 분수는 den > 1n
	}
	return Number.isFinite(n.value) && Number.isInteger(n.value);
}

export function isExactInteger(v: SchemeValue): v is SchemeExactInt {
	return v.tag === 'number' && v.kind === 'exact-int';
}

export function isFiniteNum(n: SchemeNumber): boolean {
	return n.kind !== 'inexact-real' || Number.isFinite(n.value);
}

export function isInfiniteNum(n: SchemeNumber): boolean {
	return n.kind === 'inexact-real' && !Number.isFinite(n.value) && !Number.isNaN(n.value);
}

export function isNanNum(n: SchemeNumber): boolean {
	return n.kind === 'inexact-real' && Number.isNaN(n.value);
}

export function toJsNumber(n: SchemeNumber): number {
	if (n.kind === 'exact-int') {
		return Number(n.value);
	}
	if (n.kind === 'exact-rat') {
		// 큰 분수 나눗셈 시 정밀도 손실 방지
		const numStr = n.num.toString();
		const denStr = n.den.toString();
		if (numStr.length < 300 && denStr.length < 300) {
			return Number(n.num) / Number(n.den);
		}
		const shift = 100n;
		const scaled = (n.num * (10n ** shift)) / n.den;
		return Number(scaled) / 1e100;
	}
	return n.value;
}

export function toInexact(n: SchemeNumber): SchemeInexactReal {
	if (n.kind === 'inexact-real') {
		return n;
	}
	return makeInexactReal(toJsNumber(n));
}

/**
 * 유한한 IEEE 754 부동소수점을 정확한 유리수(분수 또는 정수)로 변환한다.
 */
export function floatToExact(x: number): SchemeExactInt | SchemeExactRat {
	if (!Number.isFinite(x)) {
		throw new SchemeError(`Cannot convert non-finite number to exact: ${x}`);
	}
	if (x === 0) {
		return makeExactInt(0n);
	}
	if (Number.isInteger(x) && Math.abs(x) <= Number.MAX_SAFE_INTEGER) {
		return makeExactInt(BigInt(x));
	}
	// IEEE 754 64비트 분해
	const buf = new ArrayBuffer(8);
	const view = new DataView(buf);
	view.setFloat64(0, x, false);
	const bits = view.getBigUint64(0, false);
	const sign = (bits >> 63n) === 1n ? -1n : 1n;
	const expBits = Number((bits >> 52n) & 0x7ffn);
	const fracBits = bits & 0xfffffffffffffn;

	let mantissa: bigint;
	let exponent: number;
	if (expBits === 0) {
		// 비정규화 수(subnormal)
		mantissa = fracBits;
		exponent = 1 - 1023 - 52;
	} else {
		mantissa = (1n << 52n) | fracBits;
		exponent = expBits - 1023 - 52;
	}
	mantissa *= sign;
	if (exponent >= 0) {
		return makeExactInt(mantissa << BigInt(exponent));
	}
	return makeExactRat(mantissa, 1n << BigInt(-exponent));
}

export function toExact(n: SchemeNumber): SchemeExactInt | SchemeExactRat {
	if (isExact(n)) {
		return n;
	}
	return floatToExact(n.value);
}

function asRatPair(n: SchemeExactInt | SchemeExactRat): [bigint, bigint] {
	if (n.kind === 'exact-int') {
		return [n.value, 1n];
	}
	return [n.num, n.den];
}

/**
 * R7RS 6.2.6절 전이적(transitive) 비교.
 * NaN이 포함되면 null을 반환한다.
 */
export function compareNumbers(a: SchemeNumber, b: SchemeNumber): number | null {
	if (isNanNum(a) || isNanNum(b)) {
		return null;
	}
	if (isInfiniteNum(a) || isInfiniteNum(b)) {
		const va = toJsNumber(a);
		const vb = toJsNumber(b);
		if (va === vb) {
			return 0;
		}
		return va < vb ? -1 : 1;
	}
	const ea = toExact(a);
	const eb = toExact(b);
	const [n1, d1] = asRatPair(ea);
	const [n2, d2] = asRatPair(eb);
	const left = n1 * d2;
	const right = n2 * d1;
	if (left < right) {
		return -1;
	}
	if (left > right) {
		return 1;
	}
	return 0;
}

export function numAdd(a: SchemeNumber, b: SchemeNumber): SchemeNumber {
	if (isExact(a) && isExact(b)) {
		const [n1, d1] = asRatPair(a);
		const [n2, d2] = asRatPair(b);
		return makeExactRat(n1 * d2 + n2 * d1, d1 * d2);
	}
	return makeInexactReal(toJsNumber(a) + toJsNumber(b));
}

export function numSub(a: SchemeNumber, b: SchemeNumber): SchemeNumber {
	if (isExact(a) && isExact(b)) {
		const [n1, d1] = asRatPair(a);
		const [n2, d2] = asRatPair(b);
		return makeExactRat(n1 * d2 - n2 * d1, d1 * d2);
	}
	return makeInexactReal(toJsNumber(a) - toJsNumber(b));
}

export function numNeg(a: SchemeNumber): SchemeNumber {
	if (a.kind === 'exact-int') {
		return makeExactInt(-a.value);
	}
	if (a.kind === 'exact-rat') {
		return makeExactRat(-a.num, a.den);
	}
	return makeInexactReal(-a.value);
}

export function numMul(a: SchemeNumber, b: SchemeNumber): SchemeNumber {
	if (isExact(a) && isExact(b)) {
		const [n1, d1] = asRatPair(a);
		const [n2, d2] = asRatPair(b);
		return makeExactRat(n1 * n2, d1 * d2);
	}
	return makeInexactReal(toJsNumber(a) * toJsNumber(b));
}

export function numDiv(a: SchemeNumber, b: SchemeNumber): SchemeNumber {
	if (b.kind === 'exact-int' && b.value === 0n) {
		throw new SchemeError('Division by exact zero');
	}
	if (isExact(a) && isExact(b)) {
		const [n1, d1] = asRatPair(a);
		const [n2, d2] = asRatPair(b);
		return makeExactRat(n1 * d2, d1 * n2);
	}
	return makeInexactReal(toJsNumber(a) / toJsNumber(b));
}

export function numAbs(a: SchemeNumber): SchemeNumber {
	if (a.kind === 'exact-int') {
		return makeExactInt(bigintAbs(a.value));
	}
	if (a.kind === 'exact-rat') {
		return makeExactRat(bigintAbs(a.num), a.den);
	}
	return makeInexactReal(Math.abs(a.value));
}

export function isZero(n: SchemeNumber): boolean {
	if (n.kind === 'exact-int') {
		return n.value === 0n;
	}
	if (n.kind === 'exact-rat') {
		return n.num === 0n;
	}
	return n.value === 0;
}

export function isPositive(n: SchemeNumber): boolean {
	if (n.kind === 'exact-int') {
		return n.value > 0n;
	}
	if (n.kind === 'exact-rat') {
		return n.num > 0n;
	}
	return n.value > 0;
}

export function isNegative(n: SchemeNumber): boolean {
	if (n.kind === 'exact-int') {
		return n.value < 0n;
	}
	if (n.kind === 'exact-rat') {
		return n.num < 0n;
	}
	return n.value < 0;
}

export function isOdd(n: SchemeNumber): boolean {
	if (!isInteger(n)) {
		throw new SchemeError(`odd?: expected an integer`);
	}
	if (n.kind === 'exact-int') {
		return (n.value & 1n) !== 0n;
	}
	if (n.kind === 'inexact-real') {
		return Math.abs(n.value % 2) === 1;
	}
	return false;
}

export function isEven(n: SchemeNumber): boolean {
	if (!isInteger(n)) {
		throw new SchemeError(`even?: expected an integer`);
	}
	return !isOdd(n);
}

/**
 * R7RS 6.2.6절 floor/, floor-quotient, floor-remainder
 */
export function numFloorDiv(n1: SchemeNumber, n2: SchemeNumber): [SchemeNumber, SchemeNumber] {
	if (!isInteger(n1) || !isInteger(n2)) {
		throw new SchemeError('floor/: expected integer arguments');
	}
	if (isZero(n2)) {
		throw new SchemeError('floor/: division by zero');
	}
	const exact = isExact(n1) && isExact(n2);
	const a = (toExact(n1) as SchemeExactInt).value;
	const b = (toExact(n2) as SchemeExactInt).value;

	let q = a / b;
	let r = a % b;
	// floor 나눗셈: r이 0이 아니고 r과 b의 부호가 다르면 q를 1 줄이고 r에 b를 더한다.
	if (r !== 0n && (r < 0n) !== (b < 0n)) {
		q -= 1n;
		r += b;
	}
	const sq = makeExactInt(q);
	const sr = makeExactInt(r);
	return exact ? [sq, sr] : [toInexact(sq), toInexact(sr)];
}

/**
 * R7RS 6.2.6절 truncate/, truncate-quotient, truncate-remainder
 */
export function numTruncateDiv(n1: SchemeNumber, n2: SchemeNumber): [SchemeNumber, SchemeNumber] {
	if (!isInteger(n1) || !isInteger(n2)) {
		throw new SchemeError('truncate/: expected integer arguments');
	}
	if (isZero(n2)) {
		throw new SchemeError('truncate/: division by zero');
	}
	const exact = isExact(n1) && isExact(n2);
	const a = (toExact(n1) as SchemeExactInt).value;
	const b = (toExact(n2) as SchemeExactInt).value;

	const q = a / b;
	const r = a % b;
	const sq = makeExactInt(q);
	const sr = makeExactInt(r);
	return exact ? [sq, sr] : [toInexact(sq), toInexact(sr)];
}

export function numFloor(x: SchemeNumber): SchemeNumber {
	if (x.kind === 'exact-int') {
		return x;
	}
	if (x.kind === 'exact-rat') {
		let q = x.num / x.den;
		const r = x.num % x.den;
		if (r < 0n) {
			q -= 1n;
		}
		return makeExactInt(q);
	}
	if (!Number.isFinite(x.value)) {
		return x;
	}
	return makeInexactReal(Math.floor(x.value));
}

export function numCeiling(x: SchemeNumber): SchemeNumber {
	if (x.kind === 'exact-int') {
		return x;
	}
	if (x.kind === 'exact-rat') {
		let q = x.num / x.den;
		const r = x.num % x.den;
		if (r > 0n) {
			q += 1n;
		}
		return makeExactInt(q);
	}
	if (!Number.isFinite(x.value)) {
		return x;
	}
	return makeInexactReal(Math.ceil(x.value));
}

export function numTruncate(x: SchemeNumber): SchemeNumber {
	if (x.kind === 'exact-int') {
		return x;
	}
	if (x.kind === 'exact-rat') {
		return makeExactInt(x.num / x.den);
	}
	if (!Number.isFinite(x.value)) {
		return x;
	}
	return makeInexactReal(Math.trunc(x.value));
}

/** R7RS 6.2.6절 round: 절반일 때 짝수로 반올림(round to even) */
export function numRound(x: SchemeNumber): SchemeNumber {
	if (x.kind === 'exact-int') {
		return x;
	}
	if (x.kind === 'exact-rat') {
		const q = x.num / x.den;
		const r = x.num % x.den;
		const absR2 = bigintAbs(r) * 2n;
		if (absR2 < x.den) {
			return makeExactInt(q);
		}
		if (absR2 > x.den) {
			return makeExactInt(x.num > 0n ? q + 1n : q - 1n);
		}
		// 정확히 절반: 짝수 쪽으로 반올림
		if ((q & 1n) === 0n) {
			return makeExactInt(q);
		}
		return makeExactInt(x.num > 0n ? q + 1n : q - 1n);
	}
	if (!Number.isFinite(x.value)) {
		return x;
	}
	const f = Math.floor(x.value);
	const diff = x.value - f;
	if (diff < 0.5) {
		return makeInexactReal(f);
	}
	if (diff > 0.5) {
		return makeInexactReal(f + 1);
	}
	// 정확히 0.5
	return makeInexactReal(f % 2 === 0 ? f : f + 1);
}

export function numNumerator(q: SchemeNumber): SchemeNumber {
	if (!isRational(q)) {
		throw new SchemeError('numerator: expected a rational number');
	}
	if (q.kind === 'exact-int') {
		return q;
	}
	if (q.kind === 'exact-rat') {
		return makeExactInt(q.num);
	}
	const ex = floatToExact(q.value);
	return ex.kind === 'exact-int' ? toInexact(ex) : makeInexactReal(Number(ex.num));
}

export function numDenominator(q: SchemeNumber): SchemeNumber {
	if (!isRational(q)) {
		throw new SchemeError('denominator: expected a rational number');
	}
	if (q.kind === 'exact-int') {
		return makeExactInt(1n);
	}
	if (q.kind === 'exact-rat') {
		return makeExactInt(q.den);
	}
	const ex = floatToExact(q.value);
	return ex.kind === 'exact-int' ? makeInexactReal(1.0) : makeInexactReal(Number(ex.den));
}

export function numExactIntegerSqrt(k: SchemeNumber): [SchemeExactInt, SchemeExactInt] {
	if (!isExactInteger(k) || k.value < 0n) {
		throw new SchemeError('exact-integer-sqrt: expected an exact non-negative integer');
	}
	const n = k.value;
	if (n < 2n) {
		return [makeExactInt(n), makeExactInt(0n)];
	}
	// 뉴턴법으로 정확한 정수 제곱근 계산
	let x = n;
	let y = (x + 1n) >> 1n;
	while (y < x) {
		x = y;
		y = (x + n / x) >> 1n;
	}
	return [makeExactInt(x), makeExactInt(n - x * x)];
}

export function numExpt(z1: SchemeNumber, z2: SchemeNumber): SchemeNumber {
	if (isZero(z1)) {
		if (isZero(z2)) {
			return isExact(z1) && isExact(z2) ? makeExactInt(1n) : makeInexactReal(1.0);
		}
		if (isPositive(z2)) {
			return isExact(z1) && isExact(z2) ? makeExactInt(0n) : makeInexactReal(0.0);
		}
		throw new SchemeError('expt: 0 raised to a negative power');
	}
	if (isExact(z1) && z2.kind === 'exact-int') {
		const [n, d] = asRatPair(z1);
		const exp = z2.value;
		if (exp === 0n) {
			return makeExactInt(1n);
		}
		if (exp > 0n) {
			return makeExactRat(n ** exp, d ** exp);
		}
		const posExp = -exp;
		return makeExactRat(d ** posExp, n ** posExp);
	}
	return makeInexactReal(Math.pow(toJsNumber(z1), toJsNumber(z2)));
}

export function numSqrt(z: SchemeNumber): SchemeNumber {
	if (isNegative(z)) {
		// 실수 범위 지원: 음수의 제곱근은 R7RS 6.2.4절에 따라 +nan.0 반환
		return makeInexactReal(Number.NaN);
	}
	if (z.kind === 'exact-int') {
		const [s, r] = numExactIntegerSqrt(z);
		if (r.value === 0n) {
			return s;
		}
	}
	if (z.kind === 'exact-rat') {
		const [sn, rn] = numExactIntegerSqrt(makeExactInt(z.num));
		const [sd, rd] = numExactIntegerSqrt(makeExactInt(z.den));
		if (rn.value === 0n && rd.value === 0n) {
			return makeExactRat(sn.value, sd.value);
		}
	}
	return makeInexactReal(Math.sqrt(toJsNumber(z)));
}

/**
 * R7RS 6.2.6절 rationalize: [x - |y|, x + |y|] 구간에서 가장 단순한 유리수 반환
 */
export function numRationalize(x: SchemeNumber, y: SchemeNumber): SchemeNumber {
	const exact = isExact(x) && isExact(y);
	if (isNanNum(x) || isNanNum(y)) {
		return makeInexactReal(Number.NaN);
	}
	if (isInfiniteNum(y)) {
		return isInfiniteNum(x) ? makeInexactReal(Number.NaN) : makeInexactReal(0.0);
	}
	if (isInfiniteNum(x)) {
		return x;
	}
	const ex = toExact(x);
	const ey = numAbs(toExact(y)) as SchemeExactInt | SchemeExactRat;

	const low = numSub(ex, ey) as SchemeExactInt | SchemeExactRat;
	const high = numAdd(ex, ey) as SchemeExactInt | SchemeExactRat;

	// 0이 구간 안에 포함되면 0이 가장 단순한 유리수
	if (compareNumbers(low, makeExactInt(0n))! <= 0 && compareNumbers(high, makeExactInt(0n))! >= 0) {
		return exact ? makeExactInt(0n) : makeInexactReal(0.0);
	}

	let sign = 1n;
	let lo = low;
	let hi = high;
	if (compareNumbers(hi, makeExactInt(0n))! < 0) {
		sign = -1n;
		lo = numNeg(high) as SchemeExactInt | SchemeExactRat;
		hi = numNeg(low) as SchemeExactInt | SchemeExactRat;
	}

	const [n1, d1] = asRatPair(lo);
	const [n2, d2] = asRatPair(hi);

	function simplestBetween(p1: bigint, q1: bigint, p2: bigint, q2: bigint): [bigint, bigint] {
		const a1 = p1 / q1;
		const r1 = p1 % q1;
		if (r1 === 0n) {
			return [a1, 1n];
		}
		const a2 = p2 / q2;
		if (a1 !== a2) {
			return [a1 + 1n, 1n];
		}
		const [subP, subQ] = simplestBetween(q2, p2 - a2 * q2, q1, p1 - a1 * q1);
		return [a1 * subP + subQ, subP];
	}

	const [rp, rq] = simplestBetween(n1, d1, n2, d2);
	const res = makeExactRat(sign * rp, rq);
	return exact ? res : toInexact(res);
}

function parseBigIntWithRadix(digits: string, radix: number): bigint | null {
	if (digits.length === 0) {
		return null;
	}
	const validChars = '0123456789abcdef'.slice(0, radix);
	let result = 0n;
	const bigRadix = BigInt(radix);
	for (const ch of digits.toLowerCase()) {
		const idx = validChars.indexOf(ch);
		if (idx === -1) {
			return null;
		}
		result = result * bigRadix + BigInt(idx);
	}
	return result;
}

/**
 * R7RS 6.2.5절 및 6.2.7절 숫자 리터럴 파서 (실수 범위 지원)
 */
export function parseNumber(raw: string, defaultRadix = 10): SchemeNumber | null {
	let s = raw.toLowerCase();
	if (s.length === 0) {
		return null;
	}

	let radix: number | null = null;
	let exactness: 'exact' | 'inexact' | null = null;

	// 접두사 파싱 (#b, #o, #d, #x, #e, #i 최대 2개)
	let prefixCount = 0;
	while (s.startsWith('#') && prefixCount < 2) {
		if (s.length < 2) {
			return null;
		}
		const flag = s[1];
		if (flag === 'b' || flag === 'o' || flag === 'd' || flag === 'x') {
			if (radix !== null) {
				return null;
			}
			radix = flag === 'b' ? 2 : flag === 'o' ? 8 : flag === 'd' ? 10 : 16;
		} else if (flag === 'e' || flag === 'i') {
			if (exactness !== null) {
				return null;
			}
			exactness = flag === 'e' ? 'exact' : 'inexact';
		} else {
			return null;
		}
		s = s.slice(2);
		prefixCount++;
	}

	if (s.startsWith('#') || s.length === 0) {
		return null;
	}

	const effectiveRadix = radix ?? defaultRadix;

	// 특수 실수: +inf.0, -inf.0, +nan.0, -nan.0
	if (s === '+inf.0' || s === '-inf.0' || s === '+nan.0' || s === '-nan.0') {
		if (exactness === 'exact') {
			return null;
		}
		if (s === '+inf.0') {
			return makeInexactReal(Number.POSITIVE_INFINITY);
		}
		if (s === '-inf.0') {
			return makeInexactReal(Number.NEGATIVE_INFINITY);
		}
		return makeInexactReal(Number.NaN);
	}

	// 부호 추출
	let sign = 1n;
	let signStr = '';
	if (s[0] === '+' || s[0] === '-') {
		sign = s[0] === '-' ? -1n : 1n;
		signStr = s[0];
		s = s.slice(1);
	}
	if (s.length === 0) {
		return null;
	}

	// 분수(유리수) 표기: num/den
	const slashIdx = s.indexOf('/');
	if (slashIdx !== -1) {
		if (s.indexOf('/', slashIdx + 1) !== -1) {
			return null;
		}
		const numStr = s.slice(0, slashIdx);
		const denStr = s.slice(slashIdx + 1);
		const numVal = parseBigIntWithRadix(numStr, effectiveRadix);
		const denVal = parseBigIntWithRadix(denStr, effectiveRadix);
		if (numVal === null || denVal === null || denVal === 0n) {
			return null;
		}
		const exactVal = makeExactRat(sign * numVal, denVal);
		return exactness === 'inexact' ? toInexact(exactVal) : exactVal;
	}

	// 소수점 또는 지수 표기 (10진법 전용)
	const hasDecimalOrExp = s.includes('.') || (effectiveRadix === 10 && /[esfdl]/.test(s));
	if (hasDecimalOrExp) {
		if (effectiveRadix !== 10) {
			return null;
		}
		// R7RS decimal 10 형식 검증
		const match = s.match(/^(?:(\d+)\.(\d*)|\.(\d+)|(\d+))(?:([esfdl])([+-]?\d+))?$/);
		if (!match) {
			return null;
		}
		const normalizedExp = s.replace(/[sfdl]/g, 'e');
		if (exactness === 'exact') {
			// 정확한 유리수로 직접 변환 (부동소수점 오차 방지)
			const intPart = match[1] ?? match[4] ?? '0';
			const fracPart = match[2] ?? match[3] ?? '';
			const expVal = match[6] ? BigInt(match[6]) : 0n;
			const digits = BigInt(intPart + fracPart);
			const totalExp = expVal - BigInt(fracPart.length);
			if (totalExp >= 0n) {
				return makeExactInt(sign * digits * (10n ** totalExp));
			}
			return makeExactRat(sign * digits, 10n ** (-totalExp));
		}
		const floatVal = Number(signStr + normalizedExp);
		if (Number.isNaN(floatVal)) {
			return null;
		}
		return makeInexactReal(floatVal);
	}

	// 정수 표기
	const intVal = parseBigIntWithRadix(s, effectiveRadix);
	if (intVal === null) {
		return null;
	}
	if (exactness === 'inexact') {
		const numVal = Number(intVal);
		return makeInexactReal(sign < 0n ? -numVal : numVal);
	}
	return makeExactInt(sign * intVal);
}

/**
 * R7RS 6.2.7절 number->string
 */
export function numberToString(n: SchemeNumber, radix = 10): string {
	if (radix !== 2 && radix !== 8 && radix !== 10 && radix !== 16) {
		throw new SchemeError(`number->string: invalid radix ${radix}`);
	}
	if (n.kind === 'exact-int') {
		return n.value.toString(radix);
	}
	if (n.kind === 'exact-rat') {
		return `${n.num.toString(radix)}/${n.den.toString(radix)}`;
	}
	// inexact-real
	const v = n.value;
	if (Number.isNaN(v)) {
		return '+nan.0';
	}
	if (v === Number.POSITIVE_INFINITY) {
		return '+inf.0';
	}
	if (v === Number.NEGATIVE_INFINITY) {
		return '-inf.0';
	}
	if (Object.is(v, -0)) {
		return '-0.0';
	}
	if (radix === 10) {
		const str = String(v);
		if (!str.includes('.') && !str.includes('e') && !str.includes('E')) {
			return `${str}.0`;
		}
		return str;
	}
	return v.toString(radix);
}
