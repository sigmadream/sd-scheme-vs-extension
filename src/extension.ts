import * as vscode from 'vscode';
import { registerLanguageFeatures } from './languageFeatures';
import {
	evaluateParsed,
	getEnvironment,
	readAllWithSource,
	resetEnvironment,
	SchemeError,
	setDisplayOutput,
	setMaxSteps,
	UNSPECIFIED,
	writeValue
} from './scheme';

interface Messages {
	readonly runStart: string;
	readonly runSelection: string;
	readonly runDone: string;
	readonly noExpressions: string;
	readonly outputCleared: string;
	readonly envReset: string;
	readonly envHeader: string;
	readonly envEmpty: string;
}

function getMessages(): Messages {
	const isKorean = vscode.env.language.toLowerCase().startsWith('ko');
	if (isKorean) {
		return {
			runStart: '--- 실행 시작 ---',
			runSelection: '--- 선택 영역 실행 ---',
			runDone: '--- 실행 완료 ---',
			noExpressions: '실행할 표현식이 없습니다.',
			outputCleared: '출력이 초기화되었습니다.',
			envReset: '--- R7RS 실행 환경이 초기화되었습니다 ---',
			envHeader: '--- 현재 환경 변수 (R7RS) ---',
			envEmpty: '정의된 변수가 없습니다.'
		};
	}
	return {
		runStart: '--- Run Started ---',
		runSelection: '--- Run Selection ---',
		runDone: '--- Run Completed ---',
		noExpressions: 'No expressions to evaluate.',
		outputCleared: 'Output cleared.',
		envReset: '--- R7RS environment has been reset ---',
		envHeader: '--- Current Environment (R7RS) ---',
		envEmpty: 'No user-defined bindings.'
	};
}

function applyConfiguration(): void {
	const config = vscode.workspace.getConfiguration('sdscheme');
	const maxSteps = config.get<number>('maxExecutionSteps', 2000000);
	setMaxSteps(maxSteps);
}

function runTextInOutput(
	text: string,
	header: string,
	output: vscode.OutputChannel,
	diagnostics: vscode.DiagnosticCollection,
	document: vscode.TextDocument,
	messages: Messages,
	lineOffset = 0
): void {
	diagnostics.delete(document.uri);
	const docDiagnostics: vscode.Diagnostic[] = [];

	let parsedList;
	try {
		parsedList = readAllWithSource(text);
	} catch (error) {
		output.show(true);
		output.appendLine(header);
		const message = error instanceof Error ? error.message : String(error);
		output.appendLine(`❌ Read Error: ${message}`);
		vscode.window.showErrorMessage(`Scheme Read Error: ${message}`);
		if (error instanceof SchemeError && error.location) {
			const line = Math.max(0, error.location.line - 1 + lineOffset);
			const col = Math.max(0, error.location.column - 1);
			const range = new vscode.Range(line, col, line, col + 1);
			docDiagnostics.push(new vscode.Diagnostic(range, message, vscode.DiagnosticSeverity.Error));
			diagnostics.set(document.uri, docDiagnostics);
		}
		output.appendLine(messages.runDone);
		return;
	}

	if (parsedList.length === 0) {
		output.appendLine(messages.noExpressions);
		return;
	}

	output.show(true);
	output.appendLine(header);

	parsedList.forEach((parsed, index) => {
		try {
			output.appendLine(`> ${parsed.raw}`);
			const result = evaluateParsed(parsed);
			if (result !== UNSPECIFIED) {
				output.appendLine(`=> ${writeValue(result)}`);
			}
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			output.appendLine(`❌ Error: ${message}`);
			vscode.window.showErrorMessage(`Scheme Error: ${message}`);
			const line = Math.max(0, parsed.location.line - 1 + lineOffset);
			const col = Math.max(0, parsed.location.column - 1);
			const range = new vscode.Range(line, col, line, col + Math.max(1, parsed.raw.split('\n')[0].length));
			docDiagnostics.push(new vscode.Diagnostic(range, message, vscode.DiagnosticSeverity.Error));
		}
		if (index < parsedList.length - 1) {
			output.appendLine('');
		}
	});

	if (docDiagnostics.length > 0) {
		diagnostics.set(document.uri, docDiagnostics);
	}

	output.appendLine(messages.runDone);
}

export function activate(context: vscode.ExtensionContext): void {
	const scheme = vscode.window.createOutputChannel('Scheme');
	const diagnostics = vscode.languages.createDiagnosticCollection('sdscheme');
	const messages = getMessages();

	applyConfiguration();

	const configDisposable = vscode.workspace.onDidChangeConfiguration(event => {
		if (event.affectsConfiguration('sdscheme')) {
			applyConfiguration();
		}
	});

	// display / write / newline 출력을 출력 채널에 연결
	setDisplayOutput((text: string) => {
		scheme.append(text);
	});

	const runDisposable = vscode.commands.registerCommand('sdscheme.run', () => {
		const editor = vscode.window.activeTextEditor;
		if (editor) {
			const config = vscode.workspace.getConfiguration('sdscheme');
			if (config.get<boolean>('resetOnRun', false)) {
				resetEnvironment();
			}
			runTextInOutput(editor.document.getText(), messages.runStart, scheme, diagnostics, editor.document, messages, 0);
		}
	});

	const runSelectionDisposable = vscode.commands.registerCommand('sdscheme.runSelection', () => {
		const editor = vscode.window.activeTextEditor;
		if (editor) {
			const selection = editor.selection;
			const isEmpty = selection.isEmpty;
			const text = isEmpty ? editor.document.getText() : editor.document.getText(selection);
			const lineOffset = isEmpty ? 0 : selection.start.line;
			runTextInOutput(text, messages.runSelection, scheme, diagnostics, editor.document, messages, lineOffset);
		}
	});

	const clearOutputDisposable = vscode.commands.registerCommand('sdscheme.clearOutput', () => {
		scheme.clear();
		scheme.appendLine(messages.outputCleared);
	});

	const resetEnvDisposable = vscode.commands.registerCommand('sdscheme.resetEnvironment', () => {
		resetEnvironment();
		diagnostics.clear();
		scheme.show(true);
		scheme.appendLine(messages.envReset);
	});

	const showEnvironmentDisposable = vscode.commands.registerCommand('sdscheme.showEnvironment', () => {
		const env = getEnvironment();
		scheme.show(true);
		scheme.appendLine(messages.envHeader);

		const entries = env.getOwnEntries().sort((a, b) => a[0].localeCompare(b[0]));
		if (entries.length === 0) {
			scheme.appendLine(messages.envEmpty);
		} else {
			for (const [key, value] of entries) {
				scheme.appendLine(`${key}: ${writeValue(value)}`);
			}
		}
		scheme.appendLine('---');
	});

	const languageFeatureDisposables = registerLanguageFeatures();

	context.subscriptions.push(
		scheme,
		diagnostics,
		configDisposable,
		runDisposable,
		runSelectionDisposable,
		clearOutputDisposable,
		resetEnvDisposable,
		showEnvironmentDisposable,
		...languageFeatureDisposables
	);
}

export function deactivate(): void {
	// 정리할 리소스는 context.subscriptions에서 해제됨
}
