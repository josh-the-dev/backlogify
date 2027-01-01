import { Module } from "@nestjs/common";
import { AuthModule } from "../auth";
import { LibraryExportController } from "./library-export.controller";
import { LibraryExportService } from "./library-export.service";

@Module({
	imports: [AuthModule],
	controllers: [LibraryExportController],
	providers: [LibraryExportService],
})
export class LibraryExportModule {}
