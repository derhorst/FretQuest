import {tr} from './i18n.ts';
import {records,storeRecord} from './shared.ts';
import type { TempoStats } from 'fretquest';

type Counts = Omit<TempoStats, 'meanOffset'>;
export function points(s: Counts): number {
  return Math.max(0, 100 * s.onTime + 50 * (s.early + s.late) - 25 * s.extra);
}

type Entry = { points: number; date: number };

// Include the performed arrangement so equally named versions don't share a leaderboard.
export function rankingKey(title: string, track: number, speed: number, test: boolean,
  targets: ReadonlyArray<{ tick: number; notes: readonly number[]; time?: number; legato?: boolean }>) {
  let hash = 2166136261;
  for (const t of targets) {
    for (const c of [t.tick, t.time, Number(!!t.legato), ...t.notes].join(',') + '|')
      hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  }
  return 'guitar-detect.rank.v1.' + JSON.stringify([title, track, speed, test, hash]);
}

export class Ranking {
  private key = '';
  private active = false;
  entries: Entry[] = [];
  latest: Entry | null = null;
  message = '';

  select(key: string) {
    this.active = false;
    this.key = key;
    this.latest = null;
    this.entries = [];
    this.message = '';
    try {
      const rows = JSON.parse(records.getItem(key) ?? '[]');
      this.entries = rows.filter((e: Entry) => Number.isSafeInteger(e?.points) && Number.isFinite(e.date)).slice(0, 10);
    } catch {
      this.message = tr('Bestenliste konnte nicht geladen werden.');
    }
  }

  begin() {
    this.latest = null;
    this.active = true;
    this.message = tr('Wertung läuft');
  }

  abort() {
    if (this.active) this.message = tr('Lauf abgebrochen. Für die Wertung von vorn starten.');
    this.active = false;
  }

  finish(stats: Counts, total: number) {
    if (!this.active) return;
    this.active = false;
    if (!total || stats.onTime + stats.early + stats.late + stats.missed + stats.wrong !== total) {
      this.message = tr('Unvollständiger Lauf');
      return;
    }
    const entry = { points: points(stats), date: Date.now() };
    const best = entry.points > (this.entries[0]?.points ?? -1);
    const rows = [entry, ...this.entries].sort((a, b) => b.points - a.points).slice(0, 10);
    try {
      storeRecord(this.key, JSON.stringify(rows));
      this.entries = rows;
      this.latest = entry;
      this.message = best ? tr('Neuer Highscore!') : rows.includes(entry) ? tr('Platz ') + (rows.indexOf(entry) + 1) : tr('Außerhalb der Top 10');
    } catch {
      this.message = tr('Ergebnis konnte nicht gespeichert werden.');
    }
  }
}
