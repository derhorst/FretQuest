export function read<T>(key:string,fallback:T):T{
  try{return JSON.parse(localStorage.getItem('fq.'+key)??'null')??fallback;}catch{return fallback;}
}
export function save(key:string,value:unknown){
  try{localStorage.setItem('fq.'+key,JSON.stringify(value));return true;}catch{return false;}
}
