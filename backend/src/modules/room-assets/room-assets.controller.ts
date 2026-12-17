import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Me, Principal, Roles } from '../../platform/auth';
import { CreateAssetDto, CreateHandoverDto, UpdateAssetDto } from './dto';
import { RoomAssetsService } from './room-assets.service';

@ApiTags('Tài sản & bàn giao')
@Roles('OWNER')
@Controller()
export class RoomAssetsController {
  constructor(private s: RoomAssetsService) {}
  @Get('rooms/:id/assets') list(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Query('all') all?: string) { return this.s.list(me, id, all === 'true'); }
  @Post('rooms/:id/assets') create(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() d: CreateAssetDto) { return this.s.create(me, id, d); }
  @Patch('assets/:id') update(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() d: UpdateAssetDto) { return this.s.update(me, id, d); }
  @Get('rooms/:id/handovers') handovers(@Me() me: Principal, @Param('id', ParseIntPipe) id: number) { return this.s.handovers(me, id); }
  @Post('rooms/:id/handovers') createHandover(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() d: CreateHandoverDto) { return this.s.createHandover(me, id, d); }
}
