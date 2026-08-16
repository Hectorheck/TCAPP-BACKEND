# TCAPP Backend - Análisis Nutricional con OpenRouter (Modelos Gratuitos) y Google Sheets

Backend en **NestJS** diseñado para recibir una fotografía de un plato de comida y comentarios del usuario, analizarlo mediante **modelos de visión 100% gratuitos a través de OpenRouter** (Gemini Flash, Llama 3.2 Vision, Qwen 2 VL), extraer un desglose nutricional estructurado (calorías, macronutrientes, micronutrientes, desglose de ingredientes) y guardar automáticamente el registro con la imagen en una hoja de cálculo de **Google Sheets**.

---

## 🚀 Características Principales

- **NestJS + TypeScript**: Estructura modular, limpia y tipada.
- **OpenRouter (Modelos Gratuitos con Auto-Fallback)**:
  - Soporte para múltiples modelos de visión gratuitos:
    - `google/gemini-2.0-flash-exp:free` *(Predeterminado)*
    - `meta-llama/llama-3.2-11b-vision-instruct:free`
    - `meta-llama/llama-3.2-90b-vision-instruct:free`
    - `qwen/qwen-2-vl-72b-instruct:free`
    - `mistralai/mistral-small-3.1:free`
  - **Fallback inteligente**: Si un modelo gratuito está saturado o con límite de tasa, el sistema prueba automáticamente el siguiente modelo de la lista hasta obtener respuesta.
  - Sanitizador de JSON robusto para extraer datos nutricionales sin importar el formato.
- **Google Sheets API v4 (Pestañas automáticas por día)**:
  - **Organización por día**: Cada día genera automáticamente su propia pestaña con formato de fecha (ej: `2026-08-15`, `2026-08-16`).
  - Si la pestaña del día aún no existe, el backend la crea automáticamente en tu documento y le inserta los encabezados con la fila 1 congelada.
  - Sincroniza cada comida con su hora, desglose de ingredientes, calorías, macronutrientes y la foto mediante la fórmula `=IMAGE("url")`.
- **Swagger / OpenAPI**: Interfaz gráfica en `/docs` para probar subidas de fotos y ver los resultados en vivo.
- **Almacenamiento Local de Imágenes**: Guarda las imágenes en `/uploads` y las sirve públicamente.

---

## ⚙️ Configuración del Entorno (`.env`)

Abre el archivo [`.env`](file:///C:/Users/xikit/Desktop/TCAPP/TCAPP-BACKEND/.env) y configura tu API Key de OpenRouter:

```env
PORT=3000
BASE_URL=http://localhost:3000

# 1. OpenRouter API Key (Obtén tu clave gratis en https://openrouter.ai/keys)
OPENROUTER_API_KEY=sk-or-v1-TU_CLAVE_AQUI
OPENROUTER_MODEL=google/gemini-2.0-flash-exp:free

# 2. Configuración de Google Sheets
GOOGLE_SHEET_ID=1QiIcj-8c7C0tbcE4C8KPsh6pEepqpZ-xtJdzhdOWSwY
GOOGLE_SHEET_TAB_NAME=Comidas

# 3. Credenciales de la Service Account de Google Cloud
GOOGLE_SERVICE_ACCOUNT_EMAIL=tcapp-test@gen-lang-client-0835313929.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```

---

## 🔑 Cómo Obtener tu API Key de OpenRouter (100% Gratis)

1. Entra en: **[https://openrouter.ai/keys](https://openrouter.ai/keys)**
2. Inicia sesión con tu cuenta de Google o GitHub.
3. Haz clic en **Create Key**, ponle un nombre (ej: `tcapp`) y copia la clave generada (empieza por `sk-or-v1-...`).
4. Pégala en `OPENROUTER_API_KEY` en tu archivo [`.env`](file:///C:/Users/xikit/Desktop/TCAPP/TCAPP-BACKEND/.env).
5. ¡No necesitas añadir tarjeta ni recargar créditos para usar los modelos `:free`!

---

## 🏃‍♂️ Cómo Iniciar el Servidor

```bash
# Modo desarrollo con recarga automática
npm run start:dev

# Compilar proyecto
npm run build

# Modo producción
npm run start:prod
```

---

## 🧪 Cómo Probar la API

Abre en tu navegador: **`http://localhost:3000/docs`**
1. Despliega el endpoint `POST /api/food/analyze`.
2. Haz clic en **Try it out**.
3. Selecciona una foto de comida (`image`), escribe comentarios opcionales (ej: *"Pechuga a la plancha con arroz blanco y ensalada"*).
4. Haz clic en **Execute** y verás la respuesta nutricional procesada y la fila agregada automáticamente en tu Google Sheets.