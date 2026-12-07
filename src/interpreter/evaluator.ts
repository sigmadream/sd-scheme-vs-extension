import { Environment } from './environment';
import { writeValue } from './printer';
import { isEqv } from './stdlib';
import {
	arrayToList,
	EMPTY_LIST,
	EvalContext,
	isTailCall,
	isTrue,
	listToArray,
	makeApplyTailCall,
	makeBoolean,
	makeEvalTailCall,
	makePair,
	makeVector,
	SchemeClosure,
	SchemeError,
	SchemeProcedure,
	SchemeValue,
	TailCall,
	UNSPECIFIED,
	unpackSingleValue
} from './types';

// 참고: makeClosureNameHelper는 사용하지 않으므로 아래에서 직접 객체 생성

interface ParsedFormals {
	params: string[];
	restParam: string | null;
}

function parseFormals(formals: SchemeValue, syntaxName: string): ParsedFormals {
	const params: string[] = [];
	const seen = new Set<string>();

	const addParam = (sym: SchemeValue) => {
		if (sym.tag !== 'symbol') {
			throw new SchemeError(`${syntaxName}: formal parameter must be an identifier, got ${writeValue(sym)}`, 'syntax');
		}
		if (seen.has(sym.name)) {
			throw new SchemeError(`${syntaxName}: duplicate formal parameter ${sym.name}`, 'syntax');
		}
		seen.add(sym.name);
		params.push(sym.name);
	};

	if (formals.tag === 'null') {
		return { params: [], restParam: null };
	}
	if (formals.tag === 'symbol') {
		return { params: [], restParam: formals.name };
	}
	if (formals.tag === 'pair') {
		let curr: SchemeValue = formals;
		while (curr.tag === 'pair') {
			addParam(curr.car);
			curr = curr.cdr;
		}
		if (curr.tag === 'null') {
			return { params, restParam: null };
		}
		if (curr.tag === 'symbol') {
			if (seen.has(curr.name)) {
				throw new SchemeError(`${syntaxName}: duplicate formal parameter ${curr.name}`, 'syntax');
			}
			return { params, restParam: curr.name };
		}
		throw new SchemeError(`${syntaxName}: invalid formal parameter list`, 'syntax');
	}
	throw new SchemeError(`${syntaxName}: invalid formal parameter list`, 'syntax');
}

function bindFormals(env: Environment, formals: ParsedFormals, args: SchemeValue[], procName: string): void {
	if (formals.restParam === null) {
		if (args.length !== formals.params.length) {
			throw new SchemeError(`${procName}: expected ${formals.params.length} argument(s), got ${args.length}`);
		}
		for (let i = 0; i < formals.params.length; i++) {
			env.define(formals.params[i], args[i]);
		}
	} else {
		if (args.length < formals.params.length) {
			throw new SchemeError(`${procName}: expected at least ${formals.params.length} argument(s), got ${args.length}`);
		}
		for (let i = 0; i < formals.params.length; i++) {
			env.define(formals.params[i], args[i]);
		}
		env.define(formals.restParam, arrayToList(args.slice(formals.params.length), EMPTY_LIST, true));
	}
}

function isTaggedList(expr: SchemeValue, tagName: string): boolean {
	return expr.tag === 'pair' && expr.car.tag === 'symbol' && expr.car.name === tagName;
}

/**
 * 본문(<body>) 선두의 내부 정의(define, define-values, begin 중첩 포함)를 분리하여
 * R7RS 5.3.2절의 letrec* 의미론에 따라 실행한 뒤 마지막 표현식을 꼬리 호출로 반환한다.
 */
