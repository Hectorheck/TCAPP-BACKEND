import { Module } from '@nestjs/common';
import { FoodAnalysisController } from './food-analysis.controller';
import { FoodAnalysisService } from './food-analysis.service';
import { OpenRouterModule } from '../openrouter/openrouter.module';
import { GoogleSheetsModule } from '../google-sheets/google-sheets.module';

@Module({
  imports: [OpenRouterModule, GoogleSheetsModule],
  controllers: [FoodAnalysisController],
  providers: [FoodAnalysisService],
})
export class FoodAnalysisModule {}
