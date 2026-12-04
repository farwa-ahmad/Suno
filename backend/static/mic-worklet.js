/* Microphone -> 16 kHz 16-bit PCM chunks (100 ms) for the Gemini Live API. */
class MicProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000; // `sampleRate` is the AudioContext rate (often 48000)
    this.position = 0;
    this.samples = [];
    this.chunkSize = 1600;
  }

  process(inputs) {
    const input = inputs[0] && inputs[0][0];
    if (!input) return true;
    let level = 0;
    while (this.position < input.length) {
      const i = Math.floor(this.position);
      const frac = this.position - i;
      const a = input[i];
      const b = i + 1 < input.length ? input[i + 1] : a;
      const s = Math.max(-1, Math.min(1, a + (b - a) * frac));
      this.samples.push(s);
      level = Math.max(level, Math.abs(s));
      this.position += this.ratio;
    }
    this.position -= input.length;
    if (this.samples.length >= this.chunkSize) {
      const out = new Int16Array(this.samples.length);
      for (let k = 0; k < this.samples.length; k++) {
        const s = this.samples[k];
        out[k] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      this.port.postMessage({ pcm: out.buffer, level }, [out.buffer]);
      this.samples = [];
    }
    return true;
  }
}

registerProcessor("mic-processor", MicProcessor);
