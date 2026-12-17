import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Me, Principal, Roles } from '../../platform/auth';
import { CreateTenantDto, UpdateTenantDto } from './dto';
import { TenantsService } from './tenants.service';

@ApiTags('Người thuê')
@Roles('OWNER')
@Controller('tenants')
export class TenantsController {
  constructor(private s: TenantsService) {}
  @Get() list(@Me() me: Principal, @Query() q: any) { return this.s.list(me, q); }
  @Post() create(@Me() me: Principal, @Body() d: CreateTenantDto) { return this.s.create(me, d); }
  @Get(':id') get(@Me() me: Principal, @Param('id', ParseIntPipe) id: number) { return this.s.get(me, id); }
  @Patch(':id') update(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() d: UpdateTenantDto) { return this.s.update(me, id, d); }
  @Post(':id/archive') archive(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() b: { reason?: string }) { return this.s.archive(me, id, b?.reason); }
  @Post(':id/invite') invite(@Me() me: Principal, @Param('id', ParseIntPipe) id: number) { return this.s.invite(me, id); }
  @Post(':id/confirm-link') confirm(@Me() me: Principal, @Param('id', ParseIntPipe) id: number) { return this.s.confirmLink(me, id); }
  @Post(':id/revoke-link') revoke(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() b: { reason?: string }) { return this.s.revokeLink(me, id, b?.reason); }
}
