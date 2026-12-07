import * as fs from 'fs';
import * as path from 'path';
import { readAllWithSource, SchemeInterpreter, SchemeValue, UNSPECIFIED, writeValue } from './scheme';

interface ExpressionResult {
	input: string;
	output?: SchemeValue;
	error?: string;
	displayOutput?: string[];
}

interface TestResult {
	file: string;
	expressions: ExpressionResult[];
	success: boolean;
	totalExpressions: number;
	successfulExpressions: number;
	failedExpressions: number;
}

function runSchemeFile(filePath: string): TestResult {
	const fileName = path.basename(filePath);
	const fileContent = fs.readFileSync(filePath, 'utf-8');

	let displayOutputs: string[] = [];
	const interpreter = new SchemeInterpreter(text => {
		displayOutputs.push(text);
	});

	const parsedList = readAllWithSource(fileContent);
	const results: ExpressionResult[] = [];
	let successfulCount = 0;
	let failedCount = 0;

	for (const parsed of parsedList) {
		displayOutputs = [];
		try {
			const result = interpreter.evaluateParsed(parsed);
			const expressionResult: ExpressionResult = {
				input: parsed.raw,
				output: result !== UNSPECIFIED ? result : undefined
			};
			if (displayOutputs.length > 0) {
				expressionResult.displayOutput = [...displayOutputs];
			}
			results.push(expressionResult);
			successfulCount++;
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			results.push({
				input: parsed.raw,
				error: message
			});
			failedCount++;
		}
	}

	return {
		file: fileName,
		expressions: results,
		success: failedCount === 0,
		totalExpressions: parsedList.length,
		successfulExpressions: successfulCount,
		failedExpressions: failedCount
	};
}

function printTestResult(result: TestResult): void {
	console.log(`\n${'='.repeat(60)}`);
	console.log(`파일: ${result.file}`);
	console.log(`${'='.repeat(60)}`);
	console.log(`총 표현식: ${result.totalExpressions}`);
	console.log(`성공: ${result.successfulExpressions}`);
	console.log(`실패: ${result.failedExpressions}`);
	console.log(result.failedExpressions > 0 ? `\n❌ 상태: 실패` : `\n✅ 상태: 성공`);

	if (result.failedExpressions > 0) {
		console.log(`\n실패한 표현식:`);
		result.expressions.forEach((expr, index) => {
			if (expr.error) {
				console.log(`  ${index + 1}. ${expr.input.substring(0, 60)}${expr.input.length > 60 ? '...' : ''}`);
				console.log(`     에러: ${expr.error}`);
			}
		});
	}
}

function saveTestResultToFile(result: TestResult, resultsDir: string): void {
	const logFilePath = path.join(resultsDir, `${result.file}.log`);
	let logContent = `============================================================\n`;
	logContent += `테스트 결과: ${result.file}\n`;
	logContent += `============================================================\n`;
	logContent += `실행 시간: ${new Date().toLocaleString('ko-KR')}\n`;
	logContent += `총 표현식: ${result.totalExpressions}\n`;
	logContent += `성공: ${result.successfulExpressions}\n`;
	logContent += `실패: ${result.failedExpressions}\n`;
	logContent += `상태: ${result.success ? '✅ 성공' : '❌ 실패'}\n`;
	logContent += `============================================================\n\n`;

	result.expressions.forEach((expr, index) => {
		logContent += `[${index + 1}/${result.totalExpressions}] ${expr.input}\n`;
		if (expr.error) {
			logContent += `❌ Error: ${expr.error}\n`;
		} else {
			if (expr.output !== undefined) {
				logContent += `=> ${writeValue(expr.output)}\n`;
			}
			if (expr.displayOutput && expr.displayOutput.length > 0) {
				logContent += `[display] ${expr.displayOutput.join('')}\n`;
			}
		}
		logContent += `\n`;
	});

	fs.writeFileSync(logFilePath, logContent, 'utf-8');
}

function ensureResultsDirectory(): string {
	const resultsDir = path.join(process.cwd(), 'test-results');
	if (!fs.existsSync(resultsDir)) {
		fs.mkdirSync(resultsDir, { recursive: true });
	}
	return resultsDir;
}

function runAllExamples(): void {
	const examplesDir = path.join(process.cwd(), 'examples');
	const resultsDir = ensureResultsDirectory();

	if (!fs.existsSync(examplesDir)) {
		console.error(`❌ examples 폴더를 찾을 수 없습니다: ${examplesDir}`);
		process.exit(1);
	}

	const files = fs
		.readdirSync(examplesDir)
		.filter(file => file.endsWith('.scheme'))
		.sort()
		.map(file => path.join(examplesDir, file));

	console.log(`\n📋 ${files.length}개의 예제 파일을 테스트합니다...\n`);

	let totalSuccess = 0;
	let totalFailed = 0;

	for (const file of files) {
		const result = runSchemeFile(file);
		printTestResult(result);
		saveTestResultToFile(result, resultsDir);
		if (result.success) {
			totalSuccess++;
		} else {
			totalFailed++;
		}
	}

	console.log(`\n${'='.repeat(60)}`);
	console.log(`전체 요약`);
	console.log(`${'='.repeat(60)}`);
	console.log(`총 파일: ${files.length}`);
	console.log(`성공: ${totalSuccess}`);
	console.log(`실패: ${totalFailed}`);
	console.log(`${'='.repeat(60)}\n`);

	if (totalFailed > 0) {
		process.exit(1);
	}
}

function runSingleFile(fileName: string): void {
	const examplesDir = path.join(process.cwd(), 'examples');
	const filePath = path.join(examplesDir, fileName);

	if (!fs.existsSync(filePath)) {
		console.error(`❌ 파일을 찾을 수 없습니다: ${filePath}`);
		process.exit(1);
	}

	const resultsDir = ensureResultsDirectory();
	const result = runSchemeFile(filePath);
	printTestResult(result);
	saveTestResultToFile(result, resultsDir);
	if (!result.success) {
		process.exit(1);
	}
}

function main(): void {
	const args = process.argv.slice(2);
	if (args.length === 0) {
		runAllExamples();
	} else if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) {
		console.log('사용법:');
		console.log('  npm run test:examples        - 모든 예제 파일 실행');
		console.log('  npm run test:file <파일명>   - 특정 파일만 실행');
	} else {
		const fileName = args[0];
		if (!fileName.endsWith('.scheme')) {
			console.error(`❌ .scheme 파일만 실행할 수 있습니다: ${fileName}`);
			process.exit(1);
		}
		runSingleFile(fileName);
	}
}

main();
