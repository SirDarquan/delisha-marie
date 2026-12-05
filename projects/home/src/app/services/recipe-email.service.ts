import { DOCUMENT, inject, Service } from '@angular/core';
import { Api } from './api';

export interface SendRecipePayload {
  email: string;
  recipeSlug?: string;
  recipeTitle?: string;
  recipeUrl?: string;
  recipeImage?: string;
  recipeDescription?: string;
  subscribeNewsletter?: boolean;
}

export interface SendRecipeEventDetail {
  email: string;
  subscribeNewsletter?: boolean;
  recipeSlug?: string;
  resolve?: () => void;
  reject?: (reason?: unknown) => void;
}

export interface SendRecipeResponse {
  success: boolean;
  message: string;
  data?: unknown;
}

@Service()
export class RecipeEmailService {
  private readonly api = inject(Api);
  private readonly document = inject(DOCUMENT);

  async sendRecipe(payload: SendRecipePayload): Promise<SendRecipeResponse> {
    return this.api.post<SendRecipeResponse>('/send-recipe', payload);
  }

  async handleSendRecipeEvent(event: CustomEvent<SendRecipeEventDetail>): Promise<void> {
    if (!event.detail) {
      return;
    }
    const { resolve, reject, ...detail } = event.detail;
    const slugMatch = /\/recipe\/([^/?#]+)/.exec(
      this.document.defaultView?.location.pathname ?? '',
    );
    const payload: SendRecipePayload =
      !detail.recipeSlug && slugMatch?.[1]
        ? { ...detail, recipeSlug: decodeURIComponent(slugMatch[1]) }
        : detail;
    try {
      await this.sendRecipe(payload);
      resolve?.();
    } catch (err) {
      reject?.(err);
    }
  }
}
