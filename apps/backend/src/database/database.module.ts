import {
	Global,
	Inject,
	Logger,
	Module,
	OnApplicationShutdown,
} from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export const DRIZZLE = Symbol("DRIZZLE");

@Global()
@Module({
	imports: [ConfigModule],
	providers: [
		{
			provide: DRIZZLE,
			inject: [ConfigService],
			useFactory: (configService: ConfigService) => {
				const logger = new Logger("DatabasePool");
				const pool = new Pool({
					connectionString: configService.get<string>("DATABASE_URL"),
				});
				// An idle connection the database drops is reported here, and an
				// unhandled "error" event would take the process down. The pool
				// discards the connection itself and opens another when needed.
				pool.on("error", (error) => {
					logger.error("Idle database connection lost", error.stack);
				});
				return drizzle(pool, { schema });
			},
		},
	],
	exports: [DRIZZLE],
})
export class DatabaseModule implements OnApplicationShutdown {
	constructor(
		@Inject(DRIZZLE)
		private readonly db: NodePgDatabase<typeof schema> & { $client: Pool },
	) {}

	// Runs once the HTTP server has closed, so in-flight requests keep their
	// connection until they finish
	async onApplicationShutdown() {
		await this.db.$client.end();
	}
}
