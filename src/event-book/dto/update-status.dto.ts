import { EventStatus } from "@prisma/client";
import { IsEnum } from "class-validator";

export class UpdateStatusDto{

  @IsEnum(EventStatus)
  status:EventStatus
}