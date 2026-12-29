import { PERMISSIONS, ROLE_PERMISSIONS, type Permission } from '@ai-workspace/shared';

export { PERMISSIONS };

/** Whether to offer an action. The API checks again. */
export function can(role: string | undefined, permission: Permission): boolean {
  const granted = ROLE_PERMISSIONS[role as keyof typeof ROLE_PERMISSIONS] as
    | readonly Permission[]
    | undefined;
  return granted?.includes(permission) ?? false;
}
