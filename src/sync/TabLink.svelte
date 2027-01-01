<script lang="ts">
  import {ui} from '../progress/profile.ts';
  import {tabSource} from './tab-source.ts';
  let {url}:{url?:string|null}=$props();
  const href=$derived(tabSource(url));
</script>
{#if href}
  <a {href} target="_blank" rel="noopener noreferrer nofollow ugc" referrerpolicy="no-referrer" title={href}>
    {ui('Tab source','Tab-Quelle')} · {href.slice(8)} ↗
  </a>
{/if}
<style>
  a{display:block;color:var(--accent);overflow-wrap:anywhere;max-width:100%;margin:5px 0;font-weight:600}
</style>
