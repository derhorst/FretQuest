import {mount} from 'svelte';
import Shell from './Shell.svelte';
export function mountShell(){
const host=document.createElement('div');
host.style.display='contents';
document.body.prepend(host);
mount(Shell,{target:host});
}
