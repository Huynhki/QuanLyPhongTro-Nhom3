import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import * as cron from 'node-cron';
import * as nodemailer from 'nodemailer';
import { AppModule } from './app.module';
import { NotificationsService } from './modules/notifications/notifications.service';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn', 'log'] });
  const svc = app.get(NotificationsService);
  const tz = 'Asia/Ho_Chi_Minh';
  const daily = () => svc.runDaily().then((r) => console.log('[worker] nhắc việc', r)).catch((e) => console.error('[worker] lỗi nhắc việc', e.message));

  cron.schedule('0 6 * * *', daily, { timezone: tz });
  cron.schedule('*/15 * * * *', daily, { timezone: tz }); // chạy bù: tự bỏ qua nếu hôm nay đã hoàn tất
  daily();

  if (process.env.EMAIL_ENABLED === 'true') { // mặc định tắt
    const tr = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port: +(process.env.SMTP_PORT ?? 587),
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    const send = async (to: string, subject: string, text: string) => { await tr.sendMail({ from: process.env.SMTP_FROM ?? 'no-reply@localhost', to, subject, text }); };
    setInterval(() => svc.processOutbox(send).catch((e) => console.error('[worker] outbox', e.message)), 30_000);
    console.log('[worker] email bật');
  } else console.log('[worker] email tắt (EMAIL_ENABLED!=true)');
  console.log('[worker] sẵn sàng');
}
main();
