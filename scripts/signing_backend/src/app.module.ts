import { Module } from '@nestjs/common';
import { TransactionsController } from './app.controller';
import { AppService } from './app.service';

@Module({
  imports: [],
  controllers: [TransactionsController],
  providers: [AppService],
})
export class AppModule {}
