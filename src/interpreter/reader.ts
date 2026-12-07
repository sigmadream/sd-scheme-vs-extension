import { Lexer, Token } from './lexer';
import { parseNumber } from './numeric';
import {
	EMPTY_LIST,
	EOF_OBJECT,
	internSymbol,
	makeBoolean,
	makeBytevector,
	makeChar,
	makePair,
	makeString,
	makeVector,
	SchemeError,
	SchemePair,
	SchemeValue,
	SchemeVector,
	SourceLocation
} from './types';

export interface ParsedExpression {
	expr: SchemeValue;
	raw: string;
	location: SourceLocation;
}

class Parser {
	private readonly tokens: Token[];
	private readonly source: string;
	private pos = 0;
	private readonly labels = new Map<string, SchemeValue>();
	private readonly pendingRefs: Array<{ label: string; patch: (val: SchemeValue) => void; location: SourceLocation }> = [];

	constructor(tokens: Token[], source: string) {
		this.tokens = tokens;
		this.source = source;
	}

	private peek(): Token | undefined {
		return this.tokens[this.pos];
	}

	private advance(): Token {
		return this.tokens[this.pos++];
	}

	public parseAllWithSource(): ParsedExpression[] {
		const results: ParsedExpression[] = [];
		while (this.pos < this.tokens.length) {
			this.skipDatumComments();
			if (this.pos >= this.tokens.length) {
				break;
			}
			this.labels.clear();
			this.pendingRefs.length = 0;
			const startTok = this.peek()!;
			const expr = this.parseDatum();
			this.resolvePendingRefs();
			const endTok = this.tokens[this.pos - 1];
			const raw = this.source.slice(startTok.startOffset, endTok.endOffset).trim();
			results.push({ expr, raw, location: startTok.location });
		}
		return results;
	}

	public parseOne(): SchemeValue {
		this.skipDatumComments();
		if (this.pos >= this.tokens.length) {
			return EOF_OBJECT;
		}
		this.labels.clear();
		this.pendingRefs.length = 0;
		const expr = this.parseDatum();
		this.resolvePendingRefs();
		return expr;
	}

	private skipDatumComments(): void {
		while (this.peek()?.kind === 'DATUM_COMMENT') {
			const loc = this.advance().location;
			if (this.pos >= this.tokens.length) {
				throw new SchemeError('Expected a datum after #;', 'read', [], loc);
			}
			this.parseDatum();
		}
	}

	private resolvePendingRefs(): void {
		for (const ref of this.pendingRefs) {
			const target = this.labels.get(ref.label);
			if (target === undefined) {
				throw new SchemeError(`Undefined datum label: #${ref.label}#`, 'read', [], ref.location);
			}
			ref.patch(target);
		}
	}

	private parseDatum(): SchemeValue {
		this.skipDatumComments();
		if (this.pos >= this.tokens.length) {
			throw new SchemeError('Unexpected EOF while reading datum', 'read');
		}
		const tok = this.advance();
		switch (tok.kind) {
			case 'BOOLEAN':
				return makeBoolean(tok.value === '#t');
			case 'CHAR':
				return makeChar(Number(tok.value));
			case 'STRING':
				return makeString(tok.value, false);
			case 'PIPE_SYMBOL':
				return internSymbol(tok.value);
			case 'ATOM': {
				const num = parseNumber(tok.value);
				if (num !== null) {
					return num;
				}
				return internSymbol(tok.value);
			}
			case 'QUOTE':
				return makePair(internSymbol('quote'), makePair(this.parseDatum(), EMPTY_LIST, false), false);
			case 'QUASIQUOTE':
				return makePair(internSymbol('quasiquote'), makePair(this.parseDatum(), EMPTY_LIST, false), false);
			case 'UNQUOTE':
				return makePair(internSymbol('unquote'), makePair(this.parseDatum(), EMPTY_LIST, false), false);
			case 'UNQUOTE_SPLICING':
				return makePair(internSymbol('unquote-splicing'), makePair(this.parseDatum(), EMPTY_LIST, false), false);
			case 'LPAREN':
				return this.parseList(tok.location);
			case 'VECTOR_OPEN':
				return this.parseVector(tok.location);
			case 'BYTEVECTOR_OPEN':
				return this.parseBytevector(tok.location);
			case 'LABEL_DEF': {
				const label = tok.value;
				// 자기 참조 패치를 위해 자리 표시자 등록 후 실제 값으로 교체
				const placeholder = EMPTY_LIST;
				this.labels.set(label, placeholder);
				const val = this.parseDatum();
				if (val === placeholder && this.pendingRefs.some(r => r.label === label)) {
					throw new SchemeError(`Invalid self-referencing datum label: #${label}=`, 'read', [], tok.location);
				}
				this.labels.set(label, val);
				return val;
			}
			case 'LABEL_REF': {
				const existing = this.labels.get(tok.value);
				if (existing === undefined) {
					throw new SchemeError(`Undefined datum label reference: #${tok.value}#`, 'read', [], tok.location);
				}
				return existing;
			}
			case 'RPAREN':
				throw new SchemeError('Unexpected closing parenthesis )', 'read', [], tok.location);
			case 'DOT':
				throw new SchemeError('Unexpected dot . outside of list', 'read', [], tok.location);
			default:
				throw new SchemeError(`Unexpected token: ${tok.value}`, 'read', [], tok.location);
		}
	}

