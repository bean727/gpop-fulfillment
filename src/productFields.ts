export function productCategories(values: unknown[], current = ""): string[] {
  const categories = new Map<string,string>();
  for (const raw of [current, ...values]) {
    if (typeof raw !== "string") continue;
    const value = raw.trim().replace(/\s+/g, " ");
    if (value && !categories.has(value.toLocaleLowerCase())) categories.set(value.toLocaleLowerCase(), value);
  }
  return [...categories.values()].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
}
export function categoryName(value: string, existing: string[]): string {
  const clean=value.trim().replace(/\s+/g," ");
  return existing.find(item=>item.toLocaleLowerCase()===clean.toLocaleLowerCase())||clean;
}
