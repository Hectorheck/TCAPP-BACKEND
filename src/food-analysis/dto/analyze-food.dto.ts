import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class AnalyzeFoodDto {
  @ApiPropertyOptional({
    description: 'Comentarios adicionales del usuario sobre la comida (ej: ingredientes no visibles, aceite usado, porción consumida, etc.)',
    example: 'Pollo a la plancha con arroz blanco y ensalada de aguacate. Usé una cucharada de aceite de oliva.',
  })
  @IsOptional()
  @IsString()
  comments?: string;

  @ApiPropertyOptional({
    description: 'Tipo de comida (Desayuno, Almuerzo, Cena, Snack)',
    example: 'Almuerzo',
  })
  @IsOptional()
  @IsString()
  mealType?: string;
}
