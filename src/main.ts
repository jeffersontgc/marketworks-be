import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import * as cookieParser from 'cookie-parser';
import * as helmet from 'helmet';
import { json, urlencoded } from 'express';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { RedisIoAdapter } from './common/adapters/redis-io.adapter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });

  // ── 1. Body size limit — Anti-DoS ──────────────────────────────────────────
  // Evita que payloads gigantes saturen la memoria del servidor
  app.use(json({ limit: '1mb' }));
  app.use(urlencoded({ limit: '1mb', extended: true }));

  // ── 2. Cookie parser ────────────────────────────────────────────────────────
  app.use(cookieParser());

  // ── 3. Helmet — Anti-Phishing / Anti-XSS / Anti-Clickjacking ───────────────
  // Activa ~15 headers HTTP de seguridad que el navegador usa para bloquear ataques
  app.use(
    (helmet as any).default({
      // Bloquea que tu app sea embebida en iframes de otros dominios (anti-clickjacking)
      frameguard: { action: 'deny' },
      // Desactiva la detección automática de MIME type (anti-sniffing)
      noSniff: true,
      // Fuerza HTTPS en producción
      hsts: process.env.NODE_ENV === 'production'
        ? { maxAge: 31536000, includeSubDomains: true, preload: true }
        : false,
      // Content Security Policy básica
      contentSecurityPolicy: process.env.NODE_ENV === 'production'
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'"],
              imgSrc: ["'self'", 'data:', 'https:'],
              connectSrc: ["'self'"],
              fontSrc: ["'self'"],
              objectSrc: ["'none'"],
              frameAncestors: ["'none'"],
            },
          }
        : false,
      // Oculta la cabecera X-Powered-By para no revelar el stack
      hidePoweredBy: true,
    }),
  );

  // ── 4. CORS estricto — Anti-Phishing / Anti-CSRF ───────────────────────────
  // Solo el frontend oficial puede hacer peticiones al backend
  const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:3001')
    .split(',')
    .map((o) => o.trim());

  app.enableCors({
    origin: (origin, callback) => {
      // Permitir requests sin origin (ej. Postman, curl) en desarrollo
      if (!origin || process.env.NODE_ENV !== 'production') {
        return callback(null, true);
      }
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      callback(new Error(`CORS: origen no permitido → ${origin}`));
    },
    credentials: true, // Necesario para que las cookies (refresh token) funcionen
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400, // Pre-flight cacheado por 24h
  });

  // ── 5. Validación global de DTOs ────────────────────────────────────────────
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,            // Descarta propiedades no declaradas en el DTO
      forbidNonWhitelisted: true, // Lanza error si llegan propiedades extra
      transform: true,
    }),
  );

  // ── 6. socket.io sobre Redis — los eventos del chat cruzan instancias ───────
  const redisIoAdapter = new RedisIoAdapter(app);
  await redisIoAdapter.connectToRedis();
  app.useWebSocketAdapter(redisIoAdapter);

  // ── 7. Swagger — Solo en desarrollo ────────────────────────────────────────
  // En producción no exponemos la documentación de la API
  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('MarketWorks API')
      .setDescription('Documentación técnica de los endpoints REST de MarketWorks')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
