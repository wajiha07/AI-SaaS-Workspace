import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { config as loadDotenv } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { assertProductionConfig } from './config/production-config';

/** Load .env before Nest boots; override empty shell vars so OPENAI_API_KEY sticks. */
function preloadEnv() {
  const candidates = [
    join(process.cwd(), '.env'),
    join(process.cwd(), 'apps/server/.env'),
    join(__dirname, '..', '.env'),
    join(__dirname, '..', '..', '.env'),
  ];
  for (const path of candidates) {
    if (existsSync(path)) {
      loadDotenv({ path, override: true });
    }
  }
}

async function bootstrap() {
  preloadEnv();
  assertProductionConfig();

  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.enableShutdownHooks();
  const config = app.get(ConfigService);

  const apiPrefix = config.get<string>('API_PREFIX', 'api/v1');
  const port = config.get<number>('PORT', 4000);
  const appUrl = config.get<string>('APP_URL', 'http://localhost:3001');

  app.setGlobalPrefix(apiPrefix.replace(/\/v\d+$/, '') || 'api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.set('trust proxy', 1);
  app.use((req: Request, res: Response, next: NextFunction) => {
    const incoming = req.header('x-request-id');
    const id = incoming && incoming.length <= 80 ? incoming : randomUUID();
    req.headers['x-request-id'] = id;
    res.setHeader('x-request-id', id);
    next();
  });
  app.use(helmet());
  app.use(cookieParser());

  app.enableCors({
    origin: [appUrl],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  const swaggerEnabled =
    process.env.NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true';
  if (swaggerEnabled) {
    const swagger = new DocumentBuilder()
      .setTitle('AI Workspace Pro API')
      .setDescription('Enterprise collaborative AI productivity platform')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swagger));
  }

  await app.listen(port);
  const openaiKey = config.get<string>('openai.apiKey') || process.env.OPENAI_API_KEY;
  // eslint-disable-next-line no-console
  console.log(`API listening on http://localhost:${port}/${apiPrefix}`);
  // eslint-disable-next-line no-console
  console.log(
    swaggerEnabled
      ? `Swagger at http://localhost:${port}/docs`
      : 'Swagger disabled (set ENABLE_SWAGGER=true to expose /docs)',
  );
  // eslint-disable-next-line no-console
  console.log(
    openaiKey?.trim()
      ? `OpenAI: live (…${openaiKey.trim().slice(-4)})`
      : 'OpenAI: MOCK (set OPENAI_API_KEY in apps/server/.env and restart)',
  );
}

bootstrap();
