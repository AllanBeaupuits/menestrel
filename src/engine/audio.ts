/** Retire les silences que la voix laisse autour d'une phrase : les pauses sont posées par nous. */
export function trimSilence(pcm: Float32Array, rate: number): Float32Array {
  let peak = 0;
  for (const s of pcm) peak = Math.max(peak, Math.abs(s));
  const floor = Math.max(0.002, peak * 0.01);
  let from = 0;
  let to = pcm.length - 1;
  while (from < to && Math.abs(pcm[from]!) < floor) from++;
  while (to > from && Math.abs(pcm[to]!) < floor) to--;
  return pcm.subarray(Math.max(0, from - Math.round(0.02 * rate)), Math.min(pcm.length, to + Math.round(0.06 * rate)));
}

/** Un fichier WAV mono 16 bits, suivi de `pause` millisecondes de silence. */
export function toWav(pcm: Float32Array, rate: number, pause: number): Blob {
  const total = pcm.length + Math.round((pause / 1000) * rate);
  const view = new DataView(new ArrayBuffer(44 + total * 2));
  const ascii = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + total * 2, true);
  ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, total * 2, true);
  // Quelques millisecondes de fondu évitent un clic aux deux bouts.
  const fade = Math.min(Math.round(0.004 * rate), pcm.length >> 1);
  for (let i = 0; i < pcm.length; i++) {
    const gain = Math.min(1, i / fade, (pcm.length - 1 - i) / fade);
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i]! * gain)) * 0x7fff, true);
  }
  return new Blob([view.buffer], { type: 'audio/wav' });
}
