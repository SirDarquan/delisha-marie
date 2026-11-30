import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { APP_PLUGINS } from '../plugins/plugin.token';
import { TagManagerService } from './tag-manager.service';

export function provideTagManager(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: APP_PLUGINS, useExisting: TagManagerService, multi: true },
  ]);
}