function evalBodyTail(bodyForms: SchemeValue[], env: Environment, ctx: EvalContext): TailCall {
	if (bodyForms.length === 0) {
		throw new SchemeError('Body must contain at least one expression', 'syntax');
	}

	// 선두의 begin 내 정의를 평탄화
	const flat: SchemeValue[] = [];
	const flattenDefs = (forms: SchemeValue[]): boolean => {
		let stillInDefs = true;
		for (const form of forms) {
			if (stillInDefs && isTaggedList(form, 'begin')) {
				const sub = listToArray(form, 'begin').slice(1);
				if (sub.length > 0 && (isTaggedList(sub[0], 'define') || isTaggedList(sub[0], 'define-values') || isTaggedList(sub[0], 'begin'))) {
					stillInDefs = flattenDefs(sub);
					continue;
				}
			}
			if (stillInDefs && (isTaggedList(form, 'define') || isTaggedList(form, 'define-values'))) {
				flat.push(form);
			} else {
				stillInDefs = false;
				flat.push(form);
			}
		}
		return stillInDefs;
	};
	flattenDefs(bodyForms);

	// 내부 정의가 있는지 확인
	let defEnd = 0;
	while (defEnd < flat.length && (isTaggedList(flat[defEnd], 'define') || isTaggedList(flat[defEnd], 'define-values'))) {
		defEnd++;
	}

	let execEnv = env;
	if (defEnd > 0) {
		if (defEnd === flat.length) {
			throw new SchemeError('Body must contain at least one expression after internal definitions', 'syntax');
		}
		execEnv = new Environment(env);
		// 1패스: 모든 내부 정의 변수 이름 선등록 (상호 재귀 지원)
		for (let i = 0; i < defEnd; i++) {
			const defForm = listToArray(flat[i], 'define');
			if (isTaggedList(flat[i], 'define')) {
				const target = defForm[1];
				if (target.tag === 'symbol') {
					execEnv.define(target.name, UNSPECIFIED);
				} else if (target.tag === 'pair' && target.car.tag === 'symbol') {
					execEnv.define(target.car.name, UNSPECIFIED);
				}
			} else if (isTaggedList(flat[i], 'define-values')) {
				const parsed = parseFormals(defForm[1], 'define-values');
				for (const p of parsed.params) {
					execEnv.define(p, UNSPECIFIED);
				}
				if (parsed.restParam) {
					execEnv.define(parsed.restParam, UNSPECIFIED);
				}
			}
		}
		// 2패스: 좌측에서 우측으로 평가 및 할당 (letrec* 의미론)
		for (let i = 0; i < defEnd; i++) {
			evalExpression(flat[i], execEnv, ctx);
		}
	}

	for (let i = defEnd; i < flat.length - 1; i++) {
		evalExpression(flat[i], execEnv, ctx);
	}
	return makeEvalTailCall(flat[flat.length - 1], execEnv);
}

