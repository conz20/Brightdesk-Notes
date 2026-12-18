// Hands microphone sound to the Pages window in tenth-of-a-second pieces.
/* global AudioWorkletProcessor, registerProcessor */
class BrightdeskSpeechCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.piece = new Float32Array(1600);
    this.filled = 0;
  }

  process([input]) {
    for (const value of input[0] || []) {
      this.piece[this.filled++] = value;
      if (this.filled === this.piece.length) {
        this.port.postMessage(this.piece, [this.piece.buffer]);
        this.piece = new Float32Array(1600);
        this.filled = 0;
      }
    }
    return true;
  }
}

registerProcessor('brightdesk-speech-capture', BrightdeskSpeechCapture);
