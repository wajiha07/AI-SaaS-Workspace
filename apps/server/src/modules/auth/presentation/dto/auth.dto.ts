import { IsEmail, IsOptional, IsString, Length, Matches, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegisterDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  name!: string;

  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @Matches(/[A-Z]/, { message: 'Must include an uppercase letter' })
  @Matches(/[a-z]/, { message: 'Must include a lowercase letter' })
  @Matches(/[0-9]/, { message: 'Must include a number' })
  password!: string;
}

export class LoginDto {
  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  password!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(6, 6)
  totpCode?: string;
}

export class RefreshDto {
  @ApiPropertyOptional({ description: 'Optional if refresh cookie is set' })
  @IsOptional()
  @IsString()
  refreshToken?: string;
}

export class ForgotPasswordDto {
  @ApiProperty()
  @IsEmail()
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  token!: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @Matches(/[A-Z]/, { message: 'Must include an uppercase letter' })
  @Matches(/[a-z]/, { message: 'Must include a lowercase letter' })
  @Matches(/[0-9]/, { message: 'Must include a number' })
  password!: string;
}

export class VerifyEmailDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  token!: string;
}

export class TwoFactorCodeDto {
  @ApiProperty()
  @IsString()
  @Length(6, 6)
  code!: string;
}

export class TwoFactorLoginDto {
  @ApiProperty({ description: 'Short-lived challenge token from login response' })
  @IsString()
  challengeToken!: string;

  @ApiProperty()
  @IsString()
  @Length(6, 6)
  code!: string;
}
