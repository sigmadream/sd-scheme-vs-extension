import { SchemeError, SourceLocation } from './types';

export type TokenKind =
	| 'LPAREN'
	| 'RPAREN'
	| 'VECTOR_OPEN'
	| 'BYTEVECTOR_OPEN'
	| 'DOT'
	| 'QUOTE'
	| 'QUASIQUOTE'
	| 'UNQUOTE'
	| 'UNQUOTE_SPLICING'
	| 'DATUM_COMMENT'
	| 'LABEL_DEF'
	| 'LABEL_REF'
	| 'BOOLEAN'
	| 'CHAR'
	| 'STRING'
	| 'ATOM'
	| 'PIPE_SYMBOL';

export interface Token {
	kind: TokenKind;
	value: string;
	location: SourceLocation;
	startOffset: number;
	endOffset: number;
}

const CHAR_NAMES: Record<string, number> = {
	alarm: 0x07,
	backspace: 0x08,
	delete: 0x7f,
	escape: 0x1b,
	newline: 0x0a,
	null: 0x00,
	return: 0x0d,
	space: 0x20,
	tab: 0x09
};

function isDelimiter(ch: string | undefined): boolean {
	if (ch === undefined) {
		return true;
	}
	return (
		ch === ' ' ||
		ch === '\t' ||
		ch === '\n' ||
		ch === '\r' ||
		ch === '\f' ||
		ch === '\v' ||
		ch === '(' ||
		ch === ')' ||
		ch === '"' ||
		ch === ';' ||
		ch === '|'
	);
}

function isWhitespace(ch: string): boolean {
	return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f' || ch === '\v';
}

function isHexDigit(ch: string): boolean {
	return /^[0-9a-fA-F]$/.test(ch);
}

export class Lexer {
	private readonly input: string;
	private pos = 0;
	private line = 1;
	private column = 1;
	private foldCase = false;

	constructor(input: string) {
		this.input = input;
	}

	private peek(offset = 0): string | undefined {
		return this.input[this.pos + offset];
	}

	private advance(): string {
		const ch = this.input[this.pos++];
		if (ch === '\n') {
			this.line++;
			this.column = 1;
		} else {
			this.column++;
		}
		return ch;
	}

	private currentLocation(): SourceLocation {
		return { line: this.line, column: this.column };
	}

	public tokenize(): Token[] {
		const tokens: Token[] = [];
		while (this.pos < this.input.length) {
			this.skipAtmosphere();
			if (this.pos >= this.input.length) {
				break;
			}
			const tok = this.nextToken();
			if (tok !== null) {
				tokens.push(tok);
			}
		}
		return tokens;
	}

	private skipAtmosphere(): void {
		while (this.pos < this.input.length) {
			const ch = this.peek()!;
			if (isWhitespace(ch)) {
				this.advance();
				continue;
			}
			// 줄 주석 (;)
			if (ch === ';') {
				while (this.pos < this.input.length && this.peek() !== '\n' && this.peek() !== '\r') {
					this.advance();
				}
				continue;
			}
			// 중첩 블록 주석 (#| ... |#)
			if (ch === '#' && this.peek(1) === '|') {
				this.skipBlockComment();
				continue;
			}
			// 대소문자 폴딩 지시자 (#!fold-case / #!no-fold-case)
			if (ch === '#' && this.peek(1) === '!') {
				if (this.tryReadDirective()) {
					continue;
				}
			}
			break;
		}
	}

	private skipBlockComment(): void {
		const startLoc = this.currentLocation();
		this.advance(); // #
		this.advance(); // |
		let depth = 1;
		while (this.pos < this.input.length && depth > 0) {
			if (this.peek() === '#' && this.peek(1) === '|') {
				this.advance();
				this.advance();
				depth++;
			} else if (this.peek() === '|' && this.peek(1) === '#') {
				this.advance();
				this.advance();
				depth--;
			} else {
				this.advance();
			}
		}
		if (depth > 0) {
			throw new SchemeError('Unterminated block comment #| ... |#', 'read', [], startLoc);
		}
	}

	private tryReadDirective(): boolean {
		const rest = this.input.slice(this.pos);
		if (rest.startsWith('#!fold-case') && isDelimiter(rest[11])) {
			for (let i = 0; i < 11; i++) {
				this.advance();
			}
			this.foldCase = true;
			return true;
		}
		if (rest.startsWith('#!no-fold-case') && isDelimiter(rest[14])) {
			for (let i = 0; i < 14; i++) {
				this.advance();
			}
			this.foldCase = false;
			return true;
		}
		return false;
	}

