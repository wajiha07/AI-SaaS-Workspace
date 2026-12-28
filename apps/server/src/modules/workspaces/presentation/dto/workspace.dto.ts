import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength, Matches } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateWorkspaceDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(48)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug?: string;
}

export class UpdateWorkspaceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logoUrl?: string;
}

export class UpdateAiProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(8000)
  instructions?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  defaultModel?: string;
}

export class InviteMemberDto {
  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty({ enum: ['MANAGER', 'MEMBER', 'GUEST'] })
  @IsIn(['MANAGER', 'MEMBER', 'GUEST'])
  role!: 'MANAGER' | 'MEMBER' | 'GUEST';
}

export class UpdateMemberRoleDto {
  @ApiProperty({ enum: ['OWNER', 'MANAGER', 'MEMBER', 'GUEST'] })
  @IsIn(['OWNER', 'MANAGER', 'MEMBER', 'GUEST'])
  role!: 'OWNER' | 'MANAGER' | 'MEMBER' | 'GUEST';
}

export class AcceptInviteDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  token!: string;
}
