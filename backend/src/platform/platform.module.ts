import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { Db } from './db';
import { AuthGuard } from './auth';
import { Idempotency } from './idempotency';
import { Audit } from './audit';
import { Clock } from './clock';
import { FileStore } from './files';
import { ContractAccess } from './access';
import { AllExceptionsFilter } from './filter';
const P = [Db, Idempotency, Audit, Clock, FileStore, ContractAccess];
@Global()
@Module({ providers: [...P, { provide: APP_GUARD, useClass: AuthGuard }, { provide: APP_FILTER, useClass: AllExceptionsFilter }], exports: P })
export class PlatformModule {}
