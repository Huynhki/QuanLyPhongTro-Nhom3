import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { reqCtx } from './platform/ctx';
import { BadRequest } from './platform/errors';

export async function createApp() {
  const app = await NestFactory.create(AppModule, { logger: process.env.NODE_ENV === 'test' ? false : ['error', 'warn', 'log'] });
  const http = app.getHttpAdapter().getInstance();
  http.set('trust proxy', process.env.TRUST_PROXY === 'true');
  http.disable('x-powered-by');
  app.use((req: any, res: any, next: any) => {
    const requestId = randomUUID(); req.requestId = requestId; res.setHeader('X-Request-Id', requestId);
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin'); res.setHeader('X-Frame-Options', 'DENY');
    reqCtx.run({ requestId }, next);
  });
  app.use(cookieParser());
  // Triển khai một cổng (Render...): PUBLIC_DIR = thư mục build của frontend; phục vụ SPA, mọi đường dẫn ngoài /api trả index.html
  const pub = process.env.PUBLIC_DIR ? resolve(process.env.PUBLIC_DIR) : '';
  if (pub && existsSync(join(pub, 'index.html'))) {
    const express = require('express');
    http.use(express.static(pub, { index: false, maxAge: '1h' }));
    http.use((req: any, res: any, next: any) => (req.method === 'GET' && !req.path.startsWith('/api/') ? res.sendFile(join(pub, 'index.html')) : next()));
  }
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, exceptionFactory: es => {
    const flat = (l: any[], p = ''): any[] => l.flatMap(e => [...Object.values(e.constraints ?? {}).slice(0, 1).map(message => ({ field: p + e.property, message })), ...flat(e.children ?? [], p + e.property + '.')]);
    return new BadRequest('Dữ liệu không hợp lệ', flat(es));
  } }));
  const cfg = new DocumentBuilder().setTitle('Quản lý phòng trọ API').setVersion('1.0')
    .addCookieAuth('sid').addApiKey({ type: 'apiKey', name: 'X-CSRF-Token', in: 'header' }, 'csrf').build();
  const doc = SwaggerModule.createDocument(app, cfg);
  SwaggerModule.setup('api/docs', app, doc);
  return { app, doc };
}
if (require.main === module) {
  createApp().then(async ({ app }) => { const port = Number(process.env.PORT ?? 3000); await app.listen(port); console.log(`API http://localhost:${port}/api/v1 | docs /api/docs`); });
}
