import { SchemeError, SchemeValue } from './types';

/**
 * R7RS 3.1절 정적 범위(lexical scope) 환경 프레임.
 * 각 변수는 환경 내 가변 위치(location)에 바인딩되며,
 * set!은 부모 체인을 따라 해당 변수의 위치를 직접 갱신한다.
 */
export class Environment {
	private readonly bindings = new Map<string, SchemeValue>();
	public readonly parent: Environment | null;

	constructor(parent: Environment | null = null) {
		this.parent = parent;
	}

	public define(name: string, value: SchemeValue): void {
		this.bindings.set(name, value);
	}

	public lookup(name: string): SchemeValue {
		let current: Environment | null = this;
		while (current !== null) {
			if (current.bindings.has(name)) {
				return current.bindings.get(name)!;
			}
			current = current.parent;
		}
		throw new SchemeError(`Unbound variable: ${name}`);
	}

	public set(name: string, value: SchemeValue): void {
		let current: Environment | null = this;
		while (current !== null) {
			if (current.bindings.has(name)) {
				current.bindings.set(name, value);
				return;
			}
			current = current.parent;
		}
		throw new SchemeError(`Cannot set! unbound variable: ${name}`);
	}

	public has(name: string): boolean {
		let current: Environment | null = this;
		while (current !== null) {
			if (current.bindings.has(name)) {
				return true;
			}
			current = current.parent;
		}
		return false;
	}

	public extend(names: string[], values: SchemeValue[]): Environment {
		const child = new Environment(this);
		for (let i = 0; i < names.length; i++) {
			child.define(names[i], values[i]);
		}
		return child;
	}

	public getOwnEntries(): [string, SchemeValue][] {
		return Array.from(this.bindings.entries());
	}

	public getAllEntries(): Map<string, SchemeValue> {
		const result = new Map<string, SchemeValue>();
		const chain: Environment[] = [];
		let current: Environment | null = this;
		while (current !== null) {
			chain.push(current);
			current = current.parent;
		}
		for (let i = chain.length - 1; i >= 0; i--) {
			for (const [k, v] of chain[i].bindings.entries()) {
				result.set(k, v);
			}
		}
		return result;
	}
}
