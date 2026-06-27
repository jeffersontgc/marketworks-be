import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Subscription } from '../entities/subscription.entity';
import { SubscriptionInvoice } from '../entities/subscription-invoice.entity';
import { User } from '../../users/entities/user.entity';
import { CreateSubscriptionInput } from '../dto/create-subscription.input';
import { UpdateSubscriptionInput } from '../dto/update-subscription.input';
import { FetchSubscriptionsArgs } from '../dto/fetch-subscriptions.args';
import { SuccessResponse } from '../../../utils/models/success';

@Injectable()
export class SubscriptionsService {
  constructor(
    @InjectRepository(Subscription)
    private readonly subRepo: Repository<Subscription>,
    @InjectRepository(SubscriptionInvoice)
    private readonly invoiceRepo: Repository<SubscriptionInvoice>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async findAll(args: FetchSubscriptionsArgs) {
    const { page, take, status } = args;
    const skip = (page - 1) * take;

    const where: any = {};
    if (status) {
      where.status = status;
    }

    const [data, total] = await this.subRepo.findAndCount({
      where,
      relations: { user: true, invoices: true },
      skip,
      take,
      order: { createdAt: 'DESC' },
    });

    const lastPage = Math.ceil(total / take);
    return {
      data,
      total,
      currentPage: page,
      prevPage: page - 1 < 1 ? null : page - 1,
      nextPage: page + 1 > lastPage ? null : page + 1,
      lastPage,
    };
  }

  async findOne(uuid: string): Promise<Subscription> {
    const subscription = await this.subRepo.findOne({
      where: { uuid },
      relations: { user: true, invoices: true },
    });
    if (!subscription)
      throw new NotFoundException(`Suscripción ${uuid} no encontrada`);
    return subscription;
  }

  async findByStripeId(
    stripeSubscriptionId: string,
  ): Promise<Subscription | null> {
    return this.subRepo.findOne({
      where: { stripeSubscriptionId },
      relations: { user: true },
    });
  }

  async create(args: CreateSubscriptionInput): Promise<SuccessResponse> {
    const { userUuid, ...rest } = args;

    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) throw new NotFoundException(`Usuario ${userUuid} no existe`);

    const subscription = this.subRepo.create({
      ...rest,
      uuid: uuidv4(),
      user,
    });

    const saved = await this.subRepo.save(subscription);
    this.eventEmitter.emit('subscription.created', {
      uuid: saved.uuid,
      status: saved.status,
    });
    return { status: 'ok', uuid: saved.uuid };
  }

  async update(args: UpdateSubscriptionInput): Promise<SuccessResponse> {
    const { uuid, ...rest } = args;
    const subscription = await this.findOne(uuid);
    await this.subRepo.update({ id: subscription.id }, rest);
    this.eventEmitter.emit('subscription.updated', {
      uuid,
      status: rest.status,
    });
    return { status: 'ok', uuid };
  }
}
