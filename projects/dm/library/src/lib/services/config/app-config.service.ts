import { HttpClient } from '@angular/common/http';
import { inject, makeStateKey, Service, signal, TransferState } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { type AppEnvironment } from '../../utils/environment';
import { AppPlugin } from '../plugins/plugin.token';
import { TagManagerConfig } from '../tag-manager/tag-manager.config';

export interface AppConfig {
  GoogleTagManager?: TagManagerConfig & {
    gtm_auth?: string;
    gtm_preview?: string;
    gtm_resource_path?: string;
    gtm_csp_none?: string;
    gtm_mode?: string;
  };

  Sentry?: {
    dsn: string;
    tracesSampleRate: number;
    tracePropagationTargets: string[];
    replaySessionSampleRate?: number;
    replaysOnErrorSampleRate?: number;
    environment?: string;
    release?: string;
    debug?: boolean;
  };

  KitchenHome?: {
    featuredRecipes: string[];
    kitchen_about: string;
    sidebar_about: string;
  };

  environment?: AppEnvironment;
}

const CONFIG_STATE_KEY = makeStateKey<AppConfig>('API_GET_/api/config');

@Service()
export class AppConfigService implements AppPlugin {
  private readonly http = inject(HttpClient);
  private readonly transferState = inject(TransferState);

  readonly id = 'AppConfigService';
  readonly order = 1;

  /**
   * Holds the fully resolved application configuration after loading completes.
   */
  readonly config = signal<AppConfig | null>(null);

  /**
   * Loads application configuration from /api/config with TransferState caching
   * so SSR-fetched config hydrates on the client without an extra HTTP request.
   */
  async init(): Promise<void> {
    if (this.transferState.hasKey(CONFIG_STATE_KEY)) {
      const cached = this.transferState.get(CONFIG_STATE_KEY, null);
      this.transferState.remove(CONFIG_STATE_KEY);
      this.config.set(cached);
      return;
    }

    try {
      const data = await firstValueFrom(this.http.get<AppConfig>('/api/config'));
      this.transferState.set(CONFIG_STATE_KEY, data);
      this.config.set(data);
    } catch (error) {
      console.error('CRITICAL: Failed to fetch application configuration!', error);
      throw error;
    }
  }

  GoogleTagManagerConfig() {
    return this.config()?.GoogleTagManager;
  }

  SentryConfig() {
    return this.config()?.Sentry;
  }

  KitchenHomeConfig() {
    return this.config()?.KitchenHome;
  }
}
