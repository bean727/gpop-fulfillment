import {expect,it,vi} from 'vitest';
import{bundledProductAsset,productAssetURLs,productAssetBlob}from'../src/productAssets';
it('resolves imported catalog photos while keeping stored assets signed',async()=>{
 const sign=vi.fn(async(paths:string[])=>Object.fromEntries(paths.map(path=>[path,'signed:'+path])));
 expect(await productAssetURLs(['/catalog-products/w40/photo-1.jpg','private/photo.jpg','private/photo.jpg'],sign)).toEqual({'/catalog-products/w40/photo-1.jpg':'/catalog-products/w40/photo-1.jpg','private/photo.jpg':'signed:private/photo.jpg'});
 expect(sign).toHaveBeenCalledExactlyOnceWith(['private/photo.jpg']);
 for(const path of ['https://evil.test/photo.jpg','/catalog-products/../private/photo-1.jpg','/catalog-products/w40/photo-1.jpg?url=https://evil.test','/private/photo-1.jpg'])expect(bundledProductAsset(path)).toBe(false);
});
it('downloads bundled photos locally and leaves private downloads on storage',async()=>{
 const stored=vi.fn(async()=>new Blob(['private'])),request=vi.fn(async()=>new Response('catalog'));
 expect(await(await productAssetBlob('/catalog-products/w40/photo-1.jpg',stored,request)).text()).toBe('catalog');expect(stored).not.toHaveBeenCalled();
 expect(await(await productAssetBlob('private/photo.jpg',stored,request)).text()).toBe('private');expect(stored).toHaveBeenCalledExactlyOnceWith('private/photo.jpg');
});
