import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsNotEmpty, Max, Min } from "class-validator";

export class CreateBookingDto{
     @IsInt()
     @IsNotEmpty()
     @Type(()=>Number)
     eventId:number

     @IsInt()
     @IsNotEmpty()
     @Min(1)
     @Max(5)
     @Type(()=>Number)
     ticketCount:number
     
     @IsArray()
     @ArrayMinSize(1)
     @ArrayMaxSize(5)
     @IsInt({ each: true })
     @Type(() => Number)
     seatIds: number[];  // ← Array of seat IDs
}