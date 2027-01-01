// Sets dummy env vars before any test module is imported.
// ConfigModule.forRoot({ validate }) runs at import time, so these must be set
// before Vitest loads the e2e spec files.
process.env.RAWG_API_KEY ??= "e2e-dummy-rawg-key";
process.env.CLERK_SECRET_KEY ??= "e2e-dummy-clerk-key";
process.env.CLERK_PUBLISHABLE_KEY ??= "e2e-dummy-clerk-publishable-key";
process.env.DATABASE_URL ??=
	"postgresql://postgres:postgres@localhost:5432/backlogify_test";
process.env.API_KEY ??= "e2e-test-key";
// Not ??=, and not left out: the real keys are in .env, which ConfigModule reads
// too. Tests never call the real IGDB or Steam.
process.env.IGDB_CLIENT_ID = "";
process.env.IGDB_CLIENT_SECRET = "";
process.env.STEAM_API_KEY = "";
