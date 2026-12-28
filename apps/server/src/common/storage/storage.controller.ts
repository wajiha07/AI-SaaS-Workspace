import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Put,
  Query,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public } from '../decorators/public.decorator';
import { LocalStorageDriver } from './local-storage.driver';
import { STORAGE } from './storage.token';
import type { StorageDriver } from './storage.types';

/** Upload/download endpoints for the local driver. The signed token is the authorization. */
@ApiExcludeController()
@Controller({ path: 'storage/local', version: '1' })
export class StorageController {
  constructor(@Inject(STORAGE) private readonly storage: StorageDriver) {}

  @Public()
  @Put()
  @HttpCode(204)
  async upload(@Query('token') token: string, @Req() req: Request) {
    const driver = this.local();
    try {
      await driver.receive(token ?? '', req);
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'Upload failed');
    }
  }

  @Public()
  @Get()
  async download(@Query('token') token: string, @Res({ passthrough: true }) res: Response) {
    const driver = this.local();
    const file = await driver.open(token ?? '').catch(() => {
      throw new BadRequestException('Invalid or expired link');
    });
    if (!file) throw new NotFoundException('File not found');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // `attachment` keeps uploaded HTML/SVG from ever rendering on this origin.
    return new StreamableFile(file.stream, {
      type: 'application/octet-stream',
      length: file.sizeBytes,
      disposition: `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
    });
  }

  private local(): LocalStorageDriver {
    if (!(this.storage instanceof LocalStorageDriver)) throw new NotFoundException();
    return this.storage;
  }
}
