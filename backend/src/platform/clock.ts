import { Injectable } from '@nestjs/common';
@Injectable()
export class Clock {
  today(): string { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(this.now()); }
  now(): Date { return new Date(); }
}
