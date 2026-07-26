import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Conversation } from './entities/conversation.entity';
import { Message } from './entities/message.entity';
import { MessageFile } from './entities/message-file.entity';
import { ConversationsService } from './services/conversations.service';
import { ConversationsResolver } from './resolvers/conversations.resolver';
import { ConversationsGateway } from './gateways/conversations.gateway';
import { BookingClosureListener } from './listeners/booking-closure.listener';
import { UsersModule } from '../users/users.module';
import { BookingsModule } from '../bookings/bookings.module';
import { ServicesModule } from '../services/services.module';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Conversation, Message, MessageFile]),
    UsersModule,
    BookingsModule,
    ServicesModule,
    AuthModule,
    // Notificaciones in-app + push (mensajes nuevos / ofertas).
    NotificationsModule,
  ],
  providers: [
    ConversationsService,
    ConversationsResolver,
    ConversationsGateway,
    BookingClosureListener,
  ],
  exports: [TypeOrmModule, ConversationsService],
})
export class ConversationsModule {}