/** R7RS 4.2.8절 준인용(quasiquote) 확장 */
function evalQuasiquote(template: SchemeValue, env: Environment, ctx: EvalContext, depth: number): SchemeValue {
	if (template.tag === 'pair') {
		if (isTaggedList(template, 'unquote')) {
			const items = listToArray(template, 'unquote');
			if (items.length !== 2) {
				throw new SchemeError('unquote: expected 1 argument', 'syntax');
			}
			if (depth === 1) {
				return unpackSingleValue(evalExpression(items[1], env, ctx));
			}
			return arrayToList([items[0], evalQuasiquote(items[1], env, ctx, depth - 1)], EMPTY_LIST, true);
		}
		if (isTaggedList(template, 'quasiquote')) {
			const items = listToArray(template, 'quasiquote');
			if (items.length !== 2) {
				throw new SchemeError('quasiquote: expected 1 argument', 'syntax');
			}
			return arrayToList([items[0], evalQuasiquote(items[1], env, ctx, depth + 1)], EMPTY_LIST, true);
		}
		if (isTaggedList(template, 'unquote-splicing')) {
			throw new SchemeError('unquote-splicing: invalid context', 'syntax');
		}

		// 리스트 / 점 쌍 요소 순회하며 unquote-splicing 처리
		const head = makePair(EMPTY_LIST, EMPTY_LIST, true);
		let tail = head;
		let curr: SchemeValue = template;
		while (curr.tag === 'pair') {
			// (a . ,b) 형태의 cdr unquote 처리
			if (curr !== template && (isTaggedList(curr, 'unquote') || isTaggedList(curr, 'quasiquote'))) {
				tail.cdr = evalQuasiquote(curr, env, ctx, depth);
				return head.cdr;
			}
			const elem = curr.car;
			if (isTaggedList(elem, 'unquote-splicing')) {
				const spliceItems = listToArray(elem, 'unquote-splicing');
				if (spliceItems.length !== 2) {
					throw new SchemeError('unquote-splicing: expected 1 argument', 'syntax');
				}
				if (depth === 1) {
					const splicedVal = unpackSingleValue(evalExpression(spliceItems[1], env, ctx));
					const splicedArr = listToArray(splicedVal, 'unquote-splicing');
					for (const item of splicedArr) {
						const node = makePair(item, EMPTY_LIST, true);
						tail.cdr = node;
						tail = node;
					}
				} else {
					const nested = arrayToList(
						[spliceItems[0], evalQuasiquote(spliceItems[1], env, ctx, depth - 1)],
						EMPTY_LIST,
						true
					);
					const node = makePair(nested, EMPTY_LIST, true);
					tail.cdr = node;
					tail = node;
				}
			} else {
				const evaluatedElem = evalQuasiquote(elem, env, ctx, depth);
				const node = makePair(evaluatedElem, EMPTY_LIST, true);
				tail.cdr = node;
				tail = node;
			}
			curr = curr.cdr;
		}
		if (curr.tag !== 'null') {
			tail.cdr = evalQuasiquote(curr, env, ctx, depth);
		}
		return head.cdr;
	}

	if (template.tag === 'vector') {
		const out: SchemeValue[] = [];
		for (const elem of template.elements) {
			if (isTaggedList(elem, 'unquote-splicing')) {
				const spliceItems = listToArray(elem, 'unquote-splicing');
				if (spliceItems.length !== 2) {
					throw new SchemeError('unquote-splicing: expected 1 argument', 'syntax');
				}
				if (depth === 1) {
					const splicedVal = unpackSingleValue(evalExpression(spliceItems[1], env, ctx));
					out.push(...listToArray(splicedVal, 'unquote-splicing'));
				} else {
					out.push(
						arrayToList(
							[spliceItems[0], evalQuasiquote(spliceItems[1], env, ctx, depth - 1)],
							EMPTY_LIST,
							true
						)
					);
				}
			} else {
				out.push(evalQuasiquote(elem, env, ctx, depth));
			}
		}
		return makeVector(out, true);
	}

	return template;
}

/**
 * R7RS 3.5절 적절한 꼬리 재귀(proper tail recursion)를 보장하는 트램펄린 평가기.
 */
