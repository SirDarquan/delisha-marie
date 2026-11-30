import { computed, EnvironmentProviders, inject, makeEnvironmentProviders } from '@angular/core';
import { provideTagManager, TAG_MANAGER_CONFIG } from '@dm/library';
import { AppConfigService } from '../services/config.service';

export function provideGtm(): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: TAG_MANAGER_CONFIG,
      useFactory: () => {
        const configService = inject(AppConfigService);
        return computed(() => configService.GoogleTagManagerConfig());
      },
    },
    provideTagManager(),
  ]);
}
