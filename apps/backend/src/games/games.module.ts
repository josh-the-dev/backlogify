import { CacheModule } from "@nestjs/cache-manager";
import { Module } from "@nestjs/common";
import { RawgModule } from "../rawg/rawg.module";
import { GamesController } from "./games.controller";
import { GamesService } from "./games.service";

@Module({
	// In memory, capped at 5,000 entries by default
	imports: [CacheModule.register(), RawgModule],
	controllers: [GamesController],
	providers: [GamesService],
})
export class GamesModule {}
