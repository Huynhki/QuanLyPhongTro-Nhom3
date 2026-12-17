import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Me, Principal, Roles } from '../../platform/auth';
import { CreateRoomDto, UpdateRoomDto } from './dto';
import { RoomsService } from './rooms.service';

@ApiTags('Phòng')
@Controller()
export class RoomsController {
  constructor(private s: RoomsService) {}
  @Roles('OWNER') @Get('rooms') list(@Me() me: Principal, @Query() q: any) { return this.s.list(me, q); }
  @Roles('OWNER') @Post('rooms') create(@Me() me: Principal, @Body() d: CreateRoomDto) { return this.s.create(me, d); }
  @Roles('OWNER') @Get('rooms/:id') get(@Me() me: Principal, @Param('id', ParseIntPipe) id: number) { return this.s.get(me, id); }
  @Roles('OWNER') @Patch('rooms/:id') update(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() d: UpdateRoomDto) { return this.s.update(me, id, d); }
  @Roles('OWNER') @Post('rooms/:id/archive') archive(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() b: { reason?: string }) { return this.s.archive(me, id, b?.reason); }
  @Roles('TENANT') @Get('my/rooms') my(@Me() me: Principal) { return this.s.myRooms(me); }
  @Roles('OWNER', 'TENANT') @Get('rooms/:id/photos') photos(@Me() me: Principal, @Param('id', ParseIntPipe) id: number) { return this.s.photos(me, id); }
  @Roles('OWNER') @Post('rooms/:id/photos') @ApiConsumes('multipart/form-data') @UseInterceptors(FileInterceptor('file'))
  addPhoto(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @UploadedFile() f: Express.Multer.File, @Body('caption') caption?: string) { return this.s.addPhoto(me, id, f, caption); }
  @Roles('OWNER') @Post('photos/:id/remove') remove(@Me() me: Principal, @Param('id', ParseIntPipe) id: number) { return this.s.removePhoto(me, id); }
}
