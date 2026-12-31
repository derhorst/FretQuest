<script lang="ts">
  import {actions} from '../../src/playback/practice-state.ts';
  import {tr} from '../../src/i18n/i18n.ts';
  import {analyzing} from '../../src/sync/repeat-panel.ts';
  import {canUnpin,reviewCount,repeatConflict,structureNotice,waveZoom} from '../../src/sync/recording-controls.ts';
</script>
<div class="controls" id="waveTools">
  <button id="zoomOut" disabled={$waveZoom.fit} aria-label="Zoom out" title="Zoom out">−</button>
  <input id="zoom" aria-valuetext={$waveZoom.scale} aria-label="Zoom" type="range" min="0" max="12" step="any" value="0" />
  <button id="zoomIn" disabled={$waveZoom.limit} aria-label="Zoom in" title="Zoom in">+</button>
  <output id="waveScale" for="zoom">{$waveZoom.scale}</output>
  <button id="zoomFit" disabled={$waveZoom.fit}>Fit recording</button>
  <span class="sub">Scroll or pinch to zoom. Drag the waveform to pan.</span>
</div>
<div id="waveView"><div id="surface"><canvas id="wave" aria-label="Waveform with bar markers"></canvas><div id="wavePosition"></div></div></div>
<div id="syncControls">
  <div class="controls">
    <button id="analyze" onclick={()=> $actions.markers.analyze()} class="primary">{$analyzing?tr('Cancel analysis'):tr('Sync automatically')}</button>
    <button id="checkPhrase" onclick={()=> $actions.markers.checkPhrase()} hidden={!$repeatConflict}>Uncertain repeat</button>
    <button id="review" onclick={()=> $actions.markers.review()} hidden={!$reviewCount}>{tr("Review (")}{$reviewCount})</button>
    <label>Marker <select id="syncBar" onchange={()=> $actions.markers.selectBar()}></select></label>
    <button id="jumpBar" onclick={()=> $actions.markers.jumpBar()}>Go to marker</button>
    <button id="pin" onclick={()=> $actions.markers.pin()}>Pin here</button>
    <label>Seconds <input id="syncTime" type="number" step="0.001" min="0" /></label>
    <button id="setTime" onclick={()=> $actions.markers.setTime()}>Set time</button>
    <button id="unpin" disabled={!$canUnpin} onclick={()=> $actions.markers.unpin()}>Unpin</button>
    <button id="syncReset" onclick={()=> $actions.markers.syncReset()}>Reset grid</button>
  </div>
  <div class="sub">Drag each bar number to its first beat. Click the timeline to seek. Blue = pinned · Green = good match · Yellow = uncertain · Red = review · Gray = grid. Editing pauses playback. Use headphones.</div>
</div>
<span id="syncRankHint" class="sub">Switch to “Play in time” to edit.</span>
<div id="structureInfo" role="status">{$structureNotice}</div>
<div id="syncWarning" role="status"></div>
