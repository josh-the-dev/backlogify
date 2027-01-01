// Finds browser tests that only passed on a retry. Playwright calls the run a
// success, so without this nobody would know.
import { readFileSync } from "node:fs";
import { stripVTControlCharacters } from "node:util";

const specsIn = (suite) => [
	...(suite.specs ?? []),
	...(suite.suites ?? []).flatMap(specsIn),
];

/** From Playwright's JSON report: each test, and why it first failed. */
export function findRetriedTests(reportFile) {
	const report = JSON.parse(readFileSync(reportFile, "utf8"));
	return specsIn(report).flatMap(({ title, file, line, tests }) =>
		tests
			.filter(({ status }) => status === "flaky")
			.map(({ results }) => ({
				test: `${file}:${line} ${title}`,
				error: stripVTControlCharacters(
					results.find(({ error }) => error)?.error.message ?? "no error",
				),
			})),
	);
}

// What GitHub needs escaped in a message
const escaped = (text) =>
	text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");

/** A warning on the run's page in GitHub, and plain text anywhere else. */
export function describeRetriedTest({ test, error }, onGitHub) {
	return onGitHub
		? `::warning title=Passed only on a retry::${escaped(`${test}\n${error}`)}`
		: `RETRIED  ${test}\n${error}`;
}
