import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Me, Principal, Roles } from '../../platform/auth';
import { IdemKey } from '../../platform/idempotency';
import { PayDto, PaymentsService, ReverseDto } from './payments.service';

@ApiTags('payments')
@Controller()
export class PaymentsController {
  constructor(private s: PaymentsService) {}
  @Roles('OWNER') @Post('invoices/:id/payments') @HttpCode(201) pay(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() d: PayDto, @IdemKey() key: string) { return this.s.pay(me, id, d, key); }
  @Roles('OWNER') @Get('payments') list(@Me() me: Principal, @Query() q: any) { return this.s.list(me, q); }
  @Roles('OWNER') @Post('payments/:id/reverse') @HttpCode(201) reverse(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() d: ReverseDto, @IdemKey() key: string) { return this.s.reverse(me, id, d, key); }
  @Roles('OWNER', 'TENANT') @Get('payments/:id/receipt.pdf') async receipt(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Res() res: any) {
    const b = await this.s.receipt(me, id);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="bienlai-${id}.pdf"` }).send(b);
  }
}
