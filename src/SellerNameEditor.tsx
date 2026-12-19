import {useState} from 'react';
import type {Row} from './domain';
export default function SellerNameEditor({seller,onSave}:{seller:Row;onSave:(name:string)=>Promise<void>}){
 const [name,setName]=useState(seller.name||''),[saving,setSaving]=useState(false),[error,setError]=useState('');
 return <form onSubmit={async e=>{e.preventDefault();if(saving)return;setSaving(true);setError('');try{await onSave(name);}catch(e){setError((e as Error).message);}finally{setSaving(false);}}}>
  <p className="muted">{seller.email}</p>
  <label className="field"><span>Display name</span><input name="name" autoComplete="off" autoFocus maxLength={160} value={name} onChange={e=>setName(e.target.value)} disabled={saving}/></label>
  <p className="muted">This name appears throughout GPOP. Leave it blank to show the seller’s email address.</p>
  {error&&<p className="form-error" role="alert">{error}</p>}
  <button className="primary full" disabled={saving}>{saving?'Saving…':'Save name'}</button>
 </form>;
}
