import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma';
import { EventBookService } from './event-book.service';
import { EventBookController } from './event-book.controller';

@Module({
  imports:[PrismaModule],
  controllers:[EventBookController],
  providers:[EventBookService]
})
export class EventBookModule {
}
