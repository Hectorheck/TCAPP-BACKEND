import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { google, sheets_v4 } from 'googleapis';
import * as fs from 'fs';
import { FoodAnalysisData } from '../food-analysis/interfaces/food-analysis-result.interface';

@Injectable()
export class GoogleSheetsService {
  private readonly logger = new Logger(GoogleSheetsService.name);
  private sheetsClient: sheets_v4.Sheets | null = null;
  private readonly sheetId: string;
  private isConfigured = false;
  private initializedTabs = new Set<string>();

  constructor(private readonly configService: ConfigService) {
    const rawSheetId = this.configService.get<string>('app.googleSheets.sheetId') || '';
    // Extrae el ID puro si el usuario pegó la URL completa o con sufijos como /edit?gid=0#gid=0
    this.sheetId = rawSheetId.replace(/\/edit.*$/, '').split('/d/').pop()?.trim() || '';
    this.initializeClient();
  }

  private initializeClient(): void {
    const serviceAccountEmail = this.configService.get<string>('app.googleSheets.serviceAccountEmail');
    const privateKey = this.configService.get<string>('app.googleSheets.privateKey');
    const credentialsPath = this.configService.get<string>('app.googleSheets.credentialsPath');

    try {
      let auth;

      if (credentialsPath && fs.existsSync(credentialsPath)) {
        this.logger.log(`Cargando credenciales de Google Sheets desde archivo: ${credentialsPath}`);
        auth = new google.auth.GoogleAuth({
          keyFile: credentialsPath,
          scopes: ['https://www.googleapis.com/auth/spreadsheets'],
        });
      } else if (serviceAccountEmail && privateKey) {
        this.logger.log(`Cargando credenciales de Google Sheets desde variables de entorno (${serviceAccountEmail})`);
        auth = new google.auth.JWT({
          email: serviceAccountEmail,
          key: privateKey,
          scopes: ['https://www.googleapis.com/auth/spreadsheets'],
        });
      } else {
        this.logger.warn(
          '⚠️ Credenciales de Google Sheets no configuradas en .env. El guardado en hojas de cálculo estará inactivo.',
        );
        this.isConfigured = false;
        return;
      }

      this.sheetsClient = google.sheets({ version: 'v4', auth });
      this.isConfigured = true;
      this.logger.log('Cliente de Google Sheets inicializado correctamente.');
    } catch (error: any) {
      this.logger.error(`Error al inicializar el cliente de Google Sheets: ${error.message}`);
      this.isConfigured = false;
    }
  }

