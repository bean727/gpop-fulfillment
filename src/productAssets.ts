export function bundledProductAsset(path: string): boolean {
  return /^\/catalog-products\/[a-z0-9_-]{1,80}\/photo-[1-9][0-9]?\.(?:jpg|png|webp)$/.test(path);
}
export async function productAssetURLs(paths: string[], sign: (paths: string[]) => Promise<Record<string,string>>) {
  const unique=[...new Set(paths)], local=unique.filter(bundledProductAsset), stored=unique.filter(path=>!bundledProductAsset(path));
  return {...(stored.length?await sign(stored):{}),...Object.fromEntries(local.map(path=>[path,path]))};
}
export async function productAssetBlob(path: string, stored: (path:string)=>Promise<Blob>, request:typeof fetch=fetch):Promise<Blob> {
  if(!bundledProductAsset(path))return stored(path);
  const response=await request(path);
  if(!response.ok)throw new Error('This product photo could not be downloaded.');
  return response.blob();
}
