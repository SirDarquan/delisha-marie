import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { APP_PLUGINS } from '../plugins/plugin.token';
import { AppConfigService } from './app-config.service';

export function provideAppConfig(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: APP_PLUGINS, useExisting: AppConfigService, multi: true },
  ]);
}
