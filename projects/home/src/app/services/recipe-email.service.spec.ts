import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Api } from './api';
import { RecipeEmailService, SendRecipeEventDetail } from './recipe-email.service';

describe('RecipeEmailService', () => {
  let service: RecipeEmailService;
  let api: Api;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        RecipeEmailService,
        {
          provide: Api,
          useValue: {
            post: vi.fn().mockResolvedValue({ success: true, message: 'It submitted!' }),
          },
        },
      ],
    });

    service = TestBed.inject(RecipeEmailService);
    api = TestBed.inject(Api);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should call api.post with /send-recipe and payload', async () => {
    const payload = {
      email: 'test@example.com',
      recipeSlug: 'garlic-salmon',
    };
    await service.sendRecipe(payload);
    expect(api.post).toHaveBeenCalledWith('/send-recipe', payload);
  });

  it('should handle custom event and resolve on success', async () => {
    const resolve = vi.fn();
    const reject = vi.fn();
    const event = new CustomEvent('sendRecipe', {
      detail: {
        email: 'test@example.com',
        recipeSlug: 'garlic-salmon',
        resolve,
        reject,
      },
    });

    await service.handleSendRecipeEvent(event);

    expect(api.post).toHaveBeenCalledWith('/send-recipe', {
      email: 'test@example.com',
      recipeSlug: 'garlic-salmon',
    });
    expect(resolve).toHaveBeenCalled();
    expect(reject).not.toHaveBeenCalled();
  });

  it('should handle custom event and reject on failure', async () => {
    vi.spyOn(api, 'post').mockRejectedValueOnce(new Error('Network error'));
    const resolve = vi.fn();
    const reject = vi.fn();
    const event = new CustomEvent('sendRecipe', {
      detail: {
        email: 'test@example.com',
        resolve,
        reject,
      },
    });

    await service.handleSendRecipeEvent(event);

    expect(resolve).not.toHaveBeenCalled();
    expect(reject).toHaveBeenCalledWith(expect.any(Error));
  });

  it('should derive recipeSlug from current /recipe/:slug pathname when omitted', async () => {
    const win = TestBed.inject(DOCUMENT).defaultView!;
    const originalPath = win.location.pathname;
    win.history.pushState({}, '', '/recipe/garlic-butter-salmon');
    try {
      const resolve = vi.fn();
      const event = new CustomEvent('sendRecipe', {
        detail: {
          email: 'test@example.com',
          subscribeNewsletter: true,
          resolve,
        },
      });

      await service.handleSendRecipeEvent(event);

      expect(api.post).toHaveBeenCalledWith('/send-recipe', {
        email: 'test@example.com',
        subscribeNewsletter: true,
        recipeSlug: 'garlic-butter-salmon',
      });
      expect(resolve).toHaveBeenCalled();
    } finally {
      win.history.pushState({}, '', originalPath);
    }
  });

  it('should ignore custom event when detail is missing', async () => {
    const event = new CustomEvent<SendRecipeEventDetail>('sendRecipe');

    await service.handleSendRecipeEvent(event);

    expect(api.post).not.toHaveBeenCalled();
  });
});
