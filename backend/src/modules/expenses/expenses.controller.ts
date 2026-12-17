import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Me, Principal, Roles } from '../../platform/auth';
import { CancelExpenseDto, ExpenseDto, ExpensesService, PatchExpenseDto } from './expenses.service';

@ApiTags('expenses')
@Roles('OWNER')
@Controller('expenses')
export class ExpensesController {
  constructor(private s: ExpensesService) {}
  @Get() list(@Me() me: Principal, @Query() q: any) { return this.s.list(me, q); }
  @Post() create(@Me() me: Principal, @Body() d: ExpenseDto) { return this.s.create(me, d); }
  @Patch(':id') patch(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() d: PatchExpenseDto) { return this.s.patch(me, id, d); }
  @Post(':id/cancel') @HttpCode(200) cancel(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() d: CancelExpenseDto) { return this.s.cancel(me, id, d); }
}