	private nextToken(): Token | null {
		const startOffset = this.pos;
		const location = this.currentLocation();
		const ch = this.peek()!;

		if (ch === '(') {
			this.advance();
			return { kind: 'LPAREN', value: '(', location, startOffset, endOffset: this.pos };
		}
		if (ch === ')') {
			this.advance();
			return { kind: 'RPAREN', value: ')', location, startOffset, endOffset: this.pos };
		}
		if (ch === "'") {
			this.advance();
			return { kind: 'QUOTE', value: "'", location, startOffset, endOffset: this.pos };
		}
		if (ch === '`') {
			this.advance();
			return { kind: 'QUASIQUOTE', value: '`', location, startOffset, endOffset: this.pos };
		}
		if (ch === ',') {
			this.advance();
			if (this.peek() === '@') {
				this.advance();
				return { kind: 'UNQUOTE_SPLICING', value: ',@', location, startOffset, endOffset: this.pos };
			}
			return { kind: 'UNQUOTE', value: ',', location, startOffset, endOffset: this.pos };
		}
		if (ch === '"') {
			return this.readString(startOffset, location);
		}
		if (ch === '|') {
			return this.readPipeSymbol(startOffset, location);
		}
		if (ch === '#') {
			return this.readHashToken(startOffset, location);
		}

		// 일반 토큰 (식별자, 숫자, 점)
		let text = '';
		while (this.pos < this.input.length && !isDelimiter(this.peek())) {
			text += this.advance();
		}
		const endOffset = this.pos;
		if (text === '.') {
			return { kind: 'DOT', value: '.', location, startOffset, endOffset };
		}
		const finalText = this.foldCase ? text.toLowerCase() : text;
		return { kind: 'ATOM', value: finalText, location, startOffset, endOffset };
	}

	private readHashToken(startOffset: number, location: SourceLocation): Token {
		const next = this.peek(1);
		if (next === undefined) {
			throw new SchemeError('Unexpected # at end of input', 'read', [], location);
		}
		// 데이텀 주석 #;
		if (next === ';') {
			this.advance();
			this.advance();
			return { kind: 'DATUM_COMMENT', value: '#;', location, startOffset, endOffset: this.pos };
		}
		// 벡터 #(
		if (next === '(') {
			this.advance();
			this.advance();
			return { kind: 'VECTOR_OPEN', value: '#(', location, startOffset, endOffset: this.pos };
		}
		// 바이트벡터 #u8(
		if (this.input.slice(this.pos, this.pos + 4).toLowerCase() === '#u8(') {
			for (let i = 0; i < 4; i++) {
				this.advance();
			}
			return { kind: 'BYTEVECTOR_OPEN', value: '#u8(', location, startOffset, endOffset: this.pos };
		}
		// 문자 리터럴 #\...
		if (next === '\\') {
			return this.readChar(startOffset, location);
		}
		// 데이텀 레이블 #n= 또는 #n#
		if (next >= '0' && next <= '9') {
			this.advance(); // #
			let digits = '';
			while (this.pos < this.input.length && this.peek()! >= '0' && this.peek()! <= '9') {
				digits += this.advance();
			}
			const term = this.peek();
			if (term === '=') {
				this.advance();
				return { kind: 'LABEL_DEF', value: digits, location, startOffset, endOffset: this.pos };
			}
			if (term === '#') {
				this.advance();
				return { kind: 'LABEL_REF', value: digits, location, startOffset, endOffset: this.pos };
			}
			throw new SchemeError(`Invalid datum label syntax: #${digits}`, 'read', [], location);
		}

		// 불리언 (#t, #f, #true, #false) 또는 숫자 접두사 (#b, #o, #d, #x, #e, #i)
		let text = '';
		while (this.pos < this.input.length && !isDelimiter(this.peek())) {
			text += this.advance();
		}
		const endOffset = this.pos;
		const lower = text.toLowerCase();
		if (lower === '#t' || lower === '#true') {
			return { kind: 'BOOLEAN', value: '#t', location, startOffset, endOffset };
		}
		if (lower === '#f' || lower === '#false') {
			return { kind: 'BOOLEAN', value: '#f', location, startOffset, endOffset };
		}
		if (/^#[bodxei]/i.test(text)) {
			return { kind: 'ATOM', value: text, location, startOffset, endOffset };
		}
		throw new SchemeError(`Unknown # syntax: ${text}`, 'read', [], location);
	}

