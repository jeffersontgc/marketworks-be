import { Injectable, Logger } from '@nestjs/common';

/**
 * Envío de notificaciones push vía Expo Push API. La API acepta hasta 100
 * mensajes por request, así que enviamos en lotes de 100. Es un envío HTTP puro
 * (no requiere dependencia nativa en el backend).
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private static readonly ENDPOINT = 'https://exp.host/--/api/v2/push/send';
  private static readonly CHUNK = 100;

  private chunk<T>(items: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < items.length; i += size)
      chunks.push(items.slice(i, i + size));
    return chunks;
  }

  /** Envía un push a una lista de tokens Expo (ignora inválidos, en lotes). */
  async sendToTokens(
    tokens: (string | null | undefined)[],
    title: string,
    body: string,
    data?: Record<string, unknown>,
  ): Promise<void> {
    const valid = tokens.filter(
      (t): t is string => !!t && t.startsWith('ExponentPushToken'),
    );
    if (valid.length === 0) return;

    for (const group of this.chunk(valid, PushService.CHUNK)) {
      const messages = group.map((to) => ({
        to,
        title,
        body,
        sound: 'default',
        data: data ?? {},
      }));
      try {
        await fetch(PushService.ENDPOINT, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(messages),
        });
      } catch (err) {
        // Los push son "best effort": logueamos y seguimos con el resto.
        this.logger.warn(
          `Lote de push falló (${group.length} tokens): ${(err as Error).message}`,
        );
      }
    }
  }
}
