<div class="landscape" aria-hidden="true">
  <svg viewBox="0 0 1100 300" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#241952"/><stop offset=".52" stop-color="#8752cf"/><stop offset=".8" stop-color="#ff9a94"/></linearGradient>
      <linearGradient id="sun" x2="0" y2="1"><stop stop-color="#ffdfab"/><stop offset="1" stop-color="#ff7192"/></linearGradient>
    </defs>
    <rect width="1100" height="300" fill="url(#sky)"/>
    {#each Array(110) as _,i}
      <circle cx={i*113%1100} cy={i*i*31%147} r={i%3*.45+.4} fill="white" opacity=".65"/>
    {/each}
    <circle cx="826" cy="147" r="115" fill="#ffb799" opacity=".1"/>
    <circle cx="826" cy="147" r="88" fill="url(#sun)"/>
    {#each Array(7) as _,i}
      <path d={'M732 '+(144+i*11)+'h188'} stroke="#b361af" stroke-width={i+1}/>
    {/each}
    <path fill="#6444aa" d="M0 174L490 85 602 151 677 117 789 197 857 176 928 121 978 149 1100 66V300H0Z"/>
    <path fill="#432b81" d="M0 155L478 91 546 138 615 100 648 134 674 139 785 216 884 182 987 105 1027 128 1100 97V300H0Z"/>
    <path fill="#9670d6" d="M615 100L648 134 674 139 738 185 649 146 638 154 642 139ZM987 105L930 171 943 145 884 182Z"/>
    <path fill="#25194e" d="M0 98L519 130 625 187 710 201 807 247 975 182 1100 131V300H0Z"/>
    {#each Array(150) as _,i}
      {let x=$derived(380+i*5)}
      <path fill="#171333" transform={`translate(${x} ${277-Math.abs(x-815)*.31}) scale(${(13+i*47%61)/50})`} d="M0 -50L-7 -26H-4L-11 -12H-6L-14 0H14L6 -12H11L4 -26H7Z"/>
    {/each}
    <path fill="#171333" d="M380 131L815 268 1100 178V300H380Z"/>
  </svg>
</div>
<style>
  .landscape,.landscape::after,svg{position:absolute;inset:0;width:100%;height:100%}
  .landscape{z-index:-1;pointer-events:none}
  .landscape::after{content:'';background:linear-gradient(90deg,#18132e 4%,#1b1532ed 32%,transparent 77%)}
  @media(max-width:760px){
    svg{width:150%;left:-46%}
    .landscape::after{background:linear-gradient(90deg,#18132ef5,transparent),linear-gradient(0deg,#18132eaa,transparent)}
  }
</style>
