import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Me, Principal, Roles } from '../../platform/auth';
import { CreateReadingDto, MetersService, PatchReadingDto, VersionDto } from './meters.service';

@ApiTags('meters')
@Controller()
export class MetersController {
  constructor(private s: MetersService) {}
  @Roles('OWNER') @Get('contracts/:id/periods') periods(@Me() me: Principal, @Param('id', ParseIntPipe) id: number) { return this.s.periods(me, id); }
  @Roles('OWNER') @Get('meter-readings') list(@Me() me: Principal, @Query() q: any) { return this.s.list(me, q); }
  @Roles('TENANT') @Get('my/meter-readings') mine(@Me() me: Principal) { return this.s.mine(me); }
  @Roles('OWNER') @Post('meter-readings') create(@Me() me: Principal, @Body() d: CreateReadingDto) { return this.s.create(me, d); }
  @Roles('OWNER') @Patch('meter-readings/:id') patch(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() d: PatchReadingDto) { return this.s.patch(me, id, d); }
  @Roles('OWNER') @Post('meter-readings/:id/finalize') @HttpCode(200) fin(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() d: VersionDto) { return this.s.finalize(me, id, d); }
}
