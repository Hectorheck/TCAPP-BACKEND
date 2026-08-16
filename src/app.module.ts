import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import configuration from './config/configuration';
import { OpenRouterModule } from './openrouter/openrouter.module';
import { GoogleSheetsModule } from './google-sheets/google-sheets.module';
import { FoodAnalysisModule } from './food-analysis/food-analysis.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: ['.env', '.env.local'],
    }),
    OpenRouterModule,
    GoogleSheetsModule,
    FoodAnalysisModule,
  ],
})
export class AppModule {}
