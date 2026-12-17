import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Me, Principal, Roles } from '../../platform/auth';
import { BranchesService } from './branches.service';
import { CreateBranchDto, UpdateBranchDto } from './dto';

@ApiTags('Dãy trọ')
@Roles('OWNER')
@Controller('branches')
export class BranchesController {
  constructor(private s: BranchesService) {}
  @Get() list(@Me() me: Principal, @Query() q: any) { return this.s.list(me, q); }
  @Post() create(@Me() me: Principal, @Body() d: CreateBranchDto) { return this.s.create(me, d); }
  @Get(':id') get(@Me() me: Principal, @Param('id', ParseIntPipe) id: number) { return this.s.get(me, id); }
  @Patch(':id') update(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() d: UpdateBranchDto) { return this.s.update(me, id, d); }
  @Post(':id/archive') archive(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() b: { reason?: string }) { return this.s.archive(me, id, b?.reason); }
}
