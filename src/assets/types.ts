export interface AssetRecord {
  id: string;
  sourceUrl: string;
  localUrl: string;
  kind: 'image' | 'video' | 'audio' | 'font' | 'stylesheet';
  sha256: string;
  width?: number;
  height?: number;
  duration?: number;
  role: string;
  replacementFor?: string;
  reusePermission?: string;
}