	private readChar(startOffset: number, location: SourceLocation): Token {
		this.advance(); // #
		this.advance(); // \
		if (this.pos >= this.input.length) {
			throw new SchemeError('Unexpected EOF in character literal', 'read', [], location);
		}
		const first = this.advance();
		// 구분자이거나 다음 문자가 구분자이면 단일 문자 리터럴
		if (isDelimiter(first) || isDelimiter(this.peek())) {
			const cp = first.codePointAt(0)!;
			return { kind: 'CHAR', value: String(cp), location, startOffset, endOffset: this.pos };
		}
		// 문자 이름 또는 #\x<hex>
		let rest = first;
		while (this.pos < this.input.length && !isDelimiter(this.peek())) {
			rest += this.advance();
		}
		const endOffset = this.pos;
		if ((rest[0] === 'x' || rest[0] === 'X') && rest.length > 1) {
			const hex = rest.slice(1);
			if (!/^[0-9a-fA-F]+$/.test(hex)) {
				throw new SchemeError(`Invalid hex character literal: #\\${rest}`, 'read', [], location);
			}
			const cp = parseInt(hex, 16);
			return { kind: 'CHAR', value: String(cp), location, startOffset, endOffset };
		}
		const lookupName = this.foldCase ? rest.toLowerCase() : rest;
		if (lookupName in CHAR_NAMES) {
			return { kind: 'CHAR', value: String(CHAR_NAMES[lookupName]), location, startOffset, endOffset };
		}
		throw new SchemeError(`Unknown character name: #\\${rest}`, 'read', [], location);
	}

	private readEscapeSequence(location: SourceLocation): string {
		if (this.pos >= this.input.length) {
			throw new SchemeError('Unexpected EOF in escape sequence', 'read', [], location);
		}
		const esc = this.advance();
		switch (esc) {
			case 'a':
				return '\x07';
			case 'b':
				return '\b';
			case 't':
				return '\t';
			case 'n':
				return '\n';
			case 'r':
				return '\r';
			case '"':
				return '"';
			case '\\':
				return '\\';
			case '|':
				return '|';
			case 'x': {
				let hex = '';
				while (this.pos < this.input.length && isHexDigit(this.peek()!)) {
					hex += this.advance();
				}
				if (hex.length === 0 || this.peek() !== ';') {
					throw new SchemeError('Invalid inline hex escape sequence', 'read', [], location);
				}
				this.advance(); // ;
				const cp = parseInt(hex, 16);
				if (cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
					throw new SchemeError(`Invalid Unicode scalar value: \\x${hex};`, 'read', [], location);
				}
				return String.fromCodePoint(cp);
			}
			case ' ':
			case '\t':
			case '\n':
			case '\r': {
				// R7RS 6.7절: \<intraline whitespace>*<line ending><intraline whitespace>* -> 빈 문자열
				let sawNewline = esc === '\n' || esc === '\r';
				if (esc === '\r' && this.peek() === '\n') {
					this.advance();
				}
				if (!sawNewline) {
					while (this.pos < this.input.length && (this.peek() === ' ' || this.peek() === '\t')) {
						this.advance();
					}
					if (this.peek() === '\r') {
						this.advance();
						if (this.peek() === '\n') {
							this.advance();
						}
						sawNewline = true;
					} else if (this.peek() === '\n') {
						this.advance();
						sawNewline = true;
					}
				}
				if (!sawNewline) {
					throw new SchemeError('Invalid line continuation escape in string', 'read', [], location);
				}
				while (this.pos < this.input.length && (this.peek() === ' ' || this.peek() === '\t')) {
					this.advance();
				}
				return '';
			}
			default:
				return esc;
		}
	}

	private readString(startOffset: number, location: SourceLocation): Token {
		this.advance(); // 여는 "
		let result = '';
		while (this.pos < this.input.length) {
			const ch = this.advance();
			if (ch === '"') {
				return { kind: 'STRING', value: result, location, startOffset, endOffset: this.pos };
			}
			if (ch === '\\') {
				result += this.readEscapeSequence(location);
			} else if (ch === '\r') {
				if (this.peek() === '\n') {
					this.advance();
				}
				result += '\n';
			} else {
				result += ch;
			}
		}
		throw new SchemeError('Unterminated string literal', 'read', [], location);
	}

	private readPipeSymbol(startOffset: number, location: SourceLocation): Token {
		this.advance(); // 여는 |
		let result = '';
		while (this.pos < this.input.length) {
			const ch = this.advance();
			if (ch === '|') {
				return { kind: 'PIPE_SYMBOL', value: result, location, startOffset, endOffset: this.pos };
			}
			if (ch === '\\') {
				result += this.readEscapeSequence(location);
			} else {
				result += ch;
			}
		}
		throw new SchemeError('Unterminated vertical-bar symbol literal', 'read', [], location);
	}
}
