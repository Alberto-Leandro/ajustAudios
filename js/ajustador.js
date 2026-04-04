// ajustador.js (browser-friendly)
// Exposes `window.ajustador` with methods:
// - analyzeFile(File) => { lufs, peak }
// - adjustFile(File, targetLufs, targetPeak, outputDirHandle?, outName?) => writes file to outputDirHandle/saida or returns Blob

(function () {
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  // Ensure context is running
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }

  function calcRmsAndPeak(audioBuffer) {
    let sum = 0;
    let count = 0;
    let peak = 0;
    for (let ch = 0; ch < audioBuffer.numberOfChannels; ch++) {
      const d = audioBuffer.getChannelData(ch);
      for (let i = 0; i < d.length; i++) {
        const v = d[i];
        sum += v * v;
        count++;
        if (Math.abs(v) > peak) peak = Math.abs(v);
      }
    }
    const rms = Math.sqrt(sum / Math.max(1, count));
    const db = rms > 0 ? 20 * Math.log10(rms) : -Infinity;
    const peakDb = peak > 0 ? 20 * Math.log10(peak) : -Infinity;
    return { rms, lufsApprox: db, peak: peakDb };
  }

  function encodeWAV(audioBuffer) {
    const numChannels = audioBuffer.numberOfChannels;
    const sampleRate = audioBuffer.sampleRate;
    const format = 1; // PCM
    const bitsPerSample = 16;

    const samples = audioBuffer.length * numChannels;
    const blockAlign = (numChannels * bitsPerSample) / 8;
    const byteRate = sampleRate * blockAlign;

    const buffer = new ArrayBuffer(44 + samples * 2);
    const view = new DataView(buffer);

    /* RIFF identifier */ writeString(view, 0, "RIFF");
    /* file length */ view.setUint32(4, 36 + samples * 2, true);
    /* RIFF type */ writeString(view, 8, "WAVE");
    /* format chunk identifier */ writeString(view, 12, "fmt ");
    /* format chunk length */ view.setUint32(16, 16, true);
    /* sample format (raw) */ view.setUint16(20, format, true);
    /* channel count */ view.setUint16(22, numChannels, true);
    /* sample rate */ view.setUint32(24, sampleRate, true);
    /* byte rate (sample rate * block align) */ view.setUint32(
      28,
      byteRate,
      true,
    );
    /* block align (channel count * bytes per sample) */ view.setUint16(
      32,
      blockAlign,
      true,
    );
    /* bits per sample */ view.setUint16(34, bitsPerSample, true);
    /* data chunk identifier */ writeString(view, 36, "data");
    /* data chunk length */ view.setUint32(40, samples * 2, true);

    // write interleaved PCM16
    let offset = 44;
    const channelData = [];
    for (let ch = 0; ch < numChannels; ch++)
      channelData.push(audioBuffer.getChannelData(ch));

    for (let i = 0; i < audioBuffer.length; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        let sample = channelData[ch][i];
        // allow distortion: no clamping
        view.setInt16(
          offset,
          sample < 0 ? sample * 0x8000 : sample * 0x7fff,
          true,
        );
        offset += 2;
      }
    }

    return new Blob([view], { type: "audio/wav" });
  }

  function writeString(view, offset, string) {
    for (let i = 0; i < string.length; i++)
      view.setUint8(offset + i, string.charCodeAt(i));
  }

  async function decodeArrayBuffer(arrayBuffer) {
    return await audioCtx.decodeAudioData(arrayBuffer.slice(0));
  }

  async function analyzeFile(file) {
    const ab = await file.arrayBuffer();
    const audioBuffer = await decodeArrayBuffer(ab);
    const { lufsApprox, peak } = calcRmsAndPeak(audioBuffer);
    return { lufs: lufsApprox, peak };
  }

  // Adjusts to target LUFS (approx via RMS) and ensures peak <= targetPeak by additional scaling.
  async function adjustFile(file, targetLufs, targetPeak) {
    const ab = await file.arrayBuffer();
    const audioBuffer = await decodeArrayBuffer(ab);

    const info = calcRmsAndPeak(audioBuffer);
    const currentLufs = info.lufsApprox;
    const currentPeak = info.peak;

    const gainDb = targetLufs - currentLufs; // target - current
    const gainLinear = Math.pow(10, gainDb / 20);

    // Clone buffer to modify
    const numChannels = audioBuffer.numberOfChannels;
    const length = audioBuffer.length;
    const sr = audioBuffer.sampleRate;
    const outBuffer = audioCtx.createBuffer(numChannels, length, sr);

    for (let ch = 0; ch < numChannels; ch++) {
      const inData = audioBuffer.getChannelData(ch);
      const outData = outBuffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        outData[i] = inData[i] * gainLinear;
      }
    }

    // Recalculate peak after LUFS gain
    let newPeak = 0;
    for (let ch = 0; ch < outBuffer.numberOfChannels; ch++) {
      const d = outBuffer.getChannelData(ch);
      for (let i = 0; i < d.length; i++)
        if (Math.abs(d[i]) > newPeak) newPeak = Math.abs(d[i]);
    }
    const newPeakDb = newPeak > 0 ? 20 * Math.log10(newPeak) : -Infinity;

    if (newPeakDb > targetPeak) {
      const reduceDb = targetPeak - newPeakDb;
      const reduceLinear = Math.pow(10, reduceDb / 20);
      for (let ch = 0; ch < outBuffer.numberOfChannels; ch++) {
        const d = outBuffer.getChannelData(ch);
        for (let i = 0; i < d.length; i++) d[i] *= reduceLinear;
      }
    }

    const blob = encodeWAV(outBuffer);
    return blob; // caller can save
  }

  // attach to window
  window.ajustador = {
    analyzeFile,
    adjustFile,
  };
})();
