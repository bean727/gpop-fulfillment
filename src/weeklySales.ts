export function startOfWeek(day:string){const date=new Date(day+'T12:00:00Z');date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);return date.toISOString().slice(0,10);}
export function shiftWeek(day:string,weeks:number){const date=new Date(day+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+weeks*7);return date.toISOString().slice(0,10);}
