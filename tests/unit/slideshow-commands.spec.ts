import { test, expect } from '@playwright/test';
import { migrateSlideshow } from '../../src/slideshow/schema';
import { applySlideCommand } from '../../src/slideshow/commands';
import { History } from '../../src/slideshow/history';
const config=()=>migrateSlideshow({scenes:[{id:'a',layout:'pair',photos:['a','b'],text:{title:'Ngày cưới'},duration:3},{id:'b',layout:'full',photos:['c'],duration:4}]});
test('duplicate gives scene, photos and text layers distinct IDs',()=>{const result=applySlideCommand(config(),{type:'duplicate-scene',sceneId:'a'});const ids=result.scenes.flatMap(s=>[s.id,...s.photos.map(p=>p.id),...s.textLayers.map(l=>l.id)]);expect(new Set(ids).size).toBe(ids.length);expect(result.scenes[1].textLayers[0].text).toBe('Ngày cưới')});
test('reorder and history preserve scene content',()=>{const original=config();const history=new History(original);const moved=history.push(applySlideCommand(original,{type:'reorder-scene',from:0,to:1}));expect(moved.scenes.map(s=>s.id)).toEqual(['b','a']);expect(history.undo()).toEqual(original);expect(history.redo()).toEqual(moved)});
