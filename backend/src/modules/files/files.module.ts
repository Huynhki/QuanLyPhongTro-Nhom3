import { Controller, Get, Module, Param, ParseIntPipe, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { FileStore } from '../../platform/files';
import { Me, Principal, Roles } from '../../platform/auth';
@ApiTags('files')
@Controller('files')
export class FilesController {
  constructor(private f: FileStore) {}
  @Roles('OWNER', 'TENANT') @Get(':id')
  async get(@Param('id', ParseIntPipe) id: number, @Me() me: Principal, @Res() res: any) {
    const { stream, mime, name } = await this.f.stream(id, me);
    res.set({ 'Content-Type': mime, 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(name)}`, 'Cache-Control': 'private, max-age=300' });
    stream.pipe(res);
  }
}
@Module({ controllers: [FilesController] })
export class FilesModule {}
