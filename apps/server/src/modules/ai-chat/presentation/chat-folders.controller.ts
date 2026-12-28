import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { PERMISSIONS } from '@ai-workspace/shared';
import { ChatFoldersService } from '../application/chat-folders.service';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { WorkspaceGuard } from '../../../common/guards/workspace.guard';

class FolderNameDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;
}

@ApiTags('chat-folders')
@ApiBearerAuth()
@UseGuards(WorkspaceGuard)
@Controller({ path: 'workspaces/:workspaceId/chat-folders', version: '1' })
export class ChatFoldersController {
  constructor(private readonly folders: ChatFoldersService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.CHAT_READ)
  list(@Param('workspaceId') workspaceId: string) {
    return this.folders.list(workspaceId);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.CHAT_WRITE)
  create(@Param('workspaceId') workspaceId: string, @Body() dto: FolderNameDto) {
    return this.folders.create(workspaceId, dto.name);
  }

  @Patch(':folderId')
  @RequirePermissions(PERMISSIONS.CHAT_WRITE)
  rename(
    @Param('workspaceId') workspaceId: string,
    @Param('folderId') folderId: string,
    @Body() dto: FolderNameDto,
  ) {
    return this.folders.rename(workspaceId, folderId, dto.name);
  }

  @Delete(':folderId')
  @RequirePermissions(PERMISSIONS.CHAT_WRITE)
  remove(@Param('workspaceId') workspaceId: string, @Param('folderId') folderId: string) {
    return this.folders.remove(workspaceId, folderId);
  }
}
