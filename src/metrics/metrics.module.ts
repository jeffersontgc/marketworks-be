import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import {
  PrometheusModule,
  makeCounterProvider,
  makeHistogramProvider,
  makeGaugeProvider,
} from '@willsoto/nestjs-prometheus';
import { HttpMetricsInterceptor } from './interceptors/http-metrics.interceptor';

@Module({
  imports: [
    PrometheusModule.register({
      // Expone el endpoint /metrics
      path: '/metrics',
      // Activa las métricas built-in de Node.js:
      // memoria, CPU, event loop lag, gc, etc.
      defaultMetrics: {
        enabled: process.env.METRICS_ENABLED === 'true',
        config: {
          prefix: 'mw_',
        },
      },
    }),
  ],
  providers: [
    // ── Histogram: duración de cada request HTTP ─────────────────────────────
    makeHistogramProvider({
      name: 'mw_http_request_duration_seconds',
      help: 'Duración de los requests HTTP en segundos',
      labelNames: ['method', 'route', 'status_code'],
      buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    }),

    // ── Counter: total de requests ────────────────────────────────────────────
    makeCounterProvider({
      name: 'mw_http_requests_total',
      help: 'Número total de requests HTTP procesados',
      labelNames: ['method', 'route', 'status_code'],
    }),

    // ── Gauge: requests activos en tiempo real ────────────────────────────────
    makeGaugeProvider({
      name: 'mw_http_requests_in_flight',
      help: 'Número de requests HTTP activos en este momento',
      labelNames: ['method'],
    }),

    // ── Interceptor global registrado aquí mismo ──────────────────────────────
    {
      provide: APP_INTERCEPTOR,
      useClass: HttpMetricsInterceptor,
    },
  ],
  exports: [PrometheusModule],
})
export class MetricsModule {}
