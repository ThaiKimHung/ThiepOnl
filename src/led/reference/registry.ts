import type { ReferenceLedId } from './types';
type Range = {min:number;max:number;step:number;default:number};
const range = (min:number,max:number):Range => ({min,max,step:0.1,default:1});
const files:Record<string,string> = {
 'mat-ho-sao':'cba398c14e46a60956aedc647441d1a77d41c5e8be5baf96ac0502dcc6844a3c', 'mat-ho-sao-sm':'8b0d647cc7817b58d189360809e4465b5a98da3148e8c2bbfba01233827044fb',
 'sanh-sao':'6d1324009da61b1a023ae2f2e7c5eb2320795d7effb8f56308e1db11a0236a9c', 'sanh-sao-sm':'ef209293fcc3ff26f0374c2c308fad0d0a38598bfda7b2be45391aff2fb726b5',
 'sao-bang':'402564d8e8776286203b16e3be3e652962f86981809bc0636adb236ca9717132', 'sao-bang-sm':'ca15cb83483ccd8e3e750da1691bf386e8f6385be2768a22b848a0f345fc2c48'
};
const local = (name:string) => `/reference/files/${files[name]}.mp4`;
export const referenceScenes: {id:ReferenceLedId;name:string;sourcePage:string;video:string;preview:string;controls:Record<string,Range>}[] = [
 {id:'invio:mat-ho-sao',name:'Mặt hồ sao',sourcePage:'sao-roi-3.html',video:local('mat-ho-sao'),preview:local('mat-ho-sao-sm'),controls:{density:range(.3,2),speed:range(0,3),rain:range(0,3),wave:range(0,2.5),spot:range(0,2)}},
 {id:'invio:sanh-sao',name:'Sảnh sao',sourcePage:'sao-roi-2.html',video:local('sanh-sao'),preview:local('sanh-sao-sm'),controls:{density:range(.3,2),speed:range(0,3),spot:range(0,2),rain:range(0,3)}},
 {id:'invio:sao-bang',name:'Sao băng',sourcePage:'sao-roi-1.html',video:local('sao-bang'),preview:local('sao-bang-sm'),controls:{density:range(.2,3),speed:range(.1,3),meteors:range(0,3)}},
];
export const isReferenceScene = (id:string):id is ReferenceLedId => referenceScenes.some(x => x.id === id);
