import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { AuthUser } from '../types/auth-user';

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    const user = request.user;
    if (!user || (user.platformRole !== 'ADMIN' && user.platformRole !== 'SUPER_ADMIN')) {
      throw new ForbiddenException('Admin access required');
    }
    return true;
  }
}
