import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@ai-workspace/shared';
import { DocumentsService } from '../application/documents.service';
import {
  AskDocumentDto,
  ConfirmDocumentDto,
  IndexDocumentDto,
  PresignDocumentDto,
} from './dto/document.dto';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { WorkspaceGuard } from '../../../common/guards/workspace.guard';
import type { AuthUser } from '../../../common/types/auth-user';

@ApiTags('documents')
@ApiBearerAuth()
@UseGuards(WorkspaceGuard)
@Controller({ path: 'workspaces/:workspaceId/documents', version: '1' })
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.DOCUMENT_READ)
  list(@Param('workspaceId') workspaceId: string) {
    return this.documents.list(workspaceId);
  }

  @Get(':documentId')
  @RequirePermissions(PERMISSIONS.DOCUMENT_READ)
  get(@Param('workspaceId') workspaceId: string, @Param('documentId') documentId: string) {
    return this.documents.get(workspaceId, documentId);
  }

  @Post('presign')
  @RequirePermissions(PERMISSIONS.DOCUMENT_WRITE)
  presign(@Param('workspaceId') workspaceId: string, @Body() dto: PresignDocumentDto) {
    return this.documents.presign(workspaceId, dto);
  }

  @Post('confirm')
  @RequirePermissions(PERMISSIONS.DOCUMENT_WRITE)
  confirm(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: ConfirmDocumentDto,
  ) {
    return this.documents.confirm(workspaceId, user.id, dto);
  }

  @Get(':documentId/download')
  @RequirePermissions(PERMISSIONS.DOCUMENT_READ)
  download(@Param('workspaceId') workspaceId: string, @Param('documentId') documentId: string) {
    return this.documents.download(workspaceId, documentId);
  }

  @Post(':documentId/index')
  @RequirePermissions(PERMISSIONS.DOCUMENT_WRITE)
  index(
    @Param('workspaceId') workspaceId: string,
    @Param('documentId') documentId: string,
    @Body() dto: IndexDocumentDto,
  ) {
    return this.documents.indexDocument(workspaceId, documentId, dto.text, {
      sync: dto.sync ?? true,
    });
  }

  @Post(':documentId/ask')
  @RequirePermissions(PERMISSIONS.DOCUMENT_READ)
  ask(
    @Param('workspaceId') workspaceId: string,
    @Param('documentId') documentId: string,
    @Body() dto: AskDocumentDto,
  ) {
    return this.documents.ask(workspaceId, documentId, dto.question);
  }

  @Delete(':documentId')
  @RequirePermissions(PERMISSIONS.DOCUMENT_DELETE)
  remove(@Param('workspaceId') workspaceId: string, @Param('documentId') documentId: string) {
    return this.documents.remove(workspaceId, documentId);
  }
}
