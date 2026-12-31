import { DrizzleQueryError } from "drizzle-orm";
import { DatabaseError } from "pg";
import { errorStack } from "./error-stack";

describe("errorStack", () => {
	it("describes a failed query without its values", () => {
		const cause = new DatabaseError('bad value: "secret"', 0, "error");
		cause.code = "23505";
		cause.constraint = "one_pin";
		const note = "secret\n    at secret (note.ts:1:1)";

		const stack = errorStack(
			new DrizzleQueryError("update x set note = $1", [note], cause),
		);

		expect(stack).toContain("update x set note = $1");
		expect(stack).toContain("Postgres error 23505 (one_pin)");
		expect(stack).toContain("error-stack.spec.ts");
		expect(stack).not.toContain("secret");
	});

	it("says why the database couldn't be reached", () => {
		const cause = new Error("connect ECONNREFUSED");
		expect(errorStack(new DrizzleQueryError("select 1", [], cause))).toContain(
			"connect ECONNREFUSED",
		);
	});

	it("leaves other errors as they are", () => {
		const error = new Error("plain");
		expect(errorStack(error)).toBe(error.stack);
		expect(errorStack("thrown text")).toBe("thrown text");
	});
});
