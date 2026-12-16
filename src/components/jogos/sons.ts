"use client";

// Efeitos sonoros dos jogos, feitos na hora com a Web Audio API (nenhum arquivo para baixar).
// O navegador só deixa tocar som depois de um toque ou clique; até lá, os sons são ignorados.

export type Som = "carta" | "virar" | "embaralhar" | "ponto" | "minhaVitoria" | "fanfarra" | "tique" | "entrou";

const CHAVE_MUDO = "jogos:mudo";

let contexto: AudioContext | null = null;
let ruido: AudioBuffer | null = null;
let mudo = false;
if (typeof window !== "undefined") {
  try {
    mudo = window.localStorage.getItem(CHAVE_MUDO) === "1";
  } catch {
    mudo = false;
  }
}

export const estaMudo = () => mudo;
export function definirMudo(valor: boolean) {
  mudo = valor;
  try {
    window.localStorage.setItem(CHAVE_MUDO, valor ? "1" : "0");
  } catch {
    // sem localStorage (aba anônima), vale só nesta página
  }
}

/** Liga o áudio. Chame num toque ou clique (exigência dos navegadores). */
export function destravarAudio() {
  if (typeof window === "undefined") return;
  if (!contexto) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    contexto = new Ctor();
  }
  if (contexto.state === "suspended") void contexto.resume();
}

function bufferDeRuido(ctx: AudioContext) {
  if (ruido) return ruido;
  const n = Math.floor(ctx.sampleRate * 0.6);
  ruido = ctx.createBuffer(1, n, ctx.sampleRate);
  const dados = ruido.getChannelData(0);
  for (let i = 0; i < n; i++) dados[i] = Math.random() * 2 - 1;
  return ruido;
}

/** Chiado curto filtrado: papel deslizando, carta batendo na mesa. */
function chiado(ctx: AudioContext, saida: AudioNode, t: number, dur: number, de: number, ate: number, volume: number, q = 0.9) {
  const fonte = ctx.createBufferSource();
  fonte.buffer = bufferDeRuido(ctx);
  const filtro = ctx.createBiquadFilter();
  filtro.type = "bandpass";
  filtro.Q.value = q;
  filtro.frequency.setValueAtTime(de, t);
  filtro.frequency.exponentialRampToValueAtTime(ate, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  fonte.connect(filtro).connect(g).connect(saida);
  fonte.start(t, Math.random() * 0.3, dur + 0.05);
}

/** Nota com envelope curto. */
function nota(ctx: AudioContext, saida: AudioNode, t: number, freq: number, dur: number, volume: number, tipo: OscillatorType = "triangle") {
  const osc = ctx.createOscillator();
  osc.type = tipo;
  osc.frequency.setValueAtTime(freq, t);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(saida);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export function tocar(som: Som, volume = 1) {
  if (mudo || !contexto || contexto.state !== "running") return;
  const ctx = contexto;
  const saida = ctx.createGain();
  saida.gain.value = 0.6 * volume;
  saida.connect(ctx.destination);
  const t = ctx.currentTime + 0.01;
  switch (som) {
    case "carta":
      chiado(ctx, saida, t, 0.16, 3200, 700, 0.5);
      chiado(ctx, saida, t + 0.13, 0.05, 900, 400, 0.35, 2);
      break;
    case "virar":
      chiado(ctx, saida, t, 0.05, 5000, 2500, 0.35, 1.5);
      chiado(ctx, saida, t + 0.07, 0.07, 2400, 900, 0.45, 1.2);
      break;
    case "embaralhar":
      for (let i = 0; i < 7; i++) chiado(ctx, saida, t + i * 0.045 + Math.random() * 0.02, 0.06, 3800, 1500, 0.22, 1.4);
      break;
    case "ponto":
      [784, 988, 1319].forEach((f, i) => nota(ctx, saida, t + i * 0.09, f, 0.35, 0.18));
      break;
    case "minhaVitoria":
      [659, 784, 988, 1319, 1568].forEach((f, i) => nota(ctx, saida, t + i * 0.08, f, 0.45, 0.2));
      nota(ctx, saida, t + 0.42, 1976, 0.8, 0.08, "sine");
      break;
    case "fanfarra":
      [523, 659, 784].forEach((f, i) => nota(ctx, saida, t + i * 0.14, f, 0.22, 0.16, "square"));
      [523, 659, 784, 1047].forEach((f) => nota(ctx, saida, t + 0.48, f, 1.1, 0.09, "triangle"));
      break;
    case "tique":
      nota(ctx, saida, t, 1200, 0.06, 0.12, "sine");
      break;
    case "entrou":
      nota(ctx, saida, t, 523, 0.12, 0.1, "sine");
      nota(ctx, saida, t + 0.09, 784, 0.18, 0.1, "sine");
      break;
  }
}
