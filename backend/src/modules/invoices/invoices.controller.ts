import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Me, Principal, Roles } from '../../platform/auth';
import { IdemKey } from '../../platform/idempotency';
import { InvoiceKeyDto, InvoicesService, ReasonDto } from './invoices.service';

@ApiTags('invoices')
@Controller()
export class InvoicesController {
  constructor(private s: InvoicesService) {}
  @Roles('OWNER') @Get('invoices') list(@Me() me: Principal, @Query() q: any) { return this.s.list(me, q); }
  @Roles('OWNER') @Post('invoices/preview') @HttpCode(200) preview(@Me() me: Principal, @Body() d: InvoiceKeyDto) { return this.s.preview(me, d); }
  @Roles('OWNER') @Post('invoices') draft(@Me() me: Principal, @Body() d: InvoiceKeyDto) { return this.s.createDraft(me, d); }
  @Roles('TENANT') @Get('my/invoices') myList(@Me() me: Principal, @Query() q: any) { return this.s.myList(me, q); }
  @Roles('TENANT') @Get('my/invoices/:id') myOne(@Me() me: Principal, @Param('id', ParseIntPipe) id: number) { return this.s.myDetail(me, id); }
  @Roles('OWNER') @Get('invoices/:id') one(@Me() me: Principal, @Param('id', ParseIntPipe) id: number) { return this.s.detail(me, id); }
  @Roles('OWNER') @Post('invoices/:id/issue') @HttpCode(200) issue(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @IdemKey() key: string) { return this.s.issue(me, id, key); }
  @Roles('OWNER') @Post('invoices/:id/cancel') @HttpCode(200) cancel(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() d: ReasonDto) { return this.s.cancel(me, id, d); }
  @Roles('OWNER', 'TENANT') @Get('invoices/:id/pdf') async pdf(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Res() res: any) {
    const b = await this.s.pdf(me, id);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="hoadon-${id}.pdf"` }).send(b);
  }
}
