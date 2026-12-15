import { Global, Module } from "@nestjs/common";
import { FreeForeverController } from "./free-forever.controller";
import { FreeForeverService } from "./free-forever.service";

/** Global so PatientsService and AppointmentsService can inject it @Optional() without module-graph edits. */
@Global()
@Module({
  controllers: [FreeForeverController],
  providers: [FreeForeverService],
  exports: [FreeForeverService],
})
export class FreeForeverModule {}
