import { createContext, useContext } from 'react';
import type { Person, Side, WeddingData } from '../lib/types';
import type { ThemeDef } from '../themes';

export type CardMode = 'live' | 'preview' | 'thumb';

export interface GuestInfo {
  name: string;
  side: Side;
  code?: string;
}

export interface CardCtxValue {
  w: WeddingData;
  t: ThemeDef;
  mode: CardMode;
  guest: GuestInfo | null;
  /** [người hiển thị trước, người sau] theo brideFirst */
  pair: [Person, Person];
  pairSide: [Side, Side];
  img: (src: string | undefined, seed: number, label?: string) => string;
  lunar: string;
}

export const CardCtx = createContext<CardCtxValue>(null as unknown as CardCtxValue);
export const useCard = () => useContext(CardCtx);
/** Thiệp chiếm toàn cửa sổ (trong ReferenceShell): nguồn chỉ tách chữ từng ký tự/từ ở đây, khung xem trong trang chỉnh sửa thì không. */
export const FullscreenCtx = createContext(false);
