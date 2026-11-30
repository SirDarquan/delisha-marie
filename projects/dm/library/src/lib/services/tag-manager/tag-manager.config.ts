import { InjectionToken } from '@angular/core';

export interface TagManagerConfig {
  id?: string | null;
}

export type TagManagerConfigSource = TagManagerConfig | (() => TagManagerConfig | undefined);

export const TAG_MANAGER_CONFIG = new InjectionToken<TagManagerConfigSource>('tag-manager-config');
