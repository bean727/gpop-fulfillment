import{expect,it}from'vitest';import{productCategories,categoryName}from'../src/productFields';
it('uses saved categories without duplicates from casing or whitespace and retains an existing category',()=>{
 expect(productCategories(['Watches',' watches ','Bracelets','','Hair  Accessories',null], 'Custom category')).toEqual(['Bracelets','Custom category','Hair Accessories','Watches']);
});
it('reuses the saved spelling when a new category matches an existing one',()=>{
 expect(categoryName(' watches ',['Watches','Bracelets'])).toBe('Watches');expect(categoryName('Phone   Charms',['Watches'])).toBe('Phone Charms');
});
