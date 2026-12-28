import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PERMISSIONS } from '@ai-workspace/shared';
import { PromptTemplatesService } from '../application/prompt-templates.service';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { WorkspaceGuard } from '../../../common/guards/workspace.guard';
import type { AuthUser } from '../../../common/types/auth-user';

class CreateTemplateDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(20000)
  content!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

class UpdateTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(20000)
  content?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

@ApiTags('prompt-templates')
@ApiBearerAuth()
@UseGuards(WorkspaceGuard)
@Controller({ path: 'workspaces/:workspaceId/prompt-templates', version: '1' })
export class PromptTemplatesController {
  constructor(private readonly templates: PromptTemplatesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.CHAT_READ)
  list(@Param('workspaceId') workspaceId: string, @CurrentUser() user: AuthUser) {
    return this.templates.list(workspaceId, user.id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.CHAT_WRITE)
  create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTemplateDto,
  ) {
    return this.templates.create(workspaceId, user.id, dto);
  }

  @Patch(':templateId')
  @RequirePermissions(PERMISSIONS.CHAT_WRITE)
  update(
    @Param('workspaceId') workspaceId: string,
    @Param('templateId') templateId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateTemplateDto,
  ) {
    return this.templates.update(workspaceId, templateId, user.id, dto);
  }

  @Delete(':templateId')
  @RequirePermissions(PERMISSIONS.CHAT_WRITE)
  remove(
    @Param('workspaceId') workspaceId: string,
    @Param('templateId') templateId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.templates.remove(workspaceId, templateId, user.id);
  }
}
