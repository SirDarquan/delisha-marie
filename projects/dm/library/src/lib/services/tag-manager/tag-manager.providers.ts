import { computed, EnvironmentProviders, inject, makeEnvironmentProviders } from '@angular/core';
import { AppConfigService } from '../config/app-config.service';
import { APP_PLUGINS } from '../plugins/plugin.token';
import { TAG_MANAGER_CONFIG, TagManagerConfigSource } from './tag-manager.config';
import { TagManagerService } from './tag-manager.service';

export function provideTagManager(
  configFactory?: () => TagManagerConfigSource,
): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: TAG_MANAGER_CONFIG,
      useFactory:
        configFactory ??
        (() => {
          const configService = inject(AppConfigService);
          return computed(() => configService.GoogleTagManagerConfig());
        }),
    },
    { provide: APP_PLUGINS, useExisting: TagManagerService, multi: true },
  ]);
}
