import type { WeddingData } from '../lib/types';
import { readLedV2 } from './reference/config';
import { isReferenceScene } from './reference/registry';
import { createReferenceLedRenderer } from './reference/renderer';
import type { FrameRenderer } from './reference/types';

/** Renderer xuất khung cho các mẫu tham chiếu. Cảnh cũ chưa có bộ xuất xác định. */
export function createLedRenderer(canvas:HTMLCanvasElement,wedding:WeddingData,size:{width:number;height:number}):FrameRenderer {
 const config=readLedV2(wedding);
 if(!isReferenceScene(config.scene)) throw new Error('Cảnh LED cũ chưa hỗ trợ xuất video xác định; hãy chọn mẫu tham chiếu.');
 return createReferenceLedRenderer(canvas,config,size);
}
