/** Resolve a source from the frozen snapshot while preserving this module's controls. */
export function selectExportAudio(wedding,kind){
 if(kind==='slideshow')return wedding.slideshow?.music||null;
 const audio=wedding.led?.audio;if(!audio?.enabled||audio.source==='none')return null;
 return audio.source==='wedding'?{...wedding.music,volume:audio.volume??.85}:audio;
}
