import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { APP_PLUGINS } from '../plugins/plugin.token';
import { provideAppConfig } from './app-config.providers';
import { AppConfigService } from './app-config.service';

describe('provideAppConfig', () => {
  it('should register AppConfigService in APP_PLUGINS', () => {
    const mockAppConfigService = {} as unknown as AppConfigService;

    TestBed.configureTestingModule({
      providers: [
        { provide: AppConfigService, useValue: mockAppConfigService },
        provideAppConfig(),
      ],
    });

    const plugins = TestBed.inject(APP_PLUGINS);
    expect(plugins).toBeDefined();
    expect(plugins).toContain(mockAppConfigService);
  });
});
