export type ExportAspect='16:9'|'9:16'|'1:1'|'4:3'|'21:9'|'stage3';
export type ExportResolution='720p'|'1080p'|'2k'|'4k';
export interface ExportRequest {kind:'slideshow'|'led';weddingSlug:string;baseRevision:number;resolution:ExportResolution;aspect:ExportAspect;durationSeconds?:number}
export interface ExportJob {id:string;kind:'slideshow'|'led';status:'queued'|'running'|'done'|'cancelled'|'error';progress:number;fileName?:string;fileUrl?:string;error?:string}
export interface FrameRenderer {prepare():Promise<void>;prepareFrame(tMs:number):Promise<void>;draw(tMs:number):void;dispose():void}
