import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
 import { CreateBookingDto,/* ConfirmBookingDto*/ } from './dto';
import { BookingStatus, EventStatus } from '@prisma/client';
import { Cron, CronExpression } from '@nestjs/schedule';

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create a booking with seat selection
   */
  async createBooking(userId: number, createBookingDto: CreateBookingDto) {
    const { eventId, ticketCount, seatIds } = createBookingDto;

    // Validate seat count matches
    if (seatIds.length !== ticketCount) {
      throw new BadRequestException(
        `You must select exactly ${ticketCount} seats`,
      );
    }

    //  Check if event exists
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    if (event.status !== EventStatus.Published) {
      throw new BadRequestException('Event is not published');
    }

    if (new Date(event.startDateTime) < new Date()) {
      throw new BadRequestException('Event has already started');
    }

    //  Check if seats exist and belong to this event
    const seats = await this.prisma.seat.findMany({
      where: {
        id: { in: seatIds },
        eventId,
      },
    });

    if (seats.length !== seatIds.length) {
      throw new BadRequestException('Some seats do not exist for this event');
    }

    // Check if seats are available
    const bookedSeats = seats.filter(seat => seat.isBooked);
    if (bookedSeats.length > 0) {
      throw new BadRequestException(
        `Seats ${bookedSeats.map(s => s.seatNumber).join(', ')} are already booked`,
      );
    }

    //  Check if seats are held by someone else
    const activeHolds = await this.prisma.ticketHold.findMany({
      where: {
        eventId,
        expiresAt: { gte: new Date() },
      },
    });

    const heldSeatIds = activeHolds.flatMap(hold => hold.seatIds);
    const alreadyHeld = seatIds.filter(id => heldSeatIds.includes(id));

    if (alreadyHeld.length > 0) {
      const heldSeats = seats.filter(s => alreadyHeld.includes(s.id));
      throw new BadRequestException(
        `Seats ${heldSeats.map(s => s.seatNumber).join(', ')} are currently held by another user`,
      );
    }

    //  Check user's existing bookings
    const existingHold = await this.prisma.ticketHold.findFirst({
      where: {
        userId,
        eventId,
        expiresAt: { gte: new Date() },
      },
    });

    if (existingHold) {
      throw new BadRequestException(
        'You already have a pending booking for this event',
      );
    }

    const userBookingsCount = await this.prisma.booking.aggregate({
      where: {
        userId,
        eventId,
        status: BookingStatus.Confirmed,
      },
      _sum: { ticketCount: true },
    });

    const totalUserTickets = userBookingsCount._sum.ticketCount || 0;
    if (totalUserTickets + ticketCount > 5) {
      throw new BadRequestException(
        `Maximum 5 tickets per event. You already have ${totalUserTickets} tickets.`,
      );
    }

    //  Create booking and hold in transaction
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + 30);

    const result = await this.prisma.$transaction(async (tx) => {
      // Create ticket hold
      const ticketHold = await tx.ticketHold.create({
        data: {
          userId,
          eventId,
          ticketCount,
          seatIds,
          expiresAt,
        },
      });

      // Create pending booking
      const booking = await tx.booking.create({
        data: {
          userId,
          eventId,
          ticketCount,
          totalAmount: event.price.toNumber() * ticketCount,
          status: BookingStatus.Pending,
        },
        include: {
          event: {
            select: {
              id: true,
              title: true,
              venue: true,
              startDateTime: true,
              price: true,
            },
          },
        },
      });

      return { booking, ticketHold, seats };
    });

    return {
      ...result.booking,
      seats: result.seats.map(s => ({ id: s.id, seatNumber: s.seatNumber, row: s.row })),
      expiresAt: result.ticketHold.expiresAt,
      message: 'Booking created. Please complete payment within 30 minutes.',
    };
  }

  /**
   * Confirm booking after payment
   */
  async confirmBooking(
    userId: number,
    bookingId: string,
    // confirmBookingDto: ConfirmBookingDto,
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { event: true },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    if (booking.userId !== userId) {
      throw new ForbiddenException('This is not your booking');
    }

    if (booking.status === BookingStatus.Confirmed) {
      throw new BadRequestException('Booking is already confirmed');
    }

    if (booking.status === BookingStatus.Cancelled) {
      throw new BadRequestException('Booking has been cancelled');
    }

    // Check if hold is still valid
    const ticketHold = await this.prisma.ticketHold.findFirst({
      where: { userId, eventId: booking.eventId },
    });

    if (!ticketHold || ticketHold.expiresAt < new Date()) {
      throw new BadRequestException('Booking has expired');
    }

    // Confirm booking
    const confirmedBooking = await this.prisma.$transaction(async (tx) => {
      // Mark seats as booked and link to booking
      await tx.seat.updateMany({
        where: {
          id: { in: ticketHold.seatIds },
        },
        data: {
          isBooked: true,
          bookingId: bookingId,
        },
      });

      // Update booking status
      const updated = await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.Confirmed,
          confirmedAt: new Date(),
        },
        include: {
          event: true,
          seats: {
            select: {
              id: true,
              seatNumber: true,
              row: true,
            },
          },
        },
      });

      // Delete ticket hold
      await tx.ticketHold.delete({
        where: { id: ticketHold.id },
      });

      // Decrement available seats
      await tx.event.update({
        where: { id: booking.eventId },
        data: {
          availableSeats: { decrement: booking.ticketCount },
        },
      });

      return updated;
    });

    return {
      ...confirmedBooking,
      message: 'Booking confirmed successfully',
    };
  }

  /**
   * Cancel booking
   */
  async cancelBooking(userId: number, bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        event: true,
        seats: true,
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    if (booking.userId !== userId) {
      throw new ForbiddenException('This is not your booking');
    }

    if (booking.status === BookingStatus.Cancelled) {
      throw new BadRequestException('Booking is already cancelled');
    }

    // Cannot cancel less than 24 hours before event
    if (booking.status === BookingStatus.Confirmed) {
      const hoursUntilEvent =
        (new Date(booking.event.startDateTime).getTime() - Date.now()) /
        (1000 * 60 * 60);

      if (hoursUntilEvent < 24) {
        throw new BadRequestException(
          'Cannot cancel booking less than 24 hours before event',
        );
      }
    }

    // Cancel booking and release seats
    const cancelled = await this.prisma.$transaction(async (tx) => {
      // Release seats
      await tx.seat.updateMany({
        where: { bookingId: bookingId },
        data: {
          isBooked: false,
          bookingId: null,
        },
      });

      // Update booking
      const updated = await tx.booking.update({
        where: { id: bookingId },
        data: { status: BookingStatus.Cancelled },
      });

      // Restore available seats
      await tx.event.update({
        where: { id: booking.eventId },
        data: {
          availableSeats: { increment: booking.ticketCount },
        },
      });

      /*Delete any ticket holds*/
      await tx.ticketHold.deleteMany({
        where: { userId, eventId: booking.eventId },
      });

      return updated;
    });

    return {
      ...cancelled,
      message: 'Booking cancelled successfully',
    };
  }

  /** 
   * Get user's bookings
   */
  async getUserBookings(userId: number, page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;

    const [bookings, total] = await Promise.all([
      this.prisma.booking.findMany({
        where: { userId },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          event: {
            select: {
              id: true,
              title: true,
              venue: true,
              city: true,
              startDateTime: true,
              endDateTime: true,
            },
          },
          seats: {
            select: {
              id: true,
              seatNumber: true,
              row: true,
            },
          },
        },
      }),
      this.prisma.booking.count({ where: { userId } }),
    ]);

    return {
      data: bookings,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /*
   * Get booking by ID
   */
  async getBookingById(userId: number, bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        event: true,
        user: {
          select: {
            id: true,
            firstname: true,
            lastname: true,
            email: true,
          },
        },
        seats: {
          select: {
            id: true,
            seatNumber: true,
            row: true,
          },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    if (booking.userId !== userId) {
      throw new ForbiddenException('This is not your booking');
    }

    return booking;
  }

  /**
   * Cron job to release expired holds
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async releaseExpiredHolds() {
    const now = new Date();

    const expiredHolds = await this.prisma.ticketHold.findMany({
      where: { expiresAt: { lte: now } },
      include: { event: true },
    });

    if (expiredHolds.length === 0) {
      console.log("There is no expired holds ")
      return
    }

    console.log(`Releasing ${expiredHolds.length} expired holds...`);

    await this.prisma.$transaction(async (tx) => {
      for (const hold of expiredHolds) {
        // Cancel pending bookings
        await tx.booking.updateMany({
          where: {
            userId: hold.userId,
            eventId: hold.eventId,
            status: BookingStatus.Pending,
          },
          data: { status: BookingStatus.Cancelled },
        });

        // Delete hold
        await tx.ticketHold.delete({
          where: { id: hold.id },
        });
      }
    });

    console.log(`Released ${expiredHolds.length} expired holds`);
  }
}

