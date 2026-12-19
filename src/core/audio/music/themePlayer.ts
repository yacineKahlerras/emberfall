// Plays one region theme: plans phrases from its motifs and schedules each bar (melody, pad, accompaniment).
import type { Theme, ScheduledNote } from './types';
import type { Engine } from '../engine';
import { now } from '../engine';
import { SCHEDULE_AHEAD } from './constants';
import { playNote, playChord } from './instruments';
import { playDrum } from './drums';

const degreeToMidi = (theme: Theme, degree: number) => {
  const scaleLength = theme.scale.length,
    octave = Math.floor(degree / scaleLength);
  return theme.root + theme.scale[((degree % scaleLength) + scaleLength) % scaleLength] + 12 * octave;
};

export class ThemePlayer {
  theme: Theme;
  levelGain: GainNode; // level (combat/stinger ducking), automated only on change
  fadeGain: GainNode; // crossfade in/out, automated once
  lastLevel = -1;
  nextBar: number;
  bar = 0;
  phraseCount = 0;
  phrase: ScheduledNote[] = [];
  isDead = false;
  constructor(engine: Engine, theme: Theme, start: number, fade: number) {
    this.theme = theme;
    this.levelGain = engine.ctx.createGain();
    this.levelGain.gain.value = theme.level;
    this.fadeGain = engine.ctx.createGain();
    this.fadeGain.gain.setValueAtTime(0.0001, now());
    this.fadeGain.gain.setValueAtTime(0.0001, start);
    this.fadeGain.gain.linearRampToValueAtTime(1, start + fade);
    this.levelGain.connect(this.fadeGain).connect(engine.bus.music);
    this.nextBar = start + 0.05;
    this.phraseCount = Math.floor(Math.random() * 2);
  }
  get beatLength() {
    return 60 / this.theme.bpm;
  }
  setLevel(level: number, timeConstant: number, time: number) {
    if (Math.abs(level - this.lastLevel) < 0.01) return;
    this.lastLevel = level;
    this.levelGain.gain.setTargetAtTime(Math.max(0.0001, this.theme.level * level), time, timeConstant);
  }
  fadeOut(time: number, seconds: number) {
    this.isDead = true;
    const fadeParam = this.fadeGain.gain;
    fadeParam.cancelScheduledValues(time);
    fadeParam.setValueAtTime(fadeParam.value, time);
    fadeParam.linearRampToValueAtTime(0.0001, time + seconds);
    const levelGain = this.levelGain,
      fadeGain = this.fadeGain;
    this.goneAt = time + seconds;
    setTimeout(
      () => {
        try {
          levelGain.disconnect();
          fadeGain.disconnect();
        } catch {
          /* gone */
        }
      },
      (seconds + 8) * 1000,
    );
  }
  goneAt = Infinity;
  update(time: number) {
    if (this.isDead) return;
    while (this.nextBar < time + SCHEDULE_AHEAD) {
      this.scheduleBar(this.nextBar);
      this.nextBar += this.beatLength * this.theme.beatsPerBar;
      this.bar++;
    }
  }
  /** Plan the next 4-bar phrase: statement, varied restatement, contrast, return, with rests mixed in. */
  planPhrase(chordDeg: number) {
    const theme = this.theme,
      form = ['A', 'A2', 'B', 'A3'][this.phraseCount++ % 4];
    this.phrase = [];
    if (Math.random() < theme.restChance) {
      // a resting phrase; in sparse themes now and then a lone high note or a dyad
      if (theme.isFragmentary && Math.random() < 0.35) {
        const degree = chordDeg + [0, 2, 4][Math.floor(Math.random() * 3)] + 7;
        this.phrase.push({
          beat: 1 + Math.floor(Math.random() * 6),
          degree: degree,
          duration: 3,
          velocity: 0.35,
          instrument: theme.lead,
        });
      }
      return;
    }
    const motifIndex = form === 'B' ? 1 + Math.floor(Math.random() * (theme.motifs.length - 1)) : 0;
    let [degs, durs] = theme.motifs[Math.min(motifIndex, theme.motifs.length - 1)].map((list) => list.slice()) as [
      number[],
      number[],
    ];
    const scaleLength = theme.scale.length;
    if (form === 'A2' || form === 'A3' || Math.random() < 0.3) {
      const variationOps = [
        () => {
          const step = [1, 2, -1, -2, 3][Math.floor(Math.random() * 5)];
          degs = degs.map((degree) => degree + step);
        }, // sequence
        () => {
          const firstDegree = degs[0];
          degs = degs.map((degree) => firstDegree - (degree - firstDegree));
        }, // inversion
        () => {
          degs = degs.slice(0, Math.max(3, degs.length - 2));
          durs = durs.slice(0, degs.length);
          durs[durs.length - 1] = 3;
        }, // truncation
        () => {
          durs = durs.map((x) => x * 1.5);
        }, // augmentation
        () => {
          const i = 1 + Math.floor(Math.random() * (degs.length - 2));
          if (durs[i] >= 1) {
            degs.splice(i, 0, degs[i] + 1);
            durs.splice(i, 1, durs[i] / 2, durs[i] / 2);
          }
        }, // ornament
        () => {
          const i = Math.floor(Math.random() * degs.length);
          degs[i] += Math.random() < 0.5 ? scaleLength : -scaleLength;
        }, // octave leap
      ];
      const variations = form === 'A3' ? 2 : 1;
      for (let i = 0; i < variations; i++) variationOps[Math.floor(Math.random() * variationOps.length)]();
    }
    // land the phrase on a chord tone
    const last = degs.length - 1,
      tones = [chordDeg, chordDeg + 2, chordDeg + 4];
    let best = degs[last],
      bestDistance = 99;
    for (const chordTone of tones)
      for (const octaveShift of [-scaleLength, 0, scaleLength]) {
        const degree = chordTone + octaveShift;
        if (Math.abs(degree - degs[last]) < bestDistance) {
          bestDistance = Math.abs(degree - degs[last]);
          best = degree;
        }
      }
    degs[last] = best;
    const total = theme.beatsPerBar * 4;
    let b = theme.isFragmentary ? Math.floor(Math.random() * 3) : Math.random() < 0.3 ? theme.beatsPerBar - 1 : 0;
    const inst = form === 'B' && theme.altLead ? theme.altLead : theme.lead;
    for (let i = 0; i < degs.length && b < total; i++) {
      const duration = Math.min(durs[i] ?? 1, total - b);
      this.phrase.push({
        beat: b,
        degree: degs[i] + theme.leadOctave * scaleLength,
        duration: duration,
        velocity: 0.55 + Math.random() * 0.2 - (i === 0 ? 0 : 0.05) + (durs[i] >= 2 ? 0.05 : 0),
        instrument: inst,
      });
      b += durs[i] ?? 1;
    }
  }
  scheduleBar(barStart: number) {
    const theme = this.theme,
      beat = this.beatLength,
      beatsPerBar = theme.beatsPerBar,
      output = this.levelGain;
    const chordIndex = Math.floor(this.bar / theme.barsPerChord) % theme.progression.length,
      chordDegree = theme.progression[chordIndex];
    const chordStart = this.bar % theme.barsPerChord === 0;
    const triad = [0, 2, 4].map((level) => degreeToMidi(theme, chordDegree + level));
    const root = triad[0] - 12;
    const humanize = () => (Math.random() - 0.5) * 0.02;
    if (this.bar % 4 === 0) this.planPhrase(chordDegree);
    // melody
    const phraseBeat = (this.bar % 4) * beatsPerBar;
    for (const event of this.phrase)
      if (event.beat >= phraseBeat && event.beat < phraseBeat + beatsPerBar) {
        playNote(
          event.instrument,
          barStart + (event.beat - phraseBeat) * beat + humanize(),
          degreeToMidi(theme, event.degree),
          event.velocity,
          event.duration * beat * 0.95,
          output,
        );
        // fragments: sometimes a soft octave or third under a long note, the left hand answering
        if (theme.isFragmentary && event.duration >= 3 && Math.random() < 0.4)
          playNote(
            theme.lead,
            barStart + (event.beat - phraseBeat) * beat + 0.03,
            degreeToMidi(theme, event.degree - 2),
            event.velocity * 0.5,
            event.duration * beat,
            output,
          );
      }
    // pad
    if (theme.pad && chordStart && theme.padVelocity > 0) {
      const padNotes = [root, triad[1], triad[2], triad[0] + 12].map((midi) =>
        theme.pad === 'warm' ? midi - 12 : midi,
      );
      playChord(
        theme.pad,
        barStart,
        padNotes,
        theme.padVelocity,
        theme.barsPerChord * beatsPerBar * beat * 1.02,
        output,
      );
    }
    switch (theme.accompaniment) {
      case 'strum': {
        const bassN = this.bar % 2 === 0 ? root - 12 : degreeToMidi(theme, chordDegree + 4) - 24;
        playNote('lute', barStart + humanize(), bassN, 0.55, beat, output);
        for (let k = 1; k < beatsPerBar; k++)
          triad.forEach((midi, i) =>
            playNote(
              'lute',
              barStart + k * beat + i * 0.014 + humanize(),
              midi - 12 + (i === 0 ? 12 : 0),
              0.24 - i * 0.03,
              beat * 0.8,
              output,
            ),
          );
        break;
      }
      case 'arp': {
        const notes = [root, triad[0], triad[1], triad[2], triad[0] + 12, triad[2]];
        for (let k = 0; k < beatsPerBar * 2; k++)
          if (k === 0 || Math.random() < 0.8)
            playNote(
              'harp',
              barStart + k * beat * 0.5 + humanize(),
              notes[k % notes.length],
              k === 0 ? 0.45 : 0.25,
              beat,
              output,
            );
        break;
      }
      case 'piano': {
        if (chordStart && Math.random() < 0.75) {
          playNote('piano', barStart + humanize(), root - 12, 0.4, beatsPerBar * beat * 2, output);
          if (Math.random() < 0.6)
            playNote('piano', barStart + beat * 0.5 + humanize(), root - 5, 0.25, beatsPerBar * beat * 2, output);
          if (Math.random() < 0.4)
            playNote('piano', barStart + beat * 1 + humanize(), triad[1], 0.22, beatsPerBar * beat * 2, output);
        }
        break;
      }
      case 'march': {
        if (chordStart) playDrum('timpani', barStart, 0.55, output, root - 12);
        for (let k = 0; k < beatsPerBar * 4; k++) {
          const s = k % 16;
          if (s === 4 || s === 12) playDrum('snare', barStart + k * beat * 0.25, 0.35, output);
          else if ((s === 14 || s === 15) && this.bar % 2 === 1)
            playDrum('snare', barStart + k * beat * 0.25, 0.18, output);
          else if (s === 0 || s === 8) playDrum('rim', barStart + k * beat * 0.25, 0.2, output);
        }
        break;
      }
      case 'drone': {
        if (this.bar % 4 === 0)
          playChord('drone', barStart, [theme.root - 24, theme.root - 17], 0.55, beatsPerBar * beat * 4.2, output, 2.5);
        break;
      }
    }
    if (theme.bellChance > 0 && Math.random() < theme.bellChance)
      playNote(
        'bell',
        barStart + Math.floor(Math.random() * beatsPerBar) * beat,
        triad[0] + (Math.random() < 0.5 ? 0 : -12),
        0.6,
        4,
        output,
      );
  }
}
