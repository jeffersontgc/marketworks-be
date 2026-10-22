import { INestApplicationContext, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import type { Server, ServerOptions } from 'socket.io';

/**
 * socket.io sobre Redis (pub/sub): un `server.to(sala).emit()` llega a los
 * sockets de esa sala aunque estén conectados a OTRA instancia del backend.
 * Sin esto, con más de una instancia cada una solo ve a sus propios sockets.
 */
export class RedisIoAdapter extends IoAdapter {
  private readonly logger = new Logger(RedisIoAdapter.name);
  private adapterConstructor?: ReturnType<typeof createAdapter>;
  private redisClients: Redis[] = [];

  constructor(private readonly app: INestApplicationContext) {
    super(app);
  }

  /** Conecta pub y sub; si Redis no responde, el arranque falla con el motivo. */
  async connectToRedis(): Promise<void> {
    const config = this.app.get(ConfigService);
    const publisher = new Redis({
      host: config.get<string>('config.redis.host'),
      port: config.get<number>('config.redis.port'),
      password: config.get<string>('config.redis.password') || undefined,
      lazyConnect: true,
    });
    const subscriber = publisher.duplicate();
    this.redisClients = [publisher, subscriber];
    await Promise.all(this.redisClients.map((client) => client.connect()));
    this.adapterConstructor = createAdapter(publisher, subscriber);
    this.logger.log('socket.io usando el adaptador de Redis');
  }

  createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, options) as Server;
    if (this.adapterConstructor) server.adapter(this.adapterConstructor);
    return server;
  }

  async close(server: Server): Promise<void> {
    await super.close(server);
    await Promise.all(this.redisClients.map((client) => client.quit()));
  }
}
