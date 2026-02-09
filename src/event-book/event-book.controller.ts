import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
  Req,
  DefaultValuePipe,
  Patch,
} from '@nestjs/common';
import { CreateEventDto, UpdateEventDto, UpdateStatusDto } from './dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

// import { CurrentUser } from '../common/decorators/current-user.decorator';
import { EventBookService } from './event-book.service';
import { Roles, RolesGuard, UserType } from '@Common';

@Controller('events')
export class EventBookController {
  constructor(private readonly eventsService: EventBookService) {}

  /**
   * POST /events     (Organizer only)
   */
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserType.Organizer)
  async createEvent(
    @Req() req:any,
    @Body() createEventDto: CreateEventDto,
  ) {
    const userId=req.user.id;
    return this.eventsService.createEvent(userId, createEventDto);
  }

  /**
   * GET /events     (Public)
   */
  @Get()
  async getAllEvents(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
  ) {
    return this.eventsService.getAllEvents(page, limit);
  }

  /**
   * GET /events/my-events (Organizer only)
   */
  @Get('my-events')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserType.Organizer)
  async getMyEvents(
    @Req() req:any,
    @Query('page', ParseIntPipe) page: number = 1,
    @Query('limit', ParseIntPipe) limit: number = 10,
  ) {
    const userId=req.user.sub;
    return this.eventsService.getOrganizerEvents(userId, page, limit);
  }

  /**
   * GET /events/:id (Public for published)
   */
  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async getEventById(
    @Param('id', ParseIntPipe) id: number,
    @Req() req:any
  ) {
    const userId=req.user.sub;
    return this.eventsService.getEventById(id, userId);
  }

  /**
 * GET /events/:id/seats
 */

@Get(':id/seats')
async getEventSeats(@Param('id', ParseIntPipe) id: number) {
  return this.eventsService.getEventSeats(id);
}

  /**
   * PUT /events/:id     (Organizer only)
   */
  @Put(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserType.Organizer)
  async updateEvent(
    @Param('id', ParseIntPipe) id: number,
    @Req() req:any,
    @Body() updateEventDto: UpdateEventDto,
  ) {
    const userId=req.user.id;
    return this.eventsService.updateEvent(id, userId , updateEventDto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard,RolesGuard)
  @Roles(UserType.Organizer)
  async publishEvents(@Param('id',ParseIntPipe) eventId:number,@Req() req:any){
     const userId=req.user.id;
     return this.eventsService.publishEvent(userId,eventId)
  }
  /**
   * POST /events/:id/publish      (Organizer only)
   */
  @Post(':id/publish')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserType.Organizer)
  @HttpCode(HttpStatus.OK)
  async publishEvent(
    @Param('id', ParseIntPipe) id: number,
    @Req() req:any
  ) {
    const userId=req.user.sub;
    return this.eventsService.publishEvent(id, userId);
  }

  /**
   
   * POST /events/:id/cancel  (Organizer only)
   */
  @Post(':id/cancel')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserType.Organizer)
  @HttpCode(HttpStatus.OK)
  async cancelEvent(
    @Param('id', ParseIntPipe) id: number,
    @Req() req:any
  ) {
    const userId=req.user.sub
    return this.eventsService.cancelEvent(id,userId);
  }

  /**
   * DELETE /events/:id(Organizer only)
   */
  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserType.Organizer)
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteEvent(
    @Param('id', ParseIntPipe) id: number,
    @Req() req:any
  ) {
    const userId=req.user.sub;
    return this.eventsService.deleteEvent(id, userId);
  }
}