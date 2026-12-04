/* 洛克小助手 · 语音采集 AudioWorklet
   仅把麦克风的单声道 Float32 帧批量传给主线程；不联网、不写盘、不保存录音。 */
class VoiceProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(0);
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch || !ch.length) return true;
    const merged = new Float32Array(this.buf.length + ch.length);
    merged.set(this.buf, 0);
    merged.set(ch, this.buf.length);
    if (merged.length >= 2048) {
      this.port.postMessage({ pcm: merged }, [merged.buffer]);
      this.buf = new Float32Array(0);
    } else {
      this.buf = merged;
    }
    return true;
  }
}
registerProcessor('voice-processor', VoiceProcessor);
