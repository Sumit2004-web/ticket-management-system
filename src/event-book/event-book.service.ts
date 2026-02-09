import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EventStatus } from '@prisma/client';
import { CreateEventDto, UpdateEventDto } from './dto';

@Injectable()
export class EventBookService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create a new event with seats (Organizer only)
   */
  async createEvent(organizerId: number, createEventDto: CreateEventDto) {
    // Validate dates
    const startDate = new Date(createEventDto.startDateTime);
    const endDate = new Date(createEventDto.endDateTime);

    if (startDate >= endDate) {
      throw new BadRequestException('End date must be after start date');
    }

    if (startDate < new Date()) {
      throw new BadRequestException('Start date cannot be in the past');
    }

    // Create event and seats in transaction
    return this.prisma.$transaction(async (tx) => {
      // Create event
      const event = await tx.event.create({
        data: {
          title: createEventDto.title,
          description: createEventDto.description,
          venue: createEventDto.venue,
          city: createEventDto.city,
          startDateTime: startDate,
          endDateTime: endDate,
          totalSeats: createEventDto.totalSeats,
          availableSeats: createEventDto.totalSeats,
          price: createEventDto.price,
          status: createEventDto.status || EventStatus.Draft,
          organizerId,
        },
      });

      // Generate seats if layout is provided
      if (createEventDto.seatLayout && createEventDto.seatLayout.length > 0) {
        const seats = [];
        
        for (const rowConfig of createEventDto.seatLayout) {
          for (let i = 1; i <= rowConfig.seatsInRow; i++) {
            seats.push({
              seatNumber: `${rowConfig.row}${i}`,
              row: rowConfig.row,
              eventId: event.id,
            });
          }
        }

        // Create all seats
        await tx.seat.createMany({
          data: seats,
        });
      } else {
        // Default layout
        const seats = [];
        const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
        const seatsPerRow = Math.ceil(createEventDto.totalSeats / rows.length);

        for (const row of rows) {
          for (let i = 1; i <= seatsPerRow; i++) {
            if (seats.length < createEventDto.totalSeats) {
              seats.push({
                seatNumber: `${row}${i}`,
                row: row,
                eventId: event.id,
              });
            }
          }
        }

        await tx.seat.createMany({
          data: seats,
        });
      }

      // Return event with seats count
      return tx.event.findUnique({
        where: { id: event.id },
        include: {
          organizer: {
            select: {
              id: true,
              firstname: true,
              lastname: true,
              email: true,
            },
          },
          _count: {
            select: {
              seats: true,
            },
          },
        },
      });
    });
  }

  /**
   * Get event seats (for seat selection UI)
   */
  async getEventSeats(eventId: number) {
    const seats = await this.prisma.seat.findMany({
      where: { eventId },
      select: {
        id: true,
        seatNumber: true,
        row: true,
        isBooked: true,
        bookingId: true,
      },
      orderBy: [
        { row: 'asc' },
        { seatNumber: 'asc' },
      ],
    });

    // Check for held seats (seats in active ticket holds)
    const activeHolds = await this.prisma.ticketHold.findMany({
      where: {
        eventId,
        expiresAt: {
          gte: new Date(),
        },
      },
      select: {
        seatIds: true,
      },
    });

    const heldSeatIds = activeHolds.flatMap(hold => hold.seatIds);

    // Mark seats as held, booked, or available
    return seats.map(seat => ({
      id: seat.id,
      seatNumber: seat.seatNumber,
      row: seat.row,
      status: seat.isBooked 
        ? 'booked' 
        : heldSeatIds.includes(seat.id) 
        ? 'held' 
        : 'available',
    }));
  }


  
  /**
   * Get all published events 
   */
  async getAllEvents(page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;

    const [events, total] = await Promise.all([
      this.prisma.event.findMany({
        where: {
          status: EventStatus.Published,
          startDateTime: {
            gte: new Date(), 
          },
        },
        skip,
        take: limit,
        orderBy: {
          startDateTime: 'asc',
        },
        include: {
          organizer: {
            select: {
              id: true,
              firstname: true,
              lastname: true,
              email: true,
            },
          },
        },
      }),
      this.prisma.event.count({
        where: {
          status: EventStatus.Published,
          startDateTime: {
            gte: new Date(),
          },
        },
      }),
    ]);

    return {
      data: events,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  //Get event by ID ( Organizer/Admin can see)
   
  async getEventById(eventId: number, userId?: number, isAdmin: boolean = false) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: {
        organizer: {
          select: {
            id: true,
            firstname: true,
            lastname: true,
            email: true,
          },
        },
        _count: {
          select: {
            bookings: true,
            ticketHolds: true,
          },
        },
      },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    // If event is not published, only organizer or admin can view
    if (event.status !== EventStatus.Published) {
      if (!isAdmin && event.organizerId !== userId) {
        throw new ForbiddenException('You do not have permission to view this event');
      }
    }

    return event;
  }

  /**
   * Get all events by organizer (Organizer only)
   */
  async getOrganizerEvents(organizerId: number, page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;

    const [events, total] = await Promise.all([
      this.prisma.event.findMany({
        where: {
          organizerId,
        },
        skip,
        take: limit,
        orderBy: {
          createdAt: 'desc',
        },
        include: {
          _count: {
            select: {
              bookings: true,
            },
          },
        },
      }),
      this.prisma.event.count({
        where: {
          organizerId,
        },
      }),
    ]);

    return {
      data: events,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Update event (Organizer only)
   */
  async updateEvent(eventId: number, organizerId: number, updateEventDto: UpdateEventDto) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    if (event.organizerId !== organizerId) {
      throw new ForbiddenException('You can only update your own events');
    }

    // Validate dates if provided
    if (updateEventDto.startDateTime || updateEventDto.endDateTime) {
      const startDate = updateEventDto.startDateTime
        ? new Date(updateEventDto.startDateTime)
        : event.startDateTime;
      const endDate = updateEventDto.endDateTime
        ? new Date(updateEventDto.endDateTime)
        : event.endDateTime;

      if (startDate >= endDate) {
        throw new BadRequestException('End date must be after start date');
      }
    }

    // Don't allow changing totalSeats if bookings exist
    if (updateEventDto.totalSeats) {
      const bookingCount = await this.prisma.booking.count({
        where: { eventId },
      });

      if (bookingCount > 0) {
        throw new BadRequestException('Cannot change total seats after bookings have been made');
      }
    }

    return this.prisma.event.update({
      where: { id: eventId },
      data: {
        ...updateEventDto,
        startDateTime: updateEventDto.startDateTime
          ? new Date(updateEventDto.startDateTime)
          : undefined,
        endDateTime: updateEventDto.endDateTime
          ? new Date(updateEventDto.endDateTime)
          : undefined,
      },
      include: {
        organizer: {
          select: {
            id: true,
            firstname: true,
            lastname: true,
            email: true,
          },
        },
      },
    });
  }

  /**
   * Publish event (Organizer only)
   */
  async publishEvent(eventId: number, organizerId: number) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    if (event.organizerId !== organizerId) {
      throw new ForbiddenException('You can only publish your own events');
    }

    if (event.status === EventStatus.Published) {
      throw new BadRequestException('Event is already published');
    }

    return this.prisma.event.update({
      where: { id: eventId },
      data: {
        status: EventStatus.Published,
      },
    });
  }

  /**
   * Cancel event (Organizer only)
   */
  async cancelEvent(eventId: number, organizerId: number) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    if (event.organizerId !== organizerId) {
      throw new ForbiddenException('You can only cancel your own events');
    }

    if (event.status === EventStatus.Cancelled) {
      throw new BadRequestException('Event is already cancelled');
    }

    return this.prisma.event.update({
      where: { id: eventId },
      data: {
        status: EventStatus.Cancelled,
      },
    });
  }

  /**
   * Delete event (Organizer only, only if no bookings)
   */
  async deleteEvent(eventId: number, organizerId: number) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: {
        _count: {
          select: {
            bookings: true,
          },
        },
      },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    if (event.organizerId !== organizerId) {
      throw new ForbiddenException('You can only delete your own events');
    }

    if (event._count.bookings > 0) {
      throw new BadRequestException('Cannot delete event with existing bookings');
    }

    await this.prisma.event.delete({
      where: { id: eventId },
    });

    return { message: 'Event deleted successfully' };
  }

  
}






