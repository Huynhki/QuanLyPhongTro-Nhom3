import { Module } from '@nestjs/common';
import { PlatformModule } from './platform/platform.module';
import { AuthModule } from './modules/auth/auth.module';
import { SettingsModule } from './modules/settings/settings.module';
import { FilesModule } from './modules/files/files.module';
import { HealthModule } from './modules/health/health.module';
import { BranchesModule } from './modules/branches/branches.module';
import { RoomsModule } from './modules/rooms/rooms.module';
import { RoomAssetsModule } from './modules/room-assets/room-assets.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { ContractsModule } from './modules/contracts/contracts.module';
import { ServicesModule } from './modules/services/services.module';
import { MetersModule } from './modules/meters/meters.module';
import { InvoicesModule } from './modules/invoices/invoices.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { SettlementsModule } from './modules/settlements/settlements.module';
import { ExpensesModule } from './modules/expenses/expenses.module';
import { RequestsModule } from './modules/requests/requests.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ReportsModule } from './modules/reports/reports.module';
@Module({ imports: [PlatformModule, AuthModule, SettingsModule, FilesModule, HealthModule, BranchesModule, RoomsModule, RoomAssetsModule, TenantsModule, ContractsModule, ServicesModule, MetersModule, InvoicesModule, PaymentsModule, SettlementsModule, ExpensesModule, RequestsModule, NotificationsModule, ReportsModule] })
export class AppModule {}
