import { registerAs } from '@nestjs/config';

export default registerAs('app', () => ({
  port: parseInt(process.env.PORT || '3000', 10),
  baseUrl: process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`,
  openrouter: {
    apiKey: process.env.OPENROUTER_API_KEY || '',
    model: process.env.OPENROUTER_MODEL || 'google/gemini-2.0-flash-exp:free',
  },
  googleSheets: {
    sheetId: process.env.GOOGLE_SHEET_ID || '',
    tabName: process.env.GOOGLE_SHEET_TAB_NAME || 'Comidas',
    serviceAccountEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '',
    privateKey: (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    credentialsPath: process.env.GOOGLE_CREDENTIALS_PATH || '',
  },
}));
