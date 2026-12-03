import {test,expect} from '@playwright/test';
test('inline_svg_mask_keeps_nested_filter_urls_and_localizes_other_media',async()=>{
 const {referenceStyle}=await import('../../src/templates/style');
 const mask=`url("data:image/svg+xml,%3Csvg%3E%3Cpath filter='url(%23w)'/%3E%3C/svg%3E")`;
 const result=referenceStyle(`-webkit-mask-image:${mask};mask-image:${mask};background-image:url('/tpl/paper.webp');color:red`,url=>url==='/tpl/paper.webp'?'/reference/paper.webp':undefined);
 expect(result.WebkitMaskImage).toBe(mask);expect(result.maskImage).toBe(mask);expect(result.backgroundImage).toBe('url("/reference/paper.webp")');expect(result.color).toBe('red');
});
test('data_uri_semicolon_does_not_split_declaration_and_missing_remote_media_is_removed',async()=>{
 const {referenceStyle}=await import('../../src/templates/style');const image='url("data:image/png;base64,AAAA")';
 expect(referenceStyle(`mask-image:${image};filter:url(#glow);background:url(https://unknown.invalid/a);padding:2px`,()=>undefined)).toEqual({maskImage:image,filter:'url(#glow)',padding:'2px'});
});
