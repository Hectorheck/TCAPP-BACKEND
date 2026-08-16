import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { OpenRouterService } from '../openrouter/openrouter.service';
import { GoogleSheetsService } from '../google-sheets/google-sheets.service';
import { AnalyzeFoodDto } from './dto/analyze-food.dto';
import { FoodAnalysisResponse, FoodAnalysisData } from './interfaces/food-analysis-result.interface';

@Injectable()
export class FoodAnalysisService {
  private readonly logger = new Logger(FoodAnalysisService.name);
  private readonly uploadsDir = path.join(process.cwd(), 'uploads');
  private readonly baseUrl: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly openRouterService: OpenRouterService,
    private readonly googleSheetsService: GoogleSheetsService,
  ) {
    this.baseUrl = this.configService.get<string>('app.baseUrl') || 'http://localhost:3000';

    if (!fs.existsSync(this.uploadsDir)) {
      fs.mkdirSync(this.uploadsDir, { recursive: true });
    }
  }

  /**
   * Procesa la imagen, consulta a modelos gratuitos de OpenRouter y persiste el resultado en Google Sheets.
   */
  async processFoodAnalysis(
    file: Express.Multer.File,
    dto: AnalyzeFoodDto,
  ): Promise<FoodAnalysisResponse> {
    if (!file) {
      throw new BadRequestException('Se requiere una imagen en el campo "image" (multipart/form-data).');
    }

    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException(
        `Formato de imagen no soportado (${file.mimetype}). Utiliza JPEG, PNG, WEBP o GIF.`,
      );
    }

    const timestamp = new Date().toISOString();

    // 1. Guardar la imagen localmente para poder servirla estáticamente
    const fileExtension = path.extname(file.originalname) || '.jpg';
    const filename = `food_${Date.now()}_${Math.random().toString(36).substring(2, 8)}${fileExtension}`;
    const filePath = path.join(this.uploadsDir, filename);

    fs.writeFileSync(filePath, file.buffer);
    const imageUrl = `${this.baseUrl}/uploads/${filename}`;
    this.logger.log(`Imagen guardada localmente en: ${filePath}`);

    // 2. Analizar la imagen con OpenRouter (usando modelos gratuitos con fallback)
    this.logger.log('Iniciando análisis nutricional con OpenRouter...');
    const nutritionData: FoodAnalysisData = await this.openRouterService.analyzeFoodImage(
      file.buffer,
      file.mimetype,
      dto.comments,
      dto.mealType,
    );

    // 3. Guardar el registro en Google Sheets
    this.logger.log('Guardando datos en Google Sheets...');
    const sheetsResult = await this.googleSheetsService.appendFoodRecord({
      timestamp,
      mealType: dto.mealType,
      userComments: dto.comments,
      nutrition: nutritionData,
      imageUrlOrPath: imageUrl,
    });

    return {
      success: true,
      message: 'Comida analizada exitosamente con OpenRouter',
      timestamp,
      userComments: dto.comments,
      imageUrl,
      imageFileName: filename,
      nutrition: nutritionData,
      googleSheetsSaved: sheetsResult.success,
      googleSheetTab: sheetsResult.tabName,
      googleSheetsError: sheetsResult.error,
    };
  }
}
