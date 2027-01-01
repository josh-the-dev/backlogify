import { Module } from "@nestjs/common";
import { CoversModule } from "../covers/covers.module";
import { GameTimesService } from "./game-times.service";

@Module({
	imports: [CoversModule],
	providers: [GameTimesService],
	exports: [GameTimesService],
})
export class TimesModule {}
