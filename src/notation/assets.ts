// Resolve from the page so both lazy chunks and entry points work under a Pages project path.
export function notationAsset(path:string){
  return new URL('./dist/notation/'+path,document.baseURI).href;
}
