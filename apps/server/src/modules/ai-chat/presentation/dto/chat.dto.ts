import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateChatDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  folderId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  systemPrompt?: string;

  @ApiPropertyOptional({ description: 'Preferred model id (e.g. gpt-4o)' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  model?: string;
}

export class SendMessageDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(32000)
  content!: string;
}

export class RenameChatDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  systemPrompt?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  model?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  folderId?: string | null;
}

export class MoveChatDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  folderId?: string | null;
}

export class CreateTasksFromTextDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(20000)
  text!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  projectId?: string;
}

export class AskWorkspaceDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  question!: string;
}

export class AiGenerateDto {
  @ApiProperty({ enum: ['summary', 'email', 'blog', 'code'] })
  @IsIn(['summary', 'email', 'blog', 'code'])
  mode!: 'summary' | 'email' | 'blog' | 'code';

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(50000)
  input!: string;
}
