<script lang="ts">
  import {ui} from '../src/profile.ts';
  let {hits,errors,detail='',title=''}:{hits:number;errors:number;detail?:string;title?:string}=$props();
</script>
<div class="roundResult" role="status">
  <strong>{title||(errors===0&&hits?ui('Perfect round','Fehlerfreie Runde'):ui('Round complete','Runde beendet'))}</strong>
  <div>{hits} {ui('hits','Treffer')} · {errors} {ui('mistakes','Fehler')}</div>
  <div class="accuracy"><i style:width={100*hits/Math.max(1,hits+errors)+'%'}></i></div>
  {#if detail}<div>{detail}</div>{/if}
</div>
<style>
  .roundResult{padding:18px;border-radius:16px;text-align:center;background:linear-gradient(115deg,#231f40,#132329);border:1px solid #494669;color:var(--text);font-size:15px;margin:12px auto;max-width:560px}
  strong{display:block;color:var(--good);font-size:22px;margin-bottom:6px}
  .accuracy{background:#393956;height:6px;border-radius:8px;overflow:hidden;margin:12px auto;max-width:320px}
  i{display:block;height:100%;background:var(--good)}
</style>
