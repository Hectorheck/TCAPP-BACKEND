import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFile,
  Body,
  HttpStatus,
  HttpCode,
  ParseFilePipeBuilder,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiConsumes,
  ApiBody,
  ApiResponse,
} from '@nestjs/swagger';
import { FoodAnalysisService } from './food-analysis.service';
import { AnalyzeFoodDto } from './dto/analyze-food.dto';
import { FoodAnalysisResponse } from './interfaces/food-analysis-result.interface';

@ApiTags('Análisis Nutricional')
@Controller('api/food')
export class FoodAnalysisController {
  constructor(private readonly foodAnalysisService: FoodAnalysisService) {}

  @Post('analyze')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Analizar foto de comida y registrar en Google Sheets',
    description:
      'Recibe una fotografía de una comida junto con comentarios opcionales del usuario, utiliza Google Gemini para calcular calorías y macronutrientes estructurados y guarda automáticamente la información en Google Sheets.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        image: {
          type: 'string',
          format: 'binary',
          description: 'Archivo de imagen de la comida (JPG, PNG, WEBP, HEIC)',
        },
        comments: {
          type: 'string',
          description: 'Comentarios del usuario sobre la comida (ingredientes no visibles, porciones, aceite, etc.)',
          example: 'Pechuga a la plancha 150g, arroz blanco 1 taza y ensalada con una cucharadita de aceite de oliva.',
        },
        mealType: {
          type: 'string',
          description: 'Momento del día (Desayuno, Almuerzo, Cena, Snack)',
          example: 'Almuerzo',
        },
      },
      required: ['image'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Comida analizada correctamente.',
  })
  @ApiResponse({
    status: 400,
    description: 'Petición inválida o imagen faltante / formato no soportado.',
  })
  @ApiResponse({
    status: 500,
    description: 'Error interno en Google Gemini o Google Sheets.',
  })
  @UseInterceptors(
    FileInterceptor('image', {
      limits: {
        fileSize: 10 * 1024 * 1024, // Límite de 10 MB
      },
    }),
  )
  async analyzeFood(
    @UploadedFile(
      new ParseFilePipeBuilder()
        .addMaxSizeValidator({ maxSize: 10 * 1024 * 1024 })
        .build({
          errorHttpStatusCode: HttpStatus.BAD_REQUEST,
          fileIsRequired: true,
        }),
    )
    file: Express.Multer.File,
    @Body() dto: AnalyzeFoodDto,
  ): Promise<FoodAnalysisResponse> {
    return this.foodAnalysisService.processFoodAnalysis(file, dto);
  }
}
