import { ValidationPipe, VersioningType, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

/** HTTP setup shared by the real server and the e2e tests. */
export function configureApp(app: INestApplication) {
  const config = app.get(ConfigService);
  const apiPrefix = config.get<string>('apiPrefix', 'api/v1');

  app.setGlobalPrefix(apiPrefix.replace(/\/v\d+$/, '') || 'api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.getHttpAdapter().getInstance().set('trust proxy', 1);
  app.use(helmet());
  app.use(cookieParser());

  app.enableCors({ origin: [config.get<string>('appUrl', 'http://localhost:3002')], credentials: true });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
}
