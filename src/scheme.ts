import { Environment } from './interpreter/environment';
import { applyProcedure, evalExpression } from './interpreter/evaluator';
import { displayValue, writeValue } from './interpreter/printer';
import { ParsedExpression, readAllWithSource } from './interpreter/reader';
import { createR7RSBaseEnvironment } from './interpreter/stdlib';
import {
	EvalContext,
	makeConsoleOutputPort,
	makeInputStringPort,
	SchemeError,
	SchemeProcedure,
	SchemeValue,
	UNSPECIFIED
} from './interpreter/types';

export {
	displayValue,
	Environment,
	ParsedExpression,
	readAllWithSource,
	SchemeError,
	SchemeValue,
	UNSPECIFIED,
	writeValue
};

const DEFAULT_MAX_STEPS = 2_000_000;

export class SchemeInterpreter {
	private env: Environment;
	private outputHandler: (text: string) => void;
	private maxSteps: number;

	constructor(outputHandler?: (text: string) => void, maxSteps = DEFAULT_MAX_STEPS) {
		this.env = createR7RSBaseEnvironment();
		this.outputHandler = outputHandler ?? (text => process.stdout.write(text));
		this.maxSteps = maxSteps;
	}

	public setDisplayOutput(handler: (text: string) => void): void {
		this.outputHandler = handler;
	}

	public setMaxSteps(maxSteps: number): void {
		if (Number.isFinite(maxSteps) && maxSteps >= 1000) {
			this.maxSteps = Math.floor(maxSteps);
		}
	}

	public getEnvironment(): Environment {
		return this.env;
	}

	public resetEnvironment(): void {
		this.env = createR7RSBaseEnvironment();
	}

	private createContext(): EvalContext {
		const outputPort = makeConsoleOutputPort(text => this.outputHandler(text));
		const errorPort = makeConsoleOutputPort(text => this.outputHandler(text));
		const inputPort = makeInputStringPort('');
		const ctx: EvalContext = {
			outputPort,
			inputPort,
			errorPort,
			maxSteps: this.maxSteps,
			steps: 0,
			applyProc: (proc: SchemeProcedure, args: SchemeValue[]) => applyProcedure(proc, args, ctx)
		};
		return ctx;
	}

	public evaluateParsed(parsed: ParsedExpression): SchemeValue {
		const ctx = this.createContext();
		return evalExpression(parsed.expr, this.env, ctx);
	}

	public evaluate(source: string): SchemeValue {
		const expressions = readAllWithSource(source);
		let lastResult: SchemeValue = UNSPECIFIED;
		for (const parsed of expressions) {
			lastResult = this.evaluateParsed(parsed);
		}
		return lastResult;
	}
}

// 기본 싱글턴 인스턴스 (VS Code 확장 세션용)
const defaultInterpreter = new SchemeInterpreter();

export function setDisplayOutput(handler: (text: string) => void): void {
	defaultInterpreter.setDisplayOutput(handler);
}

export function setMaxSteps(maxSteps: number): void {
	defaultInterpreter.setMaxSteps(maxSteps);
}

export function getEnvironment(): Environment {
	return defaultInterpreter.getEnvironment();
}

export function resetEnvironment(): void {
	defaultInterpreter.resetEnvironment();
}

export function evaluateParsed(parsed: ParsedExpression): SchemeValue {
	return defaultInterpreter.evaluateParsed(parsed);
}

export function evaluate(source: string): SchemeValue {
	return defaultInterpreter.evaluate(source);
}

export function formatSchemeValue(value: SchemeValue): string {
	return writeValue(value);
}
