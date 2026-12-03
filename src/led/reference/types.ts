import type { LedRatio, SceneId } from '../types';
export type ReferenceLedId = 'invio:mat-ho-sao' | 'invio:sanh-sao' | 'invio:sao-bang';
export interface FrameRenderer { prepare(): Promise<void>; prepareFrame(tMs:number): Promise<void>; draw(tMs:number):void; dispose():void }
export interface LedConfigV2 {
  schemaVersion: 2; scene: SceneId | ReferenceLedId; ratio: LedRatio;
  text: {a:string;b:string;title:string;amp:string;date:string;lunar:string;message:string};
  family: {groom:string[];bride:string[]}; fonts:{names:string;title:string;date:string;message:string};
  tone:string; scale:number; offset:{x:number;y:number}; mode:'all'|'cycle';
  fx:{density:number;speed:number;rain:number;wave?:number;spot?:number}; seed:number; playing:boolean;
  monogram:{enabled:boolean;mode:'auto'|'custom';text:string};
  audio:{enabled:boolean;source:'none'|'wedding'|'asset'|'upload'|'synth';src:string;title:string;trackId?:string;volume:number};
}
