import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { LocalStorageDriver } from './local-storage.driver';
import { S3StorageDriver } from './s3-storage.driver';
import { StorageController } from './storage.controller';
import { STORAGE } from './storage.token';

@Global()
@Module({
  imports: [JwtModule.register({})],
  controllers: [StorageController],
  providers: [
    {
      provide: STORAGE,
      inject: [ConfigService, JwtService],
      useFactory: (config: ConfigService, jwt: JwtService) => {
        const logger = new Logger('Storage');
        const accessKeyId = config.get<string>('aws.accessKeyId');
        const secretAccessKey = config.get<string>('aws.secretAccessKey');
        const bucket = config.get<string>('aws.s3Bucket');
        if (accessKeyId && secretAccessKey && bucket) {
          logger.log(`Using S3 bucket ${bucket}`);
          return new S3StorageDriver({
            accessKeyId,
            secretAccessKey,
            bucket,
            region: config.get<string>('aws.region') ?? 'us-east-1',
            endpoint: config.get<string>('aws.s3Endpoint'),
          });
        }
        const dir = config.get<string>('uploadDir') ?? 'uploads';
        logger.log(`S3 not configured; storing uploads on disk in ${dir}`);
        return new LocalStorageDriver(
          dir,
          jwt,
          config.get<string>('jwt.accessSecret') || 'dev-access-secret-change-me-32chars',
        );
      },
    },
  ],
  exports: [STORAGE],
})
export class StorageModule {}
