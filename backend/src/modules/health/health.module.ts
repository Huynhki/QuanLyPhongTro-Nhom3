import { Controller, Get, Module } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Db } from '../../platform/db';
import { Public } from '../../platform/auth';
@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private db: Db) {}
  @Public() @Get() async get() { await this.db.query('SELECT 1'); return { status: 'ok' }; }
}
@Module({ controllers: [HealthController] })
export class HealthModule {}
