import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Readable } from 'stream';
import type { Response } from 'express';
import { Me, Roles, Principal } from '../../platform/auth';
import { ReportsService, csvCell } from './reports.service';

@ApiTags('reports')
@Controller()
export class ReportsController {
  constructor(private s: ReportsService) {}
  @Get('dashboard') @Roles('OWNER') dashboard(@Me() me: Principal) { return this.s.dashboard(me); }
  @Get('reports/cashflow') @Roles('OWNER') cashflow(@Me() me: Principal, @Query() q: any) { return this.s.cashflow(me, q); }
  @Get('reports/rooms') @Roles('OWNER') rooms(@Me() me: Principal, @Query() q: any) { return this.s.rooms(me, q); }

  @Get('reports/export.csv') @Roles('OWNER')
  async csv(@Me() me: Principal, @Query() q: any, @Res() res: Response) {
    const { header, rows } = await this.s.exportRows(me, q); // lỗi kiểm tra ném trước khi gửi header
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="bao-cao-${String(q.type ?? 'cashflow').replace(/[^a-z]/g, '')}.csv"`);
    const gen = async function* () {
      yield '\uFEFF' + header.map(csvCell).join(',') + '\r\n';
      for await (const r of rows()) yield r.map(csvCell).join(',') + '\r\n';
    };
    Readable.from(gen()).pipe(res);
  }
}
