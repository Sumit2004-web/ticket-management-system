import { Type } from "class-transformer";
import { IsInt, IsString, Min } from "class-validator";


export class SeatLayoutDto{
  @IsString()
  row:string;

  @IsInt()
  @Min(1)
  @Type(()=>Number)
  seatsInRow:number;
}