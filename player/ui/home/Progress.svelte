<script lang="ts">
 import {ui,read,save,day,dayKey,profile} from '../../src/progress/profile.ts';
 import {skillNames} from '../../src/progress/training.ts';
 import {snapshot,restore,combine,exchange} from '../../src/progress/progress-sync.ts';
 const titles=[ui('Rhythm','Rhythmus'),ui('Chords','Akkorde'),ui('Listening','Gehör'),ui('Speed exercises','Tempoübungen'),ui('Fretboard','Griffbrett')];
 const stats=profile();
 let goal=$state(read('goal',60));
 const recent=(start:number,n:number)=>Array.from({length:n},(_,i)=>day(dayKey(new Date(),-i-start))).reduce((v,d)=>v+d.ms,0)/60000;
 const week=recent(0,7);
 const skills=skillNames.map((id,i)=>{
   let hits=0,errors=0;
   for(let j=0;j<30;j++){
     const row=read<Record<string,{hits:number;errors:number}>>('skills.'+dayKey(new Date(),-j),{})[id];
     if(row){hits+=row.hits;errors+=row.errors;}
   }
   return {id,title:titles[i],hits,errors,score:Math.round(100*hits/Math.max(1,hits+errors))};
 });
 const tempos=Object.keys(localStorage).filter(k=>k.startsWith('fq.tempo.')).map(k=>read<{date:number;label:string;bpm:number}[]>(k.slice(3),[])).filter(t=>t.length);
 let selected=$state(0);
 let rows=$derived(tempos[selected]??[]);
 let address=$state(''),user=$state(''),password=$state(''),status=$state(''),busy=$state(false);
 function done(){status=ui('Merged. Reload to see changes.','Abgeglichen. Zum Anzeigen neu laden.');}
 async function sync(){
   busy=true;
   try{await exchange(address,user,password);done();}
   catch(e){status=ui('Sync failed. Check URL, permissions, CORS and ETag.','Abgleich fehlgeschlagen. Prüfe URL, Rechte, CORS und ETag.')+' '+(e as Error).message;}
   finally{busy=false;password='';}
 }
 async function load(file?:File){
   if(!file)return;
   try{
     if(file.size>5000000)throw Error();
     restore(combine(snapshot(),JSON.parse(await file.text())));done();
   }catch{status=ui('Could not import progress.','Import fehlgeschlagen.');}
 }
</script>
<main>
 <small>{stats.xp} XP · {stats.streak} {ui('days in a row','Tage in Folge')}</small>
 <h1>{ui('Your progress','Dein Fortschritt')}</h1>
 <section>
   <h2>{ui('Weekly target','Wochenziel')}</h2>
   <label>{week.toFixed(1)} / <select bind:value={goal} onchange={e=>save('goal',Number(e.currentTarget.value))}>{#each [15,30,60,90,120,180,300] as n}<option value={n}>{n}</option>{/each}</select> min</label>
   <progress max={goal} value={week}></progress>
   {#each [7,30] as days}
     <p>{ui('Last','Letzte')} {days} {ui('days','Tage')} · <strong>{recent(0,days).toFixed(1)} min</strong> · {ui('previous period','davor')} {recent(days,days).toFixed(1)} min</p>
   {/each}
 </section>
 <section>
   <h2>{ui('Skills · last 30 days','Fähigkeiten · letzte 30 Tage')}</h2>
   <p>{ui('Accuracy across practice attempts. Earn a badge with 50 hits and at least 90% accuracy.','Trefferquote deiner Übungen. Ab 50 Treffern und mindestens 90 % erhältst du ein Abzeichen.')}</p>
   {#each skills as s}
    <div>{s.title} {s.hits>=50&&s.score>=90?'★':''} <b>{s.hits+s.errors?s.score+'% · '+s.hits+'/'+(s.hits+s.errors):'—'}</b></div>
    <progress max="100" value={s.score}></progress>
   {/each}
   <p>{ui('Level badges','Levelabzeichen')} · {#each [1,2,3,4,5,6,7] as level}<span>{read('badge.'+level,false)?'★':'◇'} {level}</span> {/each}</p>
   <a href="learn.html">{ui('Start a level check','Zur Levelprüfung')} →</a>
 </section>
 <section>
   <h2>{ui('Best tempo over time','Besttempo im Verlauf')}</h2>
   {#if tempos.length}
     <select bind:value={selected}>{#each tempos as list,i}<option value={i}>{list[0].label}</option>{/each}</select>
     <div class="chart">{#each rows.slice(-15) as row}
      <div><strong>{row.bpm}</strong><i style:height={row.bpm*105/Math.max(...rows.map(r=>r.bpm))+'px'}></i><small>{new Date(row.date).toLocaleDateString()}</small></div>
     {/each}</div>
   {:else}<a href="scales.html">{ui('Complete a clean scale round to start tracking BPM.','Spiele eine Tonleiter fehlerfrei, um dein Besttempo zu verfolgen.')}</a>{/if}
 </section>
 <section>
  <h2>{ui('Device sync','Geräteabgleich')}</h2>
  <p>{ui('Merge progress from Settings → Export progress. Stars and high scores are kept, shared counters use the higher value.','Fortschritt aus Einstellungen → Export zusammenführen. Sterne und Bestwerte bleiben erhalten, gemeinsame Zähler nutzen den höheren Wert.')}</p>
  <input type="file" accept=".json" onchange={e=>load(e.currentTarget.files?.[0])}>
  <details><summary>{ui('Sync with private WebDAV storage','Mit privatem WebDAV-Speicher abgleichen')}</summary>
   <p>{ui('Use the same HTTPS file on each device. Requires CORS and ETag. Only progress and rankings, including song titles, are sent when you press Sync. Credentials are not saved.','Auf jedem Gerät dieselbe HTTPS-Datei verwenden. CORS und ETag erforderlich. Nur Fortschritt und Ranglisten inklusive Songtiteln werden beim Abgleich gesendet. Zugangsdaten werden nicht gespeichert.')}</p>
   <label>URL <input type="url" bind:value={address} placeholder="https://…/Fretted.json"></label>
   <label>{ui('Username','Benutzername')} <input bind:value={user}></label>
   <label>{ui('App password','App-Passwort')} <input type="password" bind:value={password} autocomplete="off"></label>
   <button onclick={sync} disabled={busy||!address}>{ui('Sync','Abgleichen')}</button>
  </details>
  {#if status}<p role="status">{status} <button onclick={()=>location.reload()}>{ui('Reload','Neu laden')}</button></p>{/if}
 </section>
</main>
<style>
 main{max-width:740px;margin:32px auto 110px;padding:0 16px}
 section{padding:22px;border:1px solid var(--line);border-radius:8px;background:var(--panel);margin:14px 0}
 h1{font:500 clamp(32px,5vw,46px)/1.1 var(--serif);letter-spacing:-.04em}
 h2{margin:0 0 12px;font:550 25px/1.1 var(--serif);letter-spacing:-.025em}
 p,small{color:var(--muted)}
 progress{width:100%;margin:8px 0;accent-color:var(--accent)}
 a,b{color:var(--accent)}b{float:right}summary{cursor:pointer;color:var(--accent);margin-top:14px}
 select,button,input{box-sizing:border-box;max-width:100%;font:inherit;background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:5px;padding:9px}
 label{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}
 button{cursor:pointer;color:var(--accent)}
 .chart{display:flex;overflow:auto;align-items:flex-end;text-align:center;gap:10px;padding-top:12px}
 i{display:block;width:24px;margin:auto;background:var(--accent);border-radius:6px 6px 0 0}
</style>
