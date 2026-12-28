import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { PERMISSIONS } from '@ai-workspace/shared';
import { MessagesService } from '../application/messages.service';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { WorkspaceGuard } from '../../../common/guards/workspace.guard';
import type { AuthUser } from '../../../common/types/auth-user';

class CreateChannelDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPrivate?: boolean;
}

class CreateMessageDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  body!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  parentId?: string;
}

class UpdateMessageDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  body!: string;
}

@ApiTags('messages')
@ApiBearerAuth()
@UseGuards(WorkspaceGuard)
@Controller({ path: 'workspaces/:workspaceId', version: '1' })
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get('channels')
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  listChannels(@Param('workspaceId') workspaceId: string, @CurrentUser() user: AuthUser) {
    return this.messages.listChannels(workspaceId, user.id);
  }

  @Post('channels')
  @RequirePermissions(PERMISSIONS.WORKSPACE_UPDATE)
  createChannel(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateChannelDto,
  ) {
    return this.messages.createChannel(workspaceId, user.id, dto);
  }

  @Get('channels/:channelId/messages')
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  listMessages(
    @Param('workspaceId') workspaceId: string,
    @Param('channelId') channelId: string,
    @CurrentUser() user: AuthUser,
    @Query('cursor') cursor?: string,
    @Query('take') take?: string,
  ) {
    return this.messages.listMessages(workspaceId, channelId, user.id, {
      cursor,
      take: take ? Number(take) : 50,
    });
  }

  @Post('channels/:channelId/messages')
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  postMessage(
    @Param('workspaceId') workspaceId: string,
    @Param('channelId') channelId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateMessageDto,
  ) {
    return this.messages.postMessage(workspaceId, channelId, user.id, dto);
  }

  @Patch('messages/:messageId')
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  editMessage(
    @Param('workspaceId') workspaceId: string,
    @Param('messageId') messageId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateMessageDto,
  ) {
    return this.messages.editMessage(workspaceId, messageId, user.id, dto.body);
  }

  @Delete('messages/:messageId')
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  deleteMessage(
    @Param('workspaceId') workspaceId: string,
    @Param('messageId') messageId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.messages.deleteMessage(workspaceId, messageId, user.id);
  }
}
