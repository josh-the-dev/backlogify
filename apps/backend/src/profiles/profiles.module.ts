import { Module } from "@nestjs/common";
import { AuthModule } from "../auth";
import { CoversModule } from "../covers/covers.module";
import { ProfilesController } from "./profiles.controller";
import { ProfilesService } from "./profiles.service";
import { YearReviewsService } from "./year-reviews.service";

@Module({
	imports: [AuthModule, CoversModule],
	controllers: [ProfilesController],
	providers: [ProfilesService, YearReviewsService],
})
export class ProfilesModule {}
