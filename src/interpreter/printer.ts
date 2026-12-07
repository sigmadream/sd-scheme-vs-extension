import { numberToString } from './numeric';
import { SchemePair, SchemeValue, SchemeVector, stringToJs } from './types';

const CHAR_CODE_TO_NAME = new Map<number, string>([
	[0x07, 'alarm'],
	[0x08, 'backspace'],
	[0x7f, 'delete'],
	[0x1b, 'escape'],
	[0x0a, 'newline'],
	[0x00, 'null'],
	[0x0d, 'return'],
	[0x20, 'space'],
	[0x09, 'tab']
]);

function escapeStringForWrite(str: string): string {
	let out = '"';
	for (const ch of str) {
		switch (ch) {
			case '\\':
				out += '\\\\';
				break;
			case '"':
				out += '\\"';
				break;
			case '\x07':
				out += '\\a';
				break;
			case '\b':
				out += '\\b';
				break;
			case '\t':
				out += '\\t';
				break;
			case '\n':
				out += '\\n';
				break;
			case '\r':
				out += '\\r';
				break;
			default:
				out += ch;
		}
	}
	return out + '"';
}

function formatSymbolForWrite(name: string): string {
	if (name.length === 0) {
		return '||';
	}
	if (/[\s()";|\\]/.test(name)) {
		const escaped = name.replace(/\\/g, '\\\\').replace(/\|/g, '\\|');
		return `|${escaped}|`;
	}
	return name;
}

function formatCharForWrite(codePoint: number): string {
	const namedChar = CHAR_CODE_TO_NAME.get(codePoint);
	if (namedChar !== undefined) {
		return `#\\${namedChar}`;
	}
	if (codePoint >= 0x21 && codePoint <= 0x7e) {
		return `#\\${String.fromCodePoint(codePoint)}`;
	}
	return `#\\x${codePoint.toString(16)}`;
}

/**
 * 순환 참조를 탐색하여 레이블이 필요한 복합 객체 집합을 반환한다.
 */
function findCycles(root: SchemeValue): Set<SchemePair | SchemeVector> {
	const cycles = new Set<SchemePair | SchemeVector>();
	const visiting = new Set<SchemePair | SchemeVector>();
	const visited = new Set<SchemePair | SchemeVector>();

	function walk(val: SchemeValue): void {
		if (val.tag !== 'pair' && val.tag !== 'vector') {
			return;
		}
		if (visiting.has(val)) {
			cycles.add(val);
			return;
		}
		if (visited.has(val)) {
			return;
		}
		visiting.add(val);
		if (val.tag === 'pair') {
			walk(val.car);
			walk(val.cdr);
		} else {
			for (const el of val.elements) {
				walk(el);
			}
		}
		visiting.delete(val);
		visited.add(val);
	}

	walk(root);
	return cycles;
}

function formatInternal(val: SchemeValue, mode: 'write' | 'display', cycles: Set<SchemePair | SchemeVector>): string {
	const assignedLabels = new Map<SchemePair | SchemeVector, number>();
	let nextLabel = 0;

	function render(v: SchemeValue): string {
		switch (v.tag) {
			case 'boolean':
				return v.value ? '#t' : '#f';
			case 'null':
				return '()';
			case 'unspecified':
				return '#<unspecified>';
			case 'eof':
				return '#<eof-object>';
			case 'symbol':
				return mode === 'write' ? formatSymbolForWrite(v.name) : v.name;
			case 'char':
				return mode === 'write' ? formatCharForWrite(v.codePoint) : String.fromCodePoint(v.codePoint);
			case 'string': {
				const jsStr = stringToJs(v);
				return mode === 'write' ? escapeStringForWrite(jsStr) : jsStr;
			}
			case 'number':
				return numberToString(v, 10);
			case 'bytevector':
				return `#u8(${Array.from(v.bytes).join(' ')})`;
			case 'procedure':
				if (v.kind === 'primitive') {
					return `#<procedure ${v.name}>`;
				}
				return v.name ? `#<procedure ${v.name}>` : '#<procedure>';
			case 'port':
				return `#<${v.portType}-${v.direction}-port${v.open ? '' : ' closed'}>`;
			case 'values':
				return v.values.map(render).join('\n');
			case 'vector': {
				if (cycles.has(v)) {
					const existing = assignedLabels.get(v);
					if (existing !== undefined) {
						return `#${existing}#`;
					}
					const label = nextLabel++;
					assignedLabels.set(v, label);
					return `#${label}=#(${v.elements.map(render).join(' ')})`;
				}
				return `#(${v.elements.map(render).join(' ')})`;
			}
			case 'pair': {
				let prefix = '';
				if (cycles.has(v)) {
					const existing = assignedLabels.get(v);
					if (existing !== undefined) {
						return `#${existing}#`;
					}
					const label = nextLabel++;
					assignedLabels.set(v, label);
					prefix = `#${label}=`;
				}
				const parts: string[] = [render(v.car)];
				let curr: SchemeValue = v.cdr;
				while (curr.tag === 'pair') {
					if (cycles.has(curr)) {
						const existing = assignedLabels.get(curr);
						if (existing !== undefined) {
							parts.push('.', `#${existing}#`);
							curr = { tag: 'null' };
							break;
						}
						const label = nextLabel++;
						assignedLabels.set(curr, label);
						parts.push('.', `#${label}=(${render(curr.car)}${renderTail(curr.cdr)})`);
						curr = { tag: 'null' };
						break;
					}
					parts.push(render(curr.car));
					curr = curr.cdr;
				}
				if (curr.tag !== 'null') {
					parts.push('.', render(curr));
				}
				return `${prefix}(${parts.join(' ')})`;
			}
		}
	}

	function renderTail(curr: SchemeValue): string {
		const parts: string[] = [];
		while (curr.tag === 'pair') {
			if (cycles.has(curr)) {
				const existing = assignedLabels.get(curr);
				if (existing !== undefined) {
					parts.push('.', `#${existing}#`);
					return parts.length > 0 ? ' ' + parts.join(' ') : '';
				}
				const label = nextLabel++;
				assignedLabels.set(curr, label);
				parts.push('.', `#${label}=(${render(curr.car)}${renderTail(curr.cdr)})`);
				return parts.length > 0 ? ' ' + parts.join(' ') : '';
			}
			parts.push(render(curr.car));
			curr = curr.cdr;
		}
		if (curr.tag !== 'null') {
			parts.push('.', render(curr));
		}
		return parts.length > 0 ? ' ' + parts.join(' ') : '';
	}

	return render(val);
}

/** R7RS 6.13.3절 write: 기계 판독 가능한 외부 표현 */
export function writeValue(val: SchemeValue): string {
	return formatInternal(val, 'write', findCycles(val));
}

/** R7RS 6.13.3절 display: 사람이 읽기 위한 출력 표현 */
export function displayValue(val: SchemeValue): string {
	return formatInternal(val, 'display', findCycles(val));
}
