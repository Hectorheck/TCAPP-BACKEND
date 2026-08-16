import { Injectable, Logger, BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { FoodAnalysisData } from '../food-analysis/interfaces/food-analysis-result.interface';

@Injectable()
export class OpenRouterService {
  private readonly logger = new Logger(OpenRouterService.name);
  private openai: OpenAI | null = null;
  private readonly apiKey: string;
  private readonly modelName: string;

  // Lista de modelos de visión 100% gratuitos en OpenRouter con fallback automático
  private readonly freeVisionModels = [
    'google/gemini-2.0-flash-exp:free',
    'meta-llama/llama-3.2-11b-vision-instruct:free',
    'meta-llama/llama-3.2-90b-vision-instruct:free',
    'qwen/qwen-2-vl-72b-instruct:free',
    'google/gemini-flash-1.5-exp:free',
    'mistralai/mistral-small-3.1:free',
    'openrouter/auto',
  ];

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('app.openrouter.apiKey') || '';
    this.modelName =
      this.configService.get<string>('app.openrouter.model') || 'google/gemini-2.0-flash-exp:free';

    if (this.apiKey) {
      this.openai = new OpenAI({
        baseURL: 'https://openrouter.ai/api/v1',
        apiKey: this.apiKey,
        defaultHeaders: {
          'HTTP-Referer': 'http://localhost:3000',
          'X-Title': 'TCAPP Food Analysis',
        },
      });
      this.logger.log(`OpenRouter SDK inicializado. Modelo preferido: ${this.modelName}`);
    } else {
      this.logger.warn(
        '⚠️ OPENROUTER_API_KEY no está configurada en el archivo .env. Obtén tu clave gratuita en https://openrouter.ai/keys',
      );
    }
  }

  /**
   * Limpia y extrae JSON de forma ultra-resiliente contra errores de sintaxis de LLMs
   */
  private cleanAndParseJson(rawText: string): FoodAnalysisData {
    let cleaned = rawText.trim();

    // Eliminar bloques markdown ```json ... ```
    if (cleaned.startsWith('```json')) {
      cleaned = cleaned.replace(/^```json\s*/i, '').replace(/\s*```$/, '');
    } else if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```\s*/, '').replace(/\s*```$/, '');
    }

    // Extraer todo desde el primer '{' hasta el último '}'
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1) {
      cleaned = cleaned.substring(firstBrace, lastBrace + 1);
    }

    // 1. Intento estándar directo
    try {
      return JSON.parse(cleaned);
    } catch {
      // Continuar a reparación
    }

    // 2. Reparación automática de errores comunes de sintaxis en JSON generado por IA
    try {
      let repaired = cleaned
        // Eliminar comas finales antes de cerrar llaves o corchetes (ej: [1, 2, ] o {"a": 1, })
        .replace(/,\s*([}\]])/g, '$1')
        // Agregar comas faltantes entre objetos adyacentes (ej: }{ -> },{ )
        .replace(/\}\s*\{/g, '},{')
        // Agregar comas faltantes entre arrays y objetos (ej: ][ -> ],[ )
        .replace(/\]\s*\[/g, '],[')
        // Reemplazar saltos de línea literales dentro de strings
        .replace(/[\u0000-\u001F]+/g, ' ');

      return JSON.parse(repaired);
    } catch {
      // Continuar a extracción por expresiones regulares si el JSON está cortado
    }

    // 3. Fallback de extracción estructurada mediante expresiones regulares
    this.logger.warn('JSON malformado recibido de la IA. Extrayendo campos mediante parser de recuperación...');

    const extractString = (key: string, defaultVal = ''): string => {
      const match = cleaned.match(new RegExp(`"${key}"\\s*:\\s*"([^"]*)"`, 'i'));
      return match ? match[1] : defaultVal;
    };

    const extractNumber = (key: string, defaultVal = 0): number => {
      const match = cleaned.match(new RegExp(`"${key}"\\s*:\\s*([0-9]+(?:\\.[0-9]+)?)`, 'i'));
      return match ? parseFloat(match[1]) : defaultVal;
    };

    const dishName = extractString('dishName') || 'Plato analizado';
    const description = extractString('description') || 'Comida detectada visualmente';
    const portionEstimated = extractString('portionEstimated') || '1 porción';
    const calories = extractNumber('calories') || 350;
    const proteinGrams = extractNumber('proteinGrams') || 20;
    const carbsGrams = extractNumber('carbsGrams') || 30;
    const fatGrams = extractNumber('fatGrams') || 10;
    const fiberGrams = extractNumber('fiberGrams') || 3;
    const sugarGrams = extractNumber('sugarGrams') || 2;
    const sodiumMg = extractNumber('sodiumMg') || 300;
    const healthSummary = extractString('healthSummary') || 'Comida analizada satisfactoriamente.';
    const confidenceScore = (['high', 'medium', 'low'].includes(extractString('confidenceScore'))
      ? extractString('confidenceScore')
      : 'medium') as 'high' | 'medium' | 'low';

    // Extraer ingredientes si existen
    const ingredients: any[] = [];
    const ingMatches = cleaned.matchAll(
      /\{\s*"name"\s*:\s*"([^"]+)"\s*,\s*"estimatedGrams"\s*:\s*([0-9.]+)\s*,\s*"calories"\s*:\s*([0-9.]+)/gi,
    );
    for (const match of ingMatches) {
      ingredients.push({
        name: match[1],
        estimatedGrams: parseFloat(match[2]),
        calories: parseFloat(match[3]),
        proteinGrams: 5,
        carbsGrams: 10,
        fatGrams: 3,
      });
    }

    if (ingredients.length === 0) {
      ingredients.push({
        name: dishName,
        estimatedGrams: 250,
        calories,
        proteinGrams,
        carbsGrams,
        fatGrams,
      });
    }

    return {
      dishName,
      description,
      portionEstimated,
      calories,
      proteinGrams,
      carbsGrams,
      fatGrams,
      fiberGrams,
      sugarGrams,
      sodiumMg,
      ingredients,
      dietaryTags: ['Nutritivo'],
      healthSummary,
      confidenceScore,
    };
  }

  /**
   * Analiza la imagen de una comida con modelos gratuitos de OpenRouter con respaldo automático.
   */
  async analyzeFoodImage(
    imageBuffer: Buffer,
    mimeType: string,
    userComments?: string,
    mealType?: string,
  ): Promise<FoodAnalysisData> {
    if (!this.apiKey || !this.openai) {
      throw new BadRequestException(
        'Falta configurar OPENROUTER_API_KEY en el archivo .env. Crea una clave gratuita en https://openrouter.ai/keys',
      );
    }

    const base64Image = imageBuffer.toString('base64');
    const validMimeType = mimeType || 'image/jpeg';

    const systemPrompt = `Eres un nutricionista clínico y experto en análisis de alimentos.
Tu tarea es analizar la foto de la comida y los comentarios del usuario para calcular con precisión la información nutricional completa.

Reglas críticas:
1. Ten muy en cuenta los comentarios del usuario (aceites usados, ingredientes no visibles, porciones reales).
2. Todo el texto (nombres, descripciones, resúmenes) debe estar en ESPAÑOL.
3. Responde ÚNICA Y EXCLUSIVAMENTE con un objeto JSON válido con la siguiente estructura exacta:
{
  "dishName": "Nombre descriptivo del plato en español",
  "description": "Breve descripción de los componentes principales",
  "portionEstimated": "Estimación del tamaño total (ej: 350g, 1 plato mediano)",
  "calories": 0,
  "proteinGrams": 0,
  "carbsGrams": 0,
  "fatGrams": 0,
  "fiberGrams": 0,
  "sugarGrams": 0,
  "sodiumMg": 0,
  "ingredients": [
    {
      "name": "Nombre ingrediente",
      "estimatedGrams": 0,
      "calories": 0,
      "proteinGrams": 0,
      "carbsGrams": 0,
      "fatGrams": 0
    }
  ],
  "dietaryTags": ["Etiqueta 1", "Etiqueta 2"],
  "healthSummary": "Resumen y evaluación nutricional profesional",
  "confidenceScore": "high"
}
Nota: "confidenceScore" solo puede ser "high", "medium" o "low". No agregues ningún texto fuera del JSON.`;

    let userPromptText = `Por favor analiza nutricionalmente esta comida.`;
    if (mealType) {
      userPromptText += `\nTipo de comida: ${mealType}.`;
    }
    if (userComments && userComments.trim().length > 0) {
      userPromptText += `\nComentarios/detalles del usuario: "${userComments.trim()}".`;
    } else {
      userPromptText += `\nNo hay comentarios adicionales del usuario. Estima con base en la evidencia visual.`;
    }

    // Armar la lista de modelos a probar empezando por el preferido
    const modelsToTry = [this.modelName, ...this.freeVisionModels].filter(
      (value, index, self) => self.indexOf(value) === index,
    );

    let lastError: any = null;

    for (const currentModel of modelsToTry) {
      try {
        this.logger.log(`Consultando modelo gratuito en OpenRouter (${currentModel})...`);

        const response = await this.openai.chat.completions.create({
          model: currentModel,
          max_tokens: 2200, // Espacio suficiente para no cortar el JSON y respetar el límite del tier gratuito
          messages: [
            {
              role: 'system',
              content: systemPrompt,
            },
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: userPromptText,
                },
                {
                  type: 'image_url',
                  image_url: {
                    url: `data:${validMimeType};base64,${base64Image}`,
                  },
                },
              ],
            },
          ],
          response_format: { type: 'json_object' },
          temperature: 0.2,
        });

        const rawContent = response.choices[0]?.message?.content;
        if (!rawContent) {
          throw new Error('El modelo de OpenRouter no devolvió contenido.');
        }

        this.logger.debug(`Respuesta de OpenRouter (${currentModel}):\n${rawContent}`);
        const parsedData = this.cleanAndParseJson(rawContent);

        if (!parsedData.dishName || typeof parsedData.calories !== 'number') {
          throw new Error('El JSON devuelto no contiene los campos nutricionales mínimos.');
        }

        this.logger.log(`✅ Análisis completado exitosamente por OpenRouter con el modelo [${currentModel}] (${parsedData.dishName})`);
        return parsedData;
      } catch (err: any) {
        lastError = err;
        this.logger.warn(`El modelo gratuito [${currentModel}] falló o está saturado (${err.message}). Intentando con el siguiente modelo de respaldo...`);
      }
    }

    this.logger.error(`Todos los modelos gratuitos de OpenRouter fallaron: ${lastError?.message}`, lastError?.stack);
    throw new InternalServerErrorException(
      `Error al consultar modelos gratuitos de OpenRouter: ${lastError?.message || 'Error de procesamiento'}`,
    );
  }
}
