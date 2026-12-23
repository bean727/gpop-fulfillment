export function startOfWeek(day:string){const date=new Date(day+'T12:00:00Z');date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);return date.toISOString().slice(0,10);}
export function shiftWeek(day:string,weeks:number){const date=new Date(day+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+weeks*7);return date.toISOString().slice(0,10);}

export function centralDay(date=new Date()){const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(part=>[part.type,part.value]));return `${parts.year}-${parts.month}-${parts.day}`;}
