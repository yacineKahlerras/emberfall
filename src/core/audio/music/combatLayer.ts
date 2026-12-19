// The combat layer: drums, a string ostinato and a boss layer over the region theme, ending on a cadence.
// ---------- combat ----------
import type { Engine } from '../engine';
import type { Theme } from './types';
import { playDrum } from './drums';
import { playNote, playChord } from './instruments';
import { SCHEDULE_AHEAD } from './constants';
import { AEOLIAN, PHRYGIAN } from './scales';

export class CombatLayer {
  levelGain: GainNode;
  bossGain: GainNode;
  isOn = false;
  isEnding = false;
  nextStepTime = 0;
  stepIndex = 0;
  bar = 0;
  root = 45;
  scale = AEOLIAN;
  bpm = 128;
  idleTime = 0;
  constructor(engine: Engine) {
    this.levelGain = engine.ctx.createGain();
    this.levelGain.gain.value = 0.0001;
    this.levelGain.connect(engine.bus.music);
    this.bossGain = engine.ctx.createGain();
    this.bossGain.gain.value = 0.0001;
    this.bossGain.connect(this.levelGain);
  }
  start(time: number, theme: Theme) {
    if (this.isOn && !this.isEnding) return;
    this.root = 45 + ((((theme.root - 45) % 12) + 12) % 12);
    if (this.root > 50) this.root -= 12;
    this.scale = theme.id === 'fen' || theme.id === 'crypt' ? PHRYGIAN : AEOLIAN;
    this.isOn = true;
    this.isEnding = false;
    // a fight that restarts mid-cadence left next = Infinity: restart the pattern cleanly
    if (!Number.isFinite(this.nextStepTime) || this.nextStepTime < time) {
      this.nextStepTime = time + 0.05;
      this.stepIndex = 0;
      this.bar = 0;
      playDrum('taiko', this.nextStepTime, 1, this.levelGain);
      playDrum('cymbal', this.nextStepTime, 0.6, this.levelGain);
    }
    this.levelGain.gain.cancelScheduledValues(time);
    this.levelGain.gain.setTargetAtTime(0.5, time, 0.25);
  }
  isBossOn = false;
  setBoss(isOn: boolean, time: number) {
    if (isOn === this.isBossOn) return;
    this.isBossOn = isOn;
    this.bossGain.gain.setTargetAtTime(isOn ? 0.75 : 0.0001, time, isOn ? 0.4 : 1.5);
  }
  /** Combat is over: a V - I cadence with a timpani roll, then fade. */
  end(time: number) {
    if (!this.isOn || this.isEnding) return;
    this.isEnding = true;
    if (!Number.isFinite(this.nextStepTime)) this.nextStepTime = time;
    const sixteenth = 60 / this.bpm / 4;
    // finish at the next bar line
    let barTime = this.nextStepTime + ((16 - (this.stepIndex % 16)) % 16) * sixteenth;
    if (barTime < time + 0.1) barTime += sixteenth * 16;
    const root = this.root + 12,
      output = this.levelGain;
    const beat = 60 / this.bpm;
    // V (major, borrowed) on the bar line, timpani roll into I
    for (const midi of [root - 5, root - 1, root + 2]) playNote('brass', barTime, midi, 0.5, beat * 2, output);
    playChord('strings', barTime, [root - 17, root - 5, root - 1, root + 2], 0.6, beat * 2, output, 0.05);
    for (let i = 0; i < 8; i++)
      playDrum('timpani', barTime + beat + (i * beat) / 8, 0.25 + i * 0.06, output, root - 17);
    const tonicTime = barTime + beat * 2;
    for (const midi of [root - 12, root - 8, root - 5, root])
      playNote('brass', tonicTime, midi, 0.55, beat * 3, output);
    playChord('strings', tonicTime, [root - 24, root - 12, root - 8, root - 5, root + 4], 0.7, beat * 4, output, 0.05);
    playDrum('taiko', tonicTime, 0.9, output);
    playDrum('cymbal', tonicTime, 0.5, output);
    playDrum('timpani', tonicTime, 0.8, output, root - 24);
    this.nextStepTime = Infinity;
    this.levelGain.gain.setTargetAtTime(0.0001, tonicTime + beat * 3, 1.2);
    this.endTime = tonicTime + beat * 5;
  }
  endTime = 0;
  update(time: number) {
    if (this.isEnding && time > this.endTime) {
      this.isOn = false;
      this.isEnding = false;
      this.nextStepTime = 0;
    }
    if (!this.isOn || this.isEnding) return;
    const sixteenth = 60 / this.bpm / 4,
      output = this.levelGain,
      boss = this.bossGain;
    while (this.nextStepTime < time + SCHEDULE_AHEAD) {
      const step16 = this.stepIndex % 16,
        stepTime = this.nextStepTime,
        bar = Math.floor(this.stepIndex / 16);
      const prog = [0, 0, 5, 6],
        chordDegree = prog[bar % 4];
      const scaleLength = this.scale.length;
      const degreeToNote = (degree: number) =>
        this.root +
        this.scale[((degree % scaleLength) + scaleLength) % scaleLength] +
        12 * Math.floor(degree / scaleLength);
      const fill = bar % 4 === 3;
      // drums
      if (step16 === 0 || step16 === 8 || step16 === 10 || (step16 === 7 && bar % 2 === 1))
        playDrum('taiko', stepTime, step16 === 0 ? 1 : 0.7, output);
      if (fill && step16 >= 12) playDrum('tom', stepTime, 0.4 + (step16 - 12) * 0.12, output);
      if (step16 === 4 || step16 === 12) playDrum('snare', stepTime, 0.55, output);
      if (step16 % 2 === 0) playDrum('shaker', stepTime, step16 % 4 === 2 ? 0.8 : 0.45, output);
      // ostinato: an insistent eighth-note figure in the low strings
      if (step16 % 2 === 0) {
        const figure = [0, 0, 7, 0, 4, 0, 5, 4][(step16 / 2) % 8];
        playNote(
          'bass',
          stepTime,
          degreeToNote(chordDegree + figure),
          step16 === 0 ? 0.9 : 0.6,
          sixteenth * 1.6,
          output,
        );
      }
      if (step16 === 0)
        playChord(
          'strings',
          stepTime,
          [degreeToNote(chordDegree), degreeToNote(chordDegree + 2), degreeToNote(chordDegree + 4)].map((x) => x + 12),
          0.35,
          sixteenth * 16,
          output,
          0.15,
        );
      if (step16 === 0 && bar % 2 === 0) playNote('pizz', stepTime, degreeToNote(chordDegree) + 24, 0.5, 0.3, output);
      // boss: brass stabs, a choir, the timpani
      if (step16 === 0 || step16 === 6 || step16 === 12)
        for (const x of [degreeToNote(chordDegree), degreeToNote(chordDegree + 4)])
          playNote('brass', stepTime, x, step16 === 0 ? 0.75 : 0.5, sixteenth * 3, boss);
      if (step16 === 0 && bar % 2 === 0)
        playChord(
          'choir',
          stepTime,
          [degreeToNote(chordDegree) + 12, degreeToNote(chordDegree + 2) + 12, degreeToNote(chordDegree + 4) + 12],
          0.6,
          sixteenth * 32,
          boss,
          0.4,
        );
      if (step16 === 0) playDrum('timpani', stepTime, 0.7, boss, degreeToNote(chordDegree) - 12);
      if (fill && step16 >= 8) playDrum('taiko', stepTime, 0.35 + (step16 - 8) * 0.05, boss);
      this.stepIndex++;
      this.nextStepTime += sixteenth;
    }
  }
}
