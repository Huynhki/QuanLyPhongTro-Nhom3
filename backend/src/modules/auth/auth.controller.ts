import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Length, MaxLength, MinLength } from 'class-validator';
import { COOKIE, Me, Principal, Public, Roles, csrfFor } from '../../platform/auth';
import { AuthService } from './auth.service';

class LoginDto { @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(150) login_name!: string; @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(200) password!: string }
class ChangePwDto { @ApiProperty() @IsString() @IsNotEmpty() current_password!: string; @ApiProperty() @IsString() @MinLength(8) @MaxLength(200) new_password!: string }
class InviteDto {
  @ApiProperty() @IsString() @IsNotEmpty() invite_code!: string;
  @ApiProperty() @IsString() @Length(3, 150) login_name!: string;
  @ApiProperty() @IsString() @MinLength(8) @MaxLength(200) password!: string;
}
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private s: AuthService) {}
  @Public() @Post('login') @HttpCode(200)
  async login(@Body() b: LoginDto, @Req() req: any, @Res({ passthrough: true }) res: any) {
    const { token, csrf } = await this.s.login(b.login_name, b.password, req.ip);
    res.cookie(COOKIE, token, AuthService.cookieOpts());
    req.cookies = { [COOKIE]: token };
    return { csrfToken: csrf };
  }
  @Roles('OWNER', 'TENANT') @Post('logout') @HttpCode(204)
  async logout(@Me() me: Principal, @Res({ passthrough: true }) res: any) { await this.s.logout(me); res.clearCookie(COOKIE, { ...AuthService.cookieOpts(), maxAge: undefined }); }
  @Roles('OWNER', 'TENANT') @Get('me')
  me(@Me() me: Principal, @Req() req: any) { return this.s.me(me, csrfFor(req.sessionToken)); }
  @Roles('OWNER', 'TENANT') @Post('change-password') @HttpCode(204)
  async change(@Me() me: Principal, @Body() b: ChangePwDto) { await this.s.changePassword(me, b.current_password, b.new_password); }
  @Public() @Post('accept-invite') @HttpCode(200)
  accept(@Body() b: InviteDto, @Req() req: any) { return this.s.acceptInvite(b.invite_code, b.login_name, b.password, req.ip); }
}
