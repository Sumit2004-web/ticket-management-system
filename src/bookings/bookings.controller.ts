import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
  Req,
  DefaultValuePipe,
} from '@nestjs/common';
import { BookingsService } from './bookings.service';
import { JwtAuthGuard, RolesGuard, Roles, UserType } from '@Common';
import { CreateBookingDto } from './dto';

@Controller('bookings')
@UseGuards(JwtAuthGuard)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  /**
   * POST /bookings  (Hold Tickets)
   */
  @Post()
  @Roles(UserType.User, UserType.Organizer)
  async createBooking(
    @Req() req: any,
    @Body() createBookingDto: CreateBookingDto,
  ) {
    const userId = req.user.id;
    return this.bookingsService.createBooking(userId, createBookingDto);
  }

  /**
   * POST /bookings/:id/confirm
   */
  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  async confirmBooking(
    @Req() req: any,
    @Param('id') bookingId: string,
   // @Body() confirmBookingDto: ConfirmBookingDto,
  ) {
    const userId = req.user.id;
    return this.bookingsService.confirmBooking(
      userId,
      bookingId,
      // confirmBookingDto,
    );
  }

  /**
   * POST /bookings/:id/cancel
   */
  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  async cancelBooking(@Req() req: any, @Param('id') bookingId: string) {
    const userId = req.user.id;
    return this.bookingsService.cancelBooking(userId, bookingId);
  }

  /**
   * GET /bookings
   */
  @Get()
  async getUserBookings(
    @Req() req: any,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
  ) {
    const userId = req.user.id;
    return this.bookingsService.getUserBookings(userId, page, limit);
  }

  /**
   * GET /bookings/:id
   */
  @Get(':id')
  async getBookingById(@Req() req: any, @Param('id') bookingId: string) {
    const userId = req.user.id;
    return this.bookingsService.getBookingById(userId, bookingId);
  }
}