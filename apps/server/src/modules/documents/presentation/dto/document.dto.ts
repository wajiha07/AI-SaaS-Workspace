import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class PresignDocumentDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  fileName!: string;

  @ApiProperty()
  @IsString()
  mimeType!: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(25 * 1024 * 1024)
  sizeBytes!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  folderId?: string;
}

export class ConfirmDocumentDto {
  @ApiProperty()
  @IsString()
  storageKey!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  title!: string;

  @ApiProperty()
  @IsString()
  fileName!: string;

  @ApiProperty()
  @IsString()
  mimeType!: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  sizeBytes!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  folderId?: string;
}

export class IndexDocumentDto {
  @ApiProperty({ description: 'Plain text extracted from the file (client-side or OCR)' })
  @IsString()
  @MinLength(1)
  @MaxLength(200000)
  text!: string;

  @ApiPropertyOptional({ description: 'Process immediately instead of BullMQ queue' })
  @IsOptional()
  @IsBoolean()
  sync?: boolean;
}

export class AskDocumentDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  question!: string;
}
