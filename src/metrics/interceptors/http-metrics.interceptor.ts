import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { InjectMetric } from '@willsoto/nestjs-prometheus';
import { Counter, Gauge, Histogram } from 'prom-client';
import { Observable } from 'rxjs';
import { tap, finalize } from 'rxjs/operators';

/**
 * Normaliza rutas dinámicas para evitar cardinalidad explosiva en Prometheus.
 * Ejemplo: /users/d3b07384-d113 → /users/:id
 *          /auth/google/callback → /auth/google/callback  (sin cambios)
 */
function normalizeRoute(url: string): string {
  return url
    // UUIDs
    .replace(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
      ':id',
    )
    // IDs numéricos
    .replace(/\/\d+/g, '/:id')
    // Query strings
    .replace(/\?.*$/, '');
}

@Injectable()
export class HttpMetricsInterceptor implements NestInterceptor {
  constructor(
    @InjectMetric('mw_http_request_duration_seconds')
    private readonly histogram: Histogram<string>,

    @InjectMetric('mw_http_requests_total')
    private readonly counter: Counter<string>,

    @InjectMetric('mw_http_requests_in_flight')
    private readonly gauge: Gauge<string>,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    // Solo instrumentamos requests HTTP (no GraphQL / WebSockets)
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest<Request>();
    const method: string = (req as any).method ?? 'UNKNOWN';
    const route = normalizeRoute((req as any).url ?? '/');

    // Incrementar gauge de requests en vuelo
    this.gauge.labels(method).inc();

    // Iniciar el timer del histogram
    const stopTimer = this.histogram.startTimer({ method, route });

    const startTime = Date.now();

    return next.handle().pipe(
      tap(() => {
        // Capturar status code en respuesta exitosa
        const res = context.switchToHttp().getResponse<{ statusCode: number }>();
        const statusCode = String(res.statusCode ?? 200);
        stopTimer({ status_code: statusCode });
        this.counter.labels(method, route, statusCode).inc();
      }),
      finalize(() => {
        // Siempre decrementar el gauge, incluso en errores
        this.gauge.labels(method).dec();
      }),
    );
  }
}
