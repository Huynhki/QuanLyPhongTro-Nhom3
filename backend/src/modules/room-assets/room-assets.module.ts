import { Module } from '@nestjs/common';
import { RoomAssetsController } from './room-assets.controller';
import { RoomAssetsService } from './room-assets.service';
@Module({ controllers: [RoomAssetsController], providers: [RoomAssetsService] })
export class RoomAssetsModule {}
