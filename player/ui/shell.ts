import {mount} from 'svelte';
import Shell from './Shell.svelte';
export function mountShell(){
const link=document.createElement('link');
link.rel='manifest';
link.href='./manifest.webmanifest';
document.head.append(link);
const host=document.createElement('div');
host.style.display='contents';
document.body.prepend(host);
mount(Shell,{target:host});
}
