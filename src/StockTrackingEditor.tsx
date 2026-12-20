import {useState} from 'react';
import type {Row} from './domain';
export default function StockTrackingEditor({variant,onSave}:{variant:Row;onSave:(enabled:boolean,stock:number)=>void}){
 const [enabled,setEnabled]=useState(variant.track_stock!==false);
 return <form onSubmit={e=>{e.preventDefault();onSave(enabled,Number(new FormData(e.currentTarget).get('stock')));}}>
  <label className="field"><span>Stock tracking</span><select value={enabled?'on':'off'} onChange={e=>setEnabled(e.target.value==='on')}><option value="off">Off · ∞ no stock limit</option><option value="on">On · track physical stock</option></select></label>
  <p className="muted">Off by default. Orders and credits are still recorded when stock tracking is off.</p>
  {enabled&&<label className="field"><span>Physical stock ({variant.committed} already committed)</span><input name="stock" type="number" min={variant.committed} max={2147483647} step={1} defaultValue={Math.max(variant.stock,variant.committed)} required/></label>}
  <button className="primary full">Save stock setting</button>
 </form>;
}
