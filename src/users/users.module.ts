import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { UserDoc } from './entities/user-doc.entity';
import { ProfessionalCoverage } from './entities/professional-coverage.entity';
import { UserNotificationSetting } from './entities/user-notification-setting.entity';
import { UserBlock } from './entities/user-block.entity';
import { UsersService } from './services/users.service';
import { UsersResolver } from './resolvers/users.resolver';
import { City } from '../cities/entities/city.entity';
import { Municipality } from '../municipalities/entities/municipality.entity';
import { Work } from '../works/entities/work.entity';
import { Role } from '../roles/entities/role.entity';
import { Subscription } from '../subscriptions/entities/subscription.entity';
import { Notification } from '../notifications/entities/notification.entity';
import { Message } from '../conversations/entities/message.entity';
import { UserAddress } from './entities/user-address.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      UserDoc,
      UserAddress,
      ProfessionalCoverage,
      UserNotificationSetting,
      UserBlock,
      City,
      Municipality,
      Work,
      Role,
      Subscription,
      Notification,
      Message,
    ]),
  ],
  providers: [UsersService, UsersResolver],
  exports: [TypeOrmModule, UsersService],
})
export class UsersModule {}