export function evalExpression(initialExpr: SchemeValue, initialEnv: Environment, ctx: EvalContext): SchemeValue {
	let expr: SchemeValue = initialExpr;
	let env: Environment = initialEnv;

	while (true) {
		ctx.steps++;
		if (ctx.steps > ctx.maxSteps) {
			throw new SchemeError(`Execution step limit exceeded (${ctx.maxSteps} steps): possible infinite loop`);
		}

		// 1. 변수 참조
		if (expr.tag === 'symbol') {
			return env.lookup(expr.name);
		}

		// 2. 자기 평가 상수 (R7RS 4.1.2절)
		if (
			expr.tag === 'boolean' ||
			expr.tag === 'number' ||
			expr.tag === 'char' ||
			expr.tag === 'string' ||
			expr.tag === 'vector' ||
			expr.tag === 'bytevector' ||
			expr.tag === 'procedure' ||
			expr.tag === 'port' ||
			expr.tag === 'eof' ||
			expr.tag === 'unspecified'
		) {
			return expr;
		}

		// 3. 빈 리스트 () 직접 평가는 R7RS 4.1.3절에서 에러
		if (expr.tag === 'null') {
			throw new SchemeError("Empty list () is not a valid expression; use '() to quote it", 'syntax');
		}

		// 4. 복합 표현식 (특수 구문 또는 프로시저 호출)
		const items = listToArray(expr, 'eval');
		const head = items[0];

		if (head.tag === 'symbol') {
			switch (head.name) {
				case 'quote': {
					if (items.length !== 2) {
						throw new SchemeError('quote: expected 1 argument', 'syntax');
					}
					return items[1];
				}

				case 'quasiquote': {
					if (items.length !== 2) {
						throw new SchemeError('quasiquote: expected 1 argument', 'syntax');
					}
					return evalQuasiquote(items[1], env, ctx, 1);
				}

				case 'if': {
					if (items.length < 3 || items.length > 4) {
						throw new SchemeError('if: expected 2 or 3 arguments', 'syntax');
					}
					const condVal = unpackSingleValue(evalExpression(items[1], env, ctx));
					if (isTrue(condVal)) {
						expr = items[2];
						continue;
					}
					if (items.length === 4) {
						expr = items[3];
						continue;
					}
					return UNSPECIFIED;
				}

				case 'cond': {
					if (items.length < 2) {
						throw new SchemeError('cond: expected at least 1 clause', 'syntax');
					}
					let matched = false;
					for (let i = 1; i < items.length; i++) {
						const clause = listToArray(items[i], 'cond');
						if (clause.length === 0) {
							throw new SchemeError('cond: empty clause', 'syntax');
						}
						if (clause[0].tag === 'symbol' && clause[0].name === 'else') {
							if (i !== items.length - 1) {
								throw new SchemeError('cond: else clause must be the last clause', 'syntax');
							}
							if (clause.length < 2) {
								throw new SchemeError('cond: else clause must have at least one expression', 'syntax');
							}
							for (let j = 1; j < clause.length - 1; j++) {
								evalExpression(clause[j], env, ctx);
							}
							expr = clause[clause.length - 1];
							matched = true;
							break;
						}
						const testVal = unpackSingleValue(evalExpression(clause[0], env, ctx));
						if (isTrue(testVal)) {
							if (clause.length === 1) {
								return testVal;
							}
							if (clause.length === 3 && clause[1].tag === 'symbol' && clause[1].name === '=>') {
								const recipient = unpackSingleValue(evalExpression(clause[2], env, ctx));
								if (recipient.tag !== 'procedure') {
									throw new SchemeError('cond: => recipient must be a procedure');
								}
								const tc = makeApplyTailCall(recipient, [testVal]);
								const res = applyTailCallStep(tc, ctx);
								if (!isTailCall(res)) {
									return res;
								}
								expr = res.expr!;
								env = res.env!;
								matched = true;
								break;
							}
							for (let j = 1; j < clause.length - 1; j++) {
								evalExpression(clause[j], env, ctx);
							}
							expr = clause[clause.length - 1];
							matched = true;
							break;
						}
					}
					if (matched) {
						continue;
					}
					return UNSPECIFIED;
				}

				case 'case': {
					if (items.length < 3) {
						throw new SchemeError('case: expected key and at least 1 clause', 'syntax');
					}
					const keyVal = unpackSingleValue(evalExpression(items[1], env, ctx));
					let matched = false;
					for (let i = 2; i < items.length; i++) {
						const clause = listToArray(items[i], 'case');
						if (clause.length < 2) {
							throw new SchemeError('case: clause must have at least 2 elements', 'syntax');
						}
						const isElse = clause[0].tag === 'symbol' && clause[0].name === 'else';
						if (isElse && i !== items.length - 1) {
							throw new SchemeError('case: else clause must be the last clause', 'syntax');
						}
						let hit = isElse;
						if (!isElse) {
							const datums = listToArray(clause[0], 'case');
							hit = datums.some(d => isEqv(keyVal, d));
						}
						if (hit) {
							if (clause.length === 3 && clause[1].tag === 'symbol' && clause[1].name === '=>') {
								const recipient = unpackSingleValue(evalExpression(clause[2], env, ctx));
								if (recipient.tag !== 'procedure') {
									throw new SchemeError('case: => recipient must be a procedure');
								}
								const tc = makeApplyTailCall(recipient, [keyVal]);
								const res = applyTailCallStep(tc, ctx);
								if (!isTailCall(res)) {
									return res;
								}
								expr = res.expr!;
								env = res.env!;
								matched = true;
								break;
							}
							for (let j = 1; j < clause.length - 1; j++) {
								evalExpression(clause[j], env, ctx);
							}
							expr = clause[clause.length - 1];
							matched = true;
							break;
						}
					}
					if (matched) {
						continue;
					}
					return UNSPECIFIED;
				}

				case 'and': {
					if (items.length === 1) {
						return makeBoolean(true);
					}
					for (let i = 1; i < items.length - 1; i++) {
						const v = unpackSingleValue(evalExpression(items[i], env, ctx));
						if (!isTrue(v)) {
							return makeBoolean(false);
						}
					}
					expr = items[items.length - 1];
					continue;
				}

				case 'or': {
					if (items.length === 1) {
						return makeBoolean(false);
					}
					for (let i = 1; i < items.length - 1; i++) {
						const v = unpackSingleValue(evalExpression(items[i], env, ctx));
						if (isTrue(v)) {
							return v;
						}
					}
					expr = items[items.length - 1];
					continue;
				}

				case 'when': {
					if (items.length < 3) {
						throw new SchemeError('when: expected test and at least 1 body expression', 'syntax');
					}
					const condVal = unpackSingleValue(evalExpression(items[1], env, ctx));
					if (!isTrue(condVal)) {
						return UNSPECIFIED;
					}
					for (let i = 2; i < items.length - 1; i++) {
						evalExpression(items[i], env, ctx);
					}
					expr = items[items.length - 1];
					continue;
				}

				case 'unless': {
					if (items.length < 3) {
						throw new SchemeError('unless: expected test and at least 1 body expression', 'syntax');
					}
					const condVal = unpackSingleValue(evalExpression(items[1], env, ctx));
					if (isTrue(condVal)) {
						return UNSPECIFIED;
					}
					for (let i = 2; i < items.length - 1; i++) {
						evalExpression(items[i], env, ctx);
					}
					expr = items[items.length - 1];
					continue;
				}

				case 'begin': {
					if (items.length === 1) {
						return UNSPECIFIED;
					}
					for (let i = 1; i < items.length - 1; i++) {
						evalExpression(items[i], env, ctx);
					}
					expr = items[items.length - 1];
					continue;
				}

				case 'lambda': {
					if (items.length < 3) {
						throw new SchemeError('lambda: expected formals and body', 'syntax');
					}
					const parsed = parseFormals(items[1], 'lambda');
					const closure: SchemeClosure = {
						tag: 'procedure',
						kind: 'closure',
						params: parsed.params,
						restParam: parsed.restParam,
						body: items.slice(2),
						env
					};
					return closure;
				}

				case 'define': {
					if (items.length < 3) {
						throw new SchemeError('define: expected at least 2 arguments', 'syntax');
					}
					const target = items[1];
					if (target.tag === 'symbol') {
						if (items.length !== 3) {
							throw new SchemeError('define: variable definition expects exactly 1 value expression', 'syntax');
						}
						const val = unpackSingleValue(evalExpression(items[2], env, ctx));
						env.define(target.name, val);
						return UNSPECIFIED;
					}
					if (target.tag === 'pair') {
						if (target.car.tag !== 'symbol') {
							throw new SchemeError('define: procedure name must be an identifier', 'syntax');
						}
						const procName = target.car.name;
						const parsed = parseFormals(target.cdr, 'define');
						const closure: SchemeClosure = {
							tag: 'procedure',
							kind: 'closure',
							name: procName,
							params: parsed.params,
							restParam: parsed.restParam,
							body: items.slice(2),
							env
						};
						env.define(procName, closure);
						return UNSPECIFIED;
					}
					throw new SchemeError('define: invalid syntax', 'syntax');
				}

				case 'define-values': {
					if (items.length !== 3) {
						throw new SchemeError('define-values: expected formals and expression', 'syntax');
					}
					const parsed = parseFormals(items[1], 'define-values');
					const rawVal = evalExpression(items[2], env, ctx);
					const vals = rawVal.tag === 'values' ? rawVal.values : [rawVal];
					bindFormals(env, parsed, vals, 'define-values');
					return UNSPECIFIED;
				}

				case 'set!': {
					if (items.length !== 3) {
						throw new SchemeError('set!: expected variable and value expression', 'syntax');
					}
					if (items[1].tag !== 'symbol') {
						throw new SchemeError('set!: target must be an identifier', 'syntax');
					}
					const val = unpackSingleValue(evalExpression(items[2], env, ctx));
					env.set(items[1].name, val);
					return UNSPECIFIED;
				}

				case 'let': {
					if (items.length < 3) {
						throw new SchemeError('let: expected bindings and body', 'syntax');
					}
					// 이름 있는 let: (let tag ((var init) ...) body ...)
					if (items[1].tag === 'symbol') {
						if (items.length < 4) {
							throw new SchemeError('named let: expected name, bindings, and body', 'syntax');
						}
						const loopName = items[1].name;
						const bindingPairs = listToArray(items[2], 'let');
						const params: string[] = [];
						const initVals: SchemeValue[] = [];
						const seen = new Set<string>();
						for (const bp of bindingPairs) {
							const pairArr = listToArray(bp, 'let');
							if (pairArr.length !== 2 || pairArr[0].tag !== 'symbol') {
								throw new SchemeError('let: binding must be (identifier expr)', 'syntax');
							}
							const varName = pairArr[0].name;
							if (seen.has(varName)) {
								throw new SchemeError(`let: duplicate variable ${varName}`, 'syntax');
							}
							seen.add(varName);
							params.push(varName);
							initVals.push(unpackSingleValue(evalExpression(pairArr[1], env, ctx)));
						}
						const loopEnv = new Environment(env);
						const loopClosure: SchemeClosure = {
							tag: 'procedure',
							kind: 'closure',
							name: loopName,
							params,
							restParam: null,
							body: items.slice(3),
							env: loopEnv
						};
						loopEnv.define(loopName, loopClosure);
						const callEnv = loopEnv.extend(params, initVals);
						const tc = evalBodyTail(loopClosure.body, callEnv, ctx);
						expr = tc.expr!;
						env = tc.env!;
						continue;
					}

					// 일반 let
					const bindingPairs = listToArray(items[1], 'let');
					const names: string[] = [];
					const vals: SchemeValue[] = [];
					const seen = new Set<string>();
					for (const bp of bindingPairs) {
						const pairArr = listToArray(bp, 'let');
						if (pairArr.length !== 2 || pairArr[0].tag !== 'symbol') {
							throw new SchemeError('let: binding must be (identifier expr)', 'syntax');
						}
						const varName = pairArr[0].name;
						if (seen.has(varName)) {
							throw new SchemeError(`let: duplicate variable ${varName}`, 'syntax');
						}
						seen.add(varName);
						names.push(varName);
						vals.push(unpackSingleValue(evalExpression(pairArr[1], env, ctx)));
					}
					const nextEnv = env.extend(names, vals);
					const tc = evalBodyTail(items.slice(2), nextEnv, ctx);
					expr = tc.expr!;
					env = tc.env!;
					continue;
				}

				case 'let*': {
					if (items.length < 3) {
						throw new SchemeError('let*: expected bindings and body', 'syntax');
					}
					const bindingPairs = listToArray(items[1], 'let*');
					let currEnv = env;
					for (const bp of bindingPairs) {
						const pairArr = listToArray(bp, 'let*');
						if (pairArr.length !== 2 || pairArr[0].tag !== 'symbol') {
							throw new SchemeError('let*: binding must be (identifier expr)', 'syntax');
						}
						const val = unpackSingleValue(evalExpression(pairArr[1], currEnv, ctx));
						currEnv = currEnv.extend([pairArr[0].name], [val]);
					}
					const tc = evalBodyTail(items.slice(2), currEnv, ctx);
					expr = tc.expr!;
					env = tc.env!;
					continue;
				}

				case 'letrec':
				case 'letrec*': {
					if (items.length < 3) {
						throw new SchemeError(`${head.name}: expected bindings and body`, 'syntax');
					}
					const bindingPairs = listToArray(items[1], head.name);
					const recEnv = new Environment(env);
					const entries: Array<{ name: string; init: SchemeValue }> = [];
					const seen = new Set<string>();
					for (const bp of bindingPairs) {
						const pairArr = listToArray(bp, head.name);
						if (pairArr.length !== 2 || pairArr[0].tag !== 'symbol') {
							throw new SchemeError(`${head.name}: binding must be (identifier expr)`, 'syntax');
						}
						const varName = pairArr[0].name;
						if (seen.has(varName)) {
							throw new SchemeError(`${head.name}: duplicate variable ${varName}`, 'syntax');
						}
						seen.add(varName);
						recEnv.define(varName, UNSPECIFIED);
						entries.push({ name: varName, init: pairArr[1] });
					}
					if (head.name === 'letrec') {
						const computed = entries.map(e => unpackSingleValue(evalExpression(e.init, recEnv, ctx)));
						for (let i = 0; i < entries.length; i++) {
							recEnv.define(entries[i].name, computed[i]);
						}
					} else {
						for (const e of entries) {
							recEnv.define(e.name, unpackSingleValue(evalExpression(e.init, recEnv, ctx)));
						}
					}
					const tc = evalBodyTail(items.slice(2), recEnv, ctx);
					expr = tc.expr!;
					env = tc.env!;
					continue;
				}

				case 'let-values': {
					if (items.length < 3) {
						throw new SchemeError('let-values: expected bindings and body', 'syntax');
					}
					const bindingPairs = listToArray(items[1], 'let-values');
					const evaluated: Array<{ formals: ParsedFormals; vals: SchemeValue[] }> = [];
					for (const bp of bindingPairs) {
						const pairArr = listToArray(bp, 'let-values');
						if (pairArr.length !== 2) {
							throw new SchemeError('let-values: binding must be (formals expr)', 'syntax');
						}
						const formals = parseFormals(pairArr[0], 'let-values');
						const rawVal = evalExpression(pairArr[1], env, ctx);
						const vals = rawVal.tag === 'values' ? rawVal.values : [rawVal];
						evaluated.push({ formals, vals });
					}
					const nextEnv = new Environment(env);
					for (const entry of evaluated) {
						bindFormals(nextEnv, entry.formals, entry.vals, 'let-values');
					}
					const tc = evalBodyTail(items.slice(2), nextEnv, ctx);
					expr = tc.expr!;
					env = tc.env!;
					continue;
				}

				case 'let*-values': {
					if (items.length < 3) {
						throw new SchemeError('let*-values: expected bindings and body', 'syntax');
					}
					const bindingPairs = listToArray(items[1], 'let*-values');
					let currEnv = env;
					for (const bp of bindingPairs) {
						const pairArr = listToArray(bp, 'let*-values');
						if (pairArr.length !== 2) {
							throw new SchemeError('let*-values: binding must be (formals expr)', 'syntax');
						}
						const formals = parseFormals(pairArr[0], 'let*-values');
						const rawVal = evalExpression(pairArr[1], currEnv, ctx);
						const vals = rawVal.tag === 'values' ? rawVal.values : [rawVal];
						const nextEnv = new Environment(currEnv);
						bindFormals(nextEnv, formals, vals, 'let*-values');
						currEnv = nextEnv;
					}
					const tc = evalBodyTail(items.slice(2), currEnv, ctx);
					expr = tc.expr!;
					env = tc.env!;
					continue;
				}

				case 'do': {
					if (items.length < 3) {
						throw new SchemeError('do: expected variable clauses and test clause', 'syntax');
					}
					const varClauses = listToArray(items[1], 'do');
					const testClause = listToArray(items[2], 'do');
					if (testClause.length === 0) {
						throw new SchemeError('do: test clause cannot be empty', 'syntax');
					}
					const commands = items.slice(3);

					const varSpecs: Array<{ name: string; init: SchemeValue; step?: SchemeValue }> = [];
					const seen = new Set<string>();
					for (const vc of varClauses) {
						const arr = listToArray(vc, 'do');
						if (arr.length < 2 || arr.length > 3 || arr[0].tag !== 'symbol') {
							throw new SchemeError('do: variable spec must be (var init [step])', 'syntax');
						}
						const varName = arr[0].name;
						if (seen.has(varName)) {
							throw new SchemeError(`do: duplicate variable ${varName}`, 'syntax');
						}
						seen.add(varName);
						varSpecs.push({ name: varName, init: arr[1], step: arr[2] });
					}

					const initVals = varSpecs.map(s => unpackSingleValue(evalExpression(s.init, env, ctx)));
					let loopEnv = env.extend(
						varSpecs.map(s => s.name),
						initVals
					);

					while (true) {
						ctx.steps++;
						if (ctx.steps > ctx.maxSteps) {
							throw new SchemeError(`Execution step limit exceeded (${ctx.maxSteps} steps): possible infinite loop`);
						}
						const testVal = unpackSingleValue(evalExpression(testClause[0], loopEnv, ctx));
						if (isTrue(testVal)) {
							if (testClause.length === 1) {
								return UNSPECIFIED;
							}
							for (let j = 1; j < testClause.length - 1; j++) {
								evalExpression(testClause[j], loopEnv, ctx);
							}
							expr = testClause[testClause.length - 1];
							env = loopEnv;
							break;
						}
						for (const cmd of commands) {
							evalExpression(cmd, loopEnv, ctx);
						}
						const nextVals = varSpecs.map(s =>
							s.step !== undefined ? unpackSingleValue(evalExpression(s.step, loopEnv, ctx)) : loopEnv.lookup(s.name)
						);
						loopEnv = env.extend(
							varSpecs.map(s => s.name),
							nextVals
						);
					}
					continue;
				}
			}
		}

		// 5. 일반 프로시저 호출
		const procVal = unpackSingleValue(evalExpression(head, env, ctx));
		if (procVal.tag !== 'procedure') {
			throw new SchemeError(`Attempt to call non-procedure: ${writeValue(procVal)}`);
		}
		const argVals = items.slice(1).map(arg => unpackSingleValue(evalExpression(arg, env, ctx)));

		const stepResult = applyProcedureStep(procVal, argVals, ctx);
		if (!isTailCall(stepResult)) {
			return stepResult;
		}
		if (stepResult.kind === 'eval') {
			expr = stepResult.expr!;
			env = stepResult.env!;
			continue;
		} else {
			// apply 프로시저가 반환한 꼬리 호출
			const nextRes = applyTailCallStep(stepResult, ctx);
			if (!isTailCall(nextRes)) {
				return nextRes;
			}
			expr = nextRes.expr!;
			env = nextRes.env!;
			continue;
		}
	}
}

function applyTailCallStep(tc: TailCall, ctx: EvalContext): SchemeValue | TailCall {
	let current: SchemeValue | TailCall = tc;
	while (isTailCall(current) && current.kind === 'apply') {
		current = applyProcedureStep(current.proc!, current.args!, ctx);
	}
	return current;
}

function applyProcedureStep(proc: SchemeProcedure, args: SchemeValue[], ctx: EvalContext): SchemeValue | TailCall {
	if (proc.kind === 'primitive') {
		return proc.fn(args, ctx);
	}
	const callEnv = new Environment(proc.env);
	bindFormals(callEnv, { params: proc.params, restParam: proc.restParam }, args, proc.name ?? 'lambda');
	return evalBodyTail(proc.body, callEnv, ctx);
}

export function applyProcedure(proc: SchemeProcedure, args: SchemeValue[], ctx: EvalContext): SchemeValue {
	const step = applyProcedureStep(proc, args, ctx);
	if (!isTailCall(step)) {
		return step;
	}
	const resolved = applyTailCallStep(step, ctx);
	if (!isTailCall(resolved)) {
		return resolved;
	}
	return evalExpression(resolved.expr!, resolved.env!, ctx);
}
