import { test, expect } from '@playwright/test';
import { SYNTH_SONGS, synthDuration } from '../../src/slideshow/synth';
test('five source synth scores include melodies and chords with positive duration',()=>{
 expect(Object.keys(SYNTH_SONGS).sort()).toEqual(['bridal','canon','jesu','joy','minuet']);
 for(const song of Object.values(SYNTH_SONGS)){expect(song.melody.length).toBeGreaterThan(20);expect(song.chords.length).toBeGreaterThan(5);expect(synthDuration(song)).toBeGreaterThan(5);}
});
