<script lang="ts">
  import {ui} from '../progress/profile.ts';
  let {id,automatic,override,disabled=false,change}:{
    id:string;automatic:number;override?:number;disabled?:boolean;change:(fret?:number)=>void
  }=$props();
</script>

<label>{ui('Capo','Kapo')}
  <select {id} {disabled} value={override===undefined?'auto':String(override)}
    onchange={e=>change(e.currentTarget.value==='auto'?undefined:Number(e.currentTarget.value))}>
    <option value="auto">Auto ({automatic})</option>
    <option value="0">0 · {ui('Off','Aus')}</option>
    {#each Array(24) as _,i}
      <option value={String(i+1)}>{i+1}</option>
    {/each}
  </select>
</label>
