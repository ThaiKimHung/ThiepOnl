import type { ComponentType } from 'react';
import type { CardMode, GuestInfo } from '../card/ctx';
import type { SectionKey, WeddingData } from '../lib/types';
export interface TemplateRenderProps {
  data: WeddingData;
  mode: CardMode;
  guest: GuestInfo | null;
  replay: number;
  skipOpener: boolean;
}
export interface TemplateDefinition {
  id: string;
  name: string;
  category: string;
  tone: string;
  description: string;
  coverAssetId: string | undefined;
  sections: SectionKey[];
  render: ComponentType<TemplateRenderProps>;
}