	private parseList(openLoc: SourceLocation): SchemeValue {
		this.skipDatumComments();
		if (this.pos >= this.tokens.length) {
			throw new SchemeError('Unterminated list: expected )', 'read', [], openLoc);
		}
		if (this.peek()!.kind === 'RPAREN') {
			this.advance();
			return EMPTY_LIST;
		}

		let head: SchemePair | null = null;
		let tail: SchemePair | null = null;

		while (true) {
			this.skipDatumComments();
			if (this.pos >= this.tokens.length) {
				throw new SchemeError('Unterminated list: expected )', 'read', [], openLoc);
			}
			const next = this.peek()!;
			if (next.kind === 'RPAREN') {
				this.advance();
				return head ?? EMPTY_LIST;
			}
			if (next.kind === 'DOT') {
				if (tail === null) {
					throw new SchemeError('Unexpected dot . at beginning of list', 'read', [], next.location);
				}
				this.advance(); // .
				this.skipDatumComments();
				const cdrTok = this.peek();
				if (cdrTok?.kind === 'LABEL_REF') {
					const refTok = this.advance();
					const targetTail = tail;
					this.pendingRefs.push({
						label: refTok.value,
						location: refTok.location,
						patch: val => {
							targetTail.cdr = val;
						}
					});
				} else {
					tail.cdr = this.parseDatum();
				}
				this.skipDatumComments();
				if (this.peek()?.kind !== 'RPAREN') {
					throw new SchemeError('Expected ) after dotted pair cdr', 'read', [], this.peek()?.location ?? openLoc);
				}
				this.advance();
				return head!;
			}

			const elemTok = this.peek()!;
			const pair = makePair(EMPTY_LIST, EMPTY_LIST, false);
			if (elemTok.kind === 'LABEL_REF') {
				const refTok = this.advance();
				this.pendingRefs.push({
					label: refTok.value,
					location: refTok.location,
					patch: val => {
						pair.car = val;
					}
				});
			} else {
				pair.car = this.parseDatum();
			}

			if (head === null) {
				head = pair;
				tail = pair;
			} else {
				tail!.cdr = pair;
				tail = pair;
			}
		}
	}

	private parseVector(openLoc: SourceLocation): SchemeVector {
		const vec = makeVector([], false);
		while (true) {
			this.skipDatumComments();
			if (this.pos >= this.tokens.length) {
				throw new SchemeError('Unterminated vector literal: expected )', 'read', [], openLoc);
			}
			if (this.peek()!.kind === 'RPAREN') {
				this.advance();
				return vec;
			}
			const idx = vec.elements.length;
			const elemTok = this.peek()!;
			if (elemTok.kind === 'LABEL_REF') {
				const refTok = this.advance();
				vec.elements.push(EMPTY_LIST);
				this.pendingRefs.push({
					label: refTok.value,
					location: refTok.location,
					patch: val => {
						vec.elements[idx] = val;
					}
				});
			} else {
				vec.elements.push(this.parseDatum());
			}
		}
	}

	private parseBytevector(openLoc: SourceLocation): SchemeValue {
		const bytes: number[] = [];
		while (true) {
			this.skipDatumComments();
			if (this.pos >= this.tokens.length) {
				throw new SchemeError('Unterminated bytevector literal: expected )', 'read', [], openLoc);
			}
			if (this.peek()!.kind === 'RPAREN') {
				this.advance();
				return makeBytevector(bytes, false);
			}
			const elemLoc = this.peek()!.location;
			const val = this.parseDatum();
			if (val.tag !== 'number' || val.kind !== 'exact-int' || val.value < 0n || val.value > 255n) {
				throw new SchemeError('Bytevector elements must be exact integers between 0 and 255', 'read', [val], elemLoc);
			}
			bytes.push(Number(val.value));
		}
	}
}

export function readAllWithSource(source: string): ParsedExpression[] {
	const tokens = new Lexer(source).tokenize();
	return new Parser(tokens, source).parseAllWithSource();
}

export function readAll(source: string): SchemeValue[] {
	return readAllWithSource(source).map(item => item.expr);
}

export function readOne(source: string): SchemeValue {
	const tokens = new Lexer(source).tokenize();
	return new Parser(tokens, source).parseOne();
}