  /**
   * Obtiene la fecha actual formateada en YYYY-MM-DD para el nombre de la pestaña.
   */
  private getTodayTabName(dateObj: Date = new Date()): string {
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, '0');
    const day = String(dateObj.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /**
   * Verifica si la pestaña del día existe en Google Sheets.
   * Si no existe, la crea dinámicamente con la fila 1 congelada e inserta los encabezados.
   */
  private async ensureDayTab(tabName: string): Promise<void> {
    if (!this.isConfigured || !this.sheetsClient || !this.sheetId) {
      return;
    }

    if (this.initializedTabs.has(tabName)) {
      return;
    }

    try {
      // 1. Obtener la lista de todas las pestañas existentes en el documento
      const spreadsheet = await this.sheetsClient.spreadsheets.get({
        spreadsheetId: this.sheetId,
      });

      const existingSheets = spreadsheet.data.sheets || [];
      const sheetExists = existingSheets.some(
        (s) => s.properties?.title?.toLowerCase() === tabName.toLowerCase(),
      );

      // 2. Si la pestaña no existe, la creamos
      if (!sheetExists) {
        this.logger.log(`Creando nueva pestaña para el día: "${tabName}"...`);

        await this.sheetsClient.spreadsheets.batchUpdate({
          spreadsheetId: this.sheetId,
          requestBody: {
            requests: [
              {
                addSheet: {
                  properties: {
                    title: tabName,
                    gridProperties: {
                      frozenRowCount: 1, // Congela la fila de encabezados
                    },
                  },
                },
              },
            ],
          },
        });

        // 3. Escribir los encabezados en la nueva pestaña
        const headers = [
          'Hora',
          'Tipo de Comida',
          'Comentarios Usuario',
          'Plato / Alimento',
          'Descripción',
          'Porción Estimada',
          'Calorías (kcal)',
          'Proteínas (g)',
          'Carbohidratos (g)',
          'Grasas (g)',
          'Fibra (g)',
          'Azúcar (g)',
          'Sodio (mg)',
          'Ingredientes Desglosados',
          'Etiquetas Nutricionales',
          'Resumen Nutricional',
          'Confianza IA',
          'Imagen / Archivo',
        ];

        await this.sheetsClient.spreadsheets.values.update({
          spreadsheetId: this.sheetId,
          range: `'${tabName}'!A1:R1`,
          valueInputOption: 'USER_ENTERED',
          requestBody: {
            values: [headers],
          },
        });

        this.logger.log(`Encabezados inicializados con éxito en la pestaña "${tabName}".`);
      }

      this.initializedTabs.add(tabName);
    } catch (error: any) {
      this.logger.warn(`Error al verificar o crear la pestaña "${tabName}": ${error.message}`);
    }
  }

  /**
   * Agrega un registro nutricional en la pestaña correspondiente a la fecha de la comida.
   */
  async appendFoodRecord(params: {
    timestamp: string;
    mealType?: string;
    userComments?: string;
    nutrition: FoodAnalysisData;
    imageUrlOrPath?: string;
    customDate?: Date;
  }): Promise<{ success: boolean; tabName?: string; error?: string }> {
    if (!this.isConfigured || !this.sheetsClient || !this.sheetId) {
      const msg = 'Google Sheets no está configurado en .env (faltan credenciales o GOOGLE_SHEET_ID).';
      this.logger.warn(msg);
      return { success: false, error: msg };
    }

    try {
      const dateObj = params.customDate || new Date(params.timestamp);
      const dayTabName = this.getTodayTabName(dateObj);

      // Asegurar que la pestaña de este día exista y tenga encabezados
      await this.ensureDayTab(dayTabName);

      const { mealType, userComments, nutrition, imageUrlOrPath } = params;

      // Formato de hora legible (ej: "14:30:15")
      const timeString = dateObj.toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      // Formatear desglose de ingredientes en texto legible
      const ingredientsText = nutrition.ingredients
        ?.map(
          (ing) =>
            `• ${ing.name}: ${ing.estimatedGrams}g (${ing.calories} kcal, P:${ing.proteinGrams}g, C:${ing.carbsGrams}g, G:${ing.fatGrams}g)`,
        )
        .join('\n') || '';

      const tagsText = nutrition.dietaryTags?.join(', ') || '';

      // Formato para la imagen en Google Sheets
      let imageCell = imageUrlOrPath || 'Sin imagen';
      if (imageUrlOrPath && imageUrlOrPath.startsWith('http')) {
        imageCell = `=IMAGE("${imageUrlOrPath}")`;
      }

      const rowValues = [
        timeString,
        mealType || 'General',
        userComments || 'Sin comentarios',
        nutrition.dishName,
        nutrition.description,
        nutrition.portionEstimated,
        nutrition.calories,
        nutrition.proteinGrams,
        nutrition.carbsGrams,
        nutrition.fatGrams,
        nutrition.fiberGrams,
        nutrition.sugarGrams || 0,
        nutrition.sodiumMg || 0,
        ingredientsText,
        tagsText,
        nutrition.healthSummary,
        nutrition.confidenceScore,
        imageCell,
      ];

      await this.sheetsClient.spreadsheets.values.append({
        spreadsheetId: this.sheetId,
        range: `'${dayTabName}'!A:R`,
        valueInputOption: 'USER_ENTERED',
        insertDataOption: 'INSERT_ROWS',
        requestBody: {
          values: [rowValues],
        },
      });

      this.logger.log(`✅ Fila agregada en pestaña [${dayTabName}] para plato "${nutrition.dishName}"`);
      return { success: true, tabName: dayTabName };
    } catch (error: any) {
      this.logger.error(`Error guardando en Google Sheets: ${error.message}`, error.stack);
      return {
        success: false,
        error: `Error al interactuar con Google Sheets API: ${error.message}`,
      };
    }
  }
}
