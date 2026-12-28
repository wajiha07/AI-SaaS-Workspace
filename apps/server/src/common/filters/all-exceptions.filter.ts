import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { publicErrorDetail } from '../http/public-error';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const traceId = (request.headers['x-request-id'] as string) ?? undefined;

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : null;

    const rawDetail =
      typeof exceptionResponse === 'string'
        ? exceptionResponse
        : typeof exceptionResponse === 'object' && exceptionResponse !== null
          ? ((exceptionResponse as { message?: string | string[] }).message ?? undefined)
          : exception instanceof Error
            ? exception.message
            : undefined;

    if (status >= 500) {
      this.logger.error(
        `${request.method} ${request.url} trace=${traceId ?? 'none'}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    if (traceId) response.setHeader('x-request-id', traceId);

    response.status(status).json({
      type: `https://httpstatuses.com/${status}`,
      title: HttpStatus[status] ?? 'Error',
      status,
      detail: publicErrorDetail(status, rawDetail),
      traceId,
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }
}
