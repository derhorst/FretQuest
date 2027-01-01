<script lang="ts">
  import type {Snippet} from 'svelte';
  let {title,eyebrow,back,action,children,photo=false,headingId}:{
    title:string;
    eyebrow:string;
    back?:string;
    action?:Snippet;
    children?:Snippet;
    photo?:boolean;
    headingId?:string;
  }=$props();
</script>

<div class={['masthead',{studioHero:photo}]}>
  {#if !photo}<div class="mesh grille" aria-hidden="true"></div>{/if}
  <div class="frame">
    <div class="copy">
      {#if back}<a class="eyebrow" href={back}>← {eyebrow}</a>
      {:else}<div class="eyebrow ruled">{eyebrow}</div>{/if}
      <h1 id={headingId} translate="no">{title}</h1>
      {@render children?.()}
    </div>
    {@render action?.()}
  </div>
</div>

<style>
  .masthead{
    --text:var(--cream);--muted:#e3dbcf;--accent:var(--brass);
    --panel:var(--black);--line:#756550;--good:var(--brass);
    background-color:#171613;color:var(--text);isolation:isolate;
    position:relative;overflow:hidden;border-bottom:3px solid #aa8a5c;
  }
  .mesh.grille{
    position:absolute;z-index:-1;inset:0 0 0 18%;min-height:0;
    border:0;box-shadow:none;opacity:.86;mask-image:linear-gradient(90deg,transparent 0%,#0007 48%,black);
  }
  .frame{
    width:var(--page-width);margin:auto;display:flex;align-items:center;
    justify-content:space-between;flex-wrap:wrap;gap:14px 28px;
    padding-block:clamp(24px,2.4vw,36px);
  }
  .studioHero .frame{padding-block:clamp(28px,3vw,46px)}
  .copy{min-width:0;flex:1 1 270px}
  .frame .eyebrow{color:var(--brass);margin-bottom:10px}
  a.eyebrow{background:none;border:none;padding:0;text-decoration:none}
  a.eyebrow:hover{color:var(--cream)}
  .frame h1{color:var(--text);margin:0;font:var(--page-title);letter-spacing:-.04em;text-wrap:balance;overflow-wrap:anywhere}
  @media(max-width:600px){
    .frame{padding-block:20px;gap:14px}
    .copy{flex-basis:auto}
    .frame .eyebrow{font-size:10px;margin-bottom:7px}
    .mesh.grille{inset-inline-start:25%;opacity:.54}
  }
</style>
