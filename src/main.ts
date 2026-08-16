import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import * as express from 'express';
import * as path from 'path';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  const configService = app.get(ConfigService);
  const port = configService.get<number>('app.port') || 3000;

  // Habilitar CORS
  app.enableCors({
    origin: '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    allowedHeaders: 'Content-Type, Accept, Authorization',
  });

  // Validación global de DTOs
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  // Servir archivos estáticos de la carpeta uploads
  const uploadsPath = path.join(process.cwd(), 'uploads');
  app.use('/uploads', express.static(uploadsPath));

  // Configuración de Documentación Swagger / OpenAPI
  const config = new DocumentBuilder()
    .setTitle('TCAPP - Food Nutrition Analysis API')
    .setDescription(
      'API Backend construida con NestJS para análisis de imágenes de comida con modelos de visión gratuitos en OpenRouter (Gemini Flash, Llama 3.2 Vision, Qwen 2 VL) y persistencia automática en Google Sheets.',
    )
    .setVersion('1.0')
    .addTag('Análisis Nutricional')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);

  await app.listen(port);

  logger.log(`🚀 Servidor ejecutándose en: http://localhost:${port}`);
  logger.log(`📚 Documentación Swagger interactiva: http://localhost:${port}/docs`);
  logger.log(`🥑 Endpoint principal: POST http://localhost:${port}/api/food/analyze`);
}

bootstrap();
