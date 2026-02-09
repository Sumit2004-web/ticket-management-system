import { IsString, IsNotEmpty, IsDateString, IsInt, IsDecimal, IsEnum, Min, IsOptional, IsArray, ValidateNested } from 'class-validator';
import { EventStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { SeatLayoutDto } from './seat-layout.dto';

export class CreateEventDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsString()
  @IsNotEmpty()
  venue: string;

  @IsString()
  @IsNotEmpty()
  city: string;

  @IsDateString()
  @IsNotEmpty()
  startDateTime: string;

  @IsDateString()
  @IsNotEmpty()
  endDateTime: string;

  @IsInt()
  @Min(1)
  @Type(() => Number)
  totalSeats: number;

  @IsNotEmpty()
  @Type(() => Number)
  price: number;

  @IsEnum(EventStatus)
  @IsOptional()
  status?: EventStatus;

  @IsArray()
  @ValidateNested({each:true})
  @Type(()=>SeatLayoutDto)
  @IsOptional()
  seatLayout?:SeatLayoutDto[];
}