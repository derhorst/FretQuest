<script lang="ts">
  import {tr} from '../src/i18n.ts';
  import LanguagePicker from './LanguagePicker.svelte';
</script>

<svelte:head><title>{tr('FretQuest · Start')}</title></svelte:head>
<main>
<div class="home-language"><strong><span class="logo">FQ</span> FretQuest</strong><LanguagePicker /></div>
<h1>{tr("Was möchtest du üben?")}</h1>
<nav>
<a href="learn.html" style="grid-column:1/-1;background:linear-gradient(120deg,#32316b,#174953);border-color:#5bbcb3"><strong style="color:var(--good)">{tr("★ Geführter Kurs")}</strong><h2 style="margin-top:7px">{tr("Gitarre lernen →")}</h2><p>{tr("Sieben Stufen vom Einstieg bis zur Jazzharmonie. Oder wähle direkt dein Thema.")}</p></a>
<a href="practice.html#library">
<svg viewBox="0 0 320 90" aria-hidden="true"><path stroke="currentColor" stroke-width="6" stroke-linecap="round" d="M8 45v1m14-12v24m14-41v55m14-44v33m14-25v18m14-34v50m14-60v70m14-52v34m14-22v10m14-18v26m14-41v56m14-40v22m14-15v8m14-26v44m14-60v76m14-65v54m14-37v20m14-16v12m14-26v40m14-30v20m14-13v6m14-6v6"/></svg>
<h2>{tr("Song nachspielen →")}</h2><p>{tr("Gespeicherte Songs spielen oder einen neuen Song hinzufügen.")}</p></a>
<a href="practice.html?scales">
<svg viewBox="0 0 320 90" aria-hidden="true"><path stroke="#8478ae" fill="none" d="M0 10H320M0 24H320M0 38H320M0 52H320M0 66H320M0 80H320M40 10V80M100 10V80M160 10V80M220 10V80M280 10V80"/><g fill="#cbb9ff"><circle cx="70" cy="66" r="8"/><circle cx="190" cy="66" r="8"/><circle cx="70" cy="52" r="8"/><circle cx="190" cy="52" r="8"/><circle cx="70" cy="38" r="8"/><circle cx="130" cy="38" r="8"/><circle cx="250" cy="38" r="8"/><circle cx="130" cy="24" r="8"/></g></svg>
<h2>{tr("Tonleitern üben →")}</h2><p>{tr("Grundton, Tonleiter und Richtung wählen. Spiele in deinem Tempo oder auf Punkte.")}</p></a>
<a href="frets.html">
<svg viewBox="0 0 320 90" aria-hidden="true"><path stroke="#b48188" d="M0 25H320M0 45H320M0 65H320M50 10V80M120 10V80M200 10V80M270 10V80"/><circle cx="160" cy="45" r="37" fill="#452935" stroke="currentColor" stroke-width="2"/><text x="160" y="58" font-size="38" font-weight="800" text-anchor="middle" fill="currentColor">C</text></svg>
<h2>{tr("Noten finden →")}</h2><p>{tr("Finde den gesuchten Ton auf der richtigen Saite. Spiele ihn oder tippe den Bund an.")}</p></a>
<a href="chords.html">
<svg viewBox="0 0 320 90" aria-hidden="true" fill="currentColor"><g fill="none" stroke="currentColor" stroke-width="2"><path d="M40 10H120V80H40ZM56 10V80M72 10V80M88 10V80M104 10V80M40 33H120M40 56H120 M200 10H280V80H200ZM216 10V80M232 10V80M248 10V80M264 10V80M200 33H280M200 56H280M143 45H177L166 34M177 45L166 56"/></g><circle cx="56" cy="45" r="7"/><circle cx="72" cy="45" r="7"/><circle cx="216" cy="68" r="7"/><circle cx="232" cy="45" r="7"/><circle cx="264" cy="21" r="7"/></svg>
<h2>{tr("Akkorde üben →")}</h2><p>{tr("Spiele eine Minute auf Punkte oder übe schwierige Wechsel mit Metronom.")}</p></a>
</nav>
<footer><a href="practice.html#library" style="color:var(--good);margin-right:24px">{tr("Meine Songs →")}</a><a style="color:var(--gold);display:inline-block;margin-bottom:12px" href="practice.html?scales#records">{tr("Besttempo-Übersicht öffnen →")}</a><br>{tr("Ohne Gitarre? Das Testsignal findest du unter Einstellungen → Debug.")}</footer>
</main>
