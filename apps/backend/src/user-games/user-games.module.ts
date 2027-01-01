import { Module } from "@nestjs/common";
import { AuthModule } from "../auth";
import { CoversModule } from "../covers/covers.module";
import { GamesModule } from "../games/games.module";
import { TimesModule } from "../times/times.module";
import { TraitsModule } from "../traits/traits.module";
import { UserGamesController } from "./user-games.controller";
import { UserGamesService } from "./user-games.service";

@Module({
	imports: [AuthModule, CoversModule, GamesModule, TimesModule, TraitsModule],
	controllers: [UserGamesController],
	providers: [UserGamesService],
	exports: [UserGamesService],
})
export class UserGamesModule {}
