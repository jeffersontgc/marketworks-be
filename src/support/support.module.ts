import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SupportTicket } from './entities/support-ticket.entity';
import { SupportFaq } from './entities/support-faq.entity';
import { User } from '../users/entities/user.entity';
import { Role } from '../roles/entities/role.entity';
import { Conversation } from '../conversations/entities/conversation.entity';
import { SupportService } from './services/support.service';
import { SupportResolver } from './resolvers/support.resolver';
import { ConversationsModule } from '../conversations/conversations.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupportTicket,
      SupportFaq,
      User,
      Role,
      Conversation,
    ]),
    // Chat de soporte (reusa sendMessage) + notificaciones in-app/push.
    ConversationsModule,
    NotificationsModule,
  ],
  providers: [SupportService, SupportResolver],
  exports: [TypeOrmModule, SupportService],
})
export class SupportModule {}
