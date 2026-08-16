export interface IngredientBreakdown {
  name: string;
  estimatedGrams: number;
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
}

export interface FoodAnalysisData {
  dishName: string;
  description: string;
  portionEstimated: string;
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  fiberGrams: number;
  sugarGrams?: number;
  sodiumMg?: number;
  ingredients: IngredientBreakdown[];
  dietaryTags: string[]; // e.g. ["High Protein", "Keto Friendly", "Gluten Free"]
  healthSummary: string;
  confidenceScore: 'high' | 'medium' | 'low';
}

export interface FoodAnalysisResponse {
  success: boolean;
  message: string;
  timestamp: string;
  userComments?: string;
  imageUrl?: string;
  imageFileName?: string;
  nutrition: FoodAnalysisData;
  googleSheetsSaved: boolean;
  googleSheetTab?: string;
  googleSheetsError?: string;
}
