// Inverter cores
document.getElementById("invertBtn").addEventListener("click", function () {
  const body = document.body;

  if (body.classList.contains("dark")) {
    body.classList.remove("dark");
    body.classList.add("light");
  } else {
    body.classList.remove("light");
    body.classList.add("dark");
  }
});
// Lista arquivos da pasta local `entrada/` (prefere Node fs quando disponível)
document.addEventListener("DOMContentLoaded", async () => {
  const lista = document.getElementById("lista");

  // Keep top-controls visually fixed regardless of browser zoom (ctrl+scroll)
  (function keepTopBarFixed() {
    const topBar = document.querySelector(".top-controls");
    const mainContainer = document.querySelector(".container");
    if (!topBar || !mainContainer) return;
    const TOP_HEIGHT_PX = 64; // matches CSS .top-controls height
    const ORIGINAL_CONTAINER_MARGIN = 110; // original margin-top in CSS
    let lastDpr = window.devicePixelRatio || 1;

    function updateTopBarScale() {
      const dpr = window.devicePixelRatio || 1;
      const scale = 1 / dpr;
      topBar.style.transformOrigin = "0 0";
      topBar.style.transform = `scale(${scale})`;
      // adjust spacing so content doesn't overlap the visually-scaled bar
      mainContainer.style.marginTop = `${Math.round(ORIGINAL_CONTAINER_MARGIN * scale)}px`;
      lastDpr = dpr;
    }

    // initial
    updateTopBarScale();
    // update on resize (covers many zoom cases)
    window.addEventListener("resize", updateTopBarScale);
    // fallback: poll for DPR changes in browsers that don't fire resize on zoom
    setInterval(() => {
      if ((window.devicePixelRatio || 1) !== lastDpr) updateTopBarScale();
    }, 300);
  })();

  // Accessible alert replacement for window.alert so NVDA reads messages
  function showAlert(msg) {
    try {
      const live = document.getElementById("liveAlert");
      if (!live) throw new Error("no live element");
      live.textContent = String(msg);
      // ensure screen readers announce it
      live.classList.remove("sr-only");
      // hide again after a few seconds to keep UI clean
      setTimeout(() => {
        live.classList.add("sr-only");
        live.textContent = "";
      }, 5000);
      return;
    } catch (e) {
      // fallback
      try {
        window.alert(msg);
      } catch (e2) {}
    }
  }

  // Helper: decode blob/file to AudioBuffer
  async function decodeAudioBufferFromArrayBuffer(arrayBuffer) {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    try {
      return await ac.decodeAudioData(arrayBuffer.slice(0));
    } finally {
      try {
        ac.close();
      } catch (e) {}
    }
  }

  // compute peak dB of an AudioBuffer
  function computePeakDb(audioBuffer) {
    let peak = 0;
    for (let ch = 0; ch < audioBuffer.numberOfChannels; ch++) {
      const d = audioBuffer.getChannelData(ch);
      for (let i = 0; i < d.length; i++)
        if (Math.abs(d[i]) > peak) peak = Math.abs(d[i]);
    }
    return peak > 0 ? 20 * Math.log10(peak) : -Infinity;
  }

  // render an AudioBuffer with a gain applied and return a WAV Blob
  async function renderBufferWithGainToWav(audioBuffer, gainLinear) {
    const numChannels = audioBuffer.numberOfChannels;
    const length = audioBuffer.length;
    const sampleRate = audioBuffer.sampleRate;
    const offline = new (
      window.OfflineAudioContext || window.webkitOfflineAudioContext
    )(numChannels, length, sampleRate);
    const src = offline.createBufferSource();
    src.buffer = audioBuffer;
    const gain = offline.createGain();
    gain.gain.value = gainLinear;
    src.connect(gain).connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();

    // encode to WAV (PCM16)
    const numCh = rendered.numberOfChannels;
    const sr = rendered.sampleRate;
    const samples = rendered.length * numCh;
    const bitsPerSample = 16;
    const blockAlign = (numCh * bitsPerSample) / 8;
    const byteRate = sr * blockAlign;
    const buffer = new ArrayBuffer(44 + samples * 2);
    const view = new DataView(buffer);
    function writeString(view, offset, string) {
      for (let i = 0; i < string.length; i++)
        view.setUint8(offset + i, string.charCodeAt(i));
    }
    writeString(view, 0, "RIFF");
    view.setUint32(4, 36 + samples * 2, true);
    writeString(view, 8, "WAVE");
    writeString(view, 12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numCh, true);
    view.setUint32(24, sr, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    writeString(view, 36, "data");
    view.setUint32(40, samples * 2, true);

    let offset = 44;
    const channelData = [];
    for (let ch = 0; ch < numCh; ch++)
      channelData.push(rendered.getChannelData(ch));
    for (let i = 0; i < rendered.length; i++) {
      for (let ch = 0; ch < numCh; ch++) {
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

  // Given a blob (wav/mp3), apply additional gain while ensuring peak <= targetPeakDb
  async function applyGainToBlobWithPeakLimit(
    blob,
    desiredGainLinear,
    targetPeakDb,
  ) {
    const ab = await blob.arrayBuffer();
    const decoded = await decodeAudioBufferFromArrayBuffer(ab);
    const currentPeakDb = computePeakDb(decoded);
    // compute allowed gain to not exceed targetPeakDb
    let allowedGain = desiredGainLinear;
    if (Number.isFinite(currentPeakDb) && Number.isFinite(targetPeakDb)) {
      const intendedPeakDb =
        currentPeakDb + 20 * Math.log10(desiredGainLinear || 1);
      if (intendedPeakDb > targetPeakDb) {
        allowedGain = Math.pow(10, (targetPeakDb - currentPeakDb) / 20);
      }
    }
    if (Math.abs(allowedGain - 1) < 1e-6) {
      // nothing to change (gain 1)
      return blob;
    }
    return await renderBufferWithGainToWav(decoded, allowedGain);
  }

  // Create a preview blob applying LUFS/Peak via adjuster, then extra per-item gain if needed
  async function createPreviewBlob(file, targetLufs, targetPeak, perItemGain) {
    // compute valid values
    const useLufs = Number.isFinite(targetLufs) ? targetLufs : -23;
    const usePeak = Number.isFinite(targetPeak) ? targetPeak : -1;
    if (
      !window.ajustador ||
      typeof window.ajustador.adjustFile !== "function"
    ) {
      // fallback: just apply perItemGain to original file
      const rawAb = await file.arrayBuffer();
      const decoded = await decodeAudioBufferFromArrayBuffer(rawAb);
      return await renderBufferWithGainToWav(decoded, perItemGain || 1);
    }
    // produce adjusted blob (approx LUFS + peak)
    const adjustedBlob = await window.ajustador.adjustFile(
      file,
      useLufs,
      usePeak,
    );
    let final = adjustedBlob;
    if (perItemGain && Math.abs(perItemGain - 1) >= 1e-6) {
      final = await applyGainToBlobWithPeakLimit(
        adjustedBlob,
        perItemGain,
        usePeak,
      );
    }
    // ensure minimum duration
    return await ensureMinDurationBlob(final, 0.4);
  }

  // Render audioBuffer to WAV ensuring a minimum length (minSamples)
  async function renderBufferWithMinLength(
    audioBuffer,
    minSamples,
    gainLinear = 1,
  ) {
    const numChannels = audioBuffer.numberOfChannels;
    const length = Math.max(audioBuffer.length, minSamples);
    const sr = audioBuffer.sampleRate;
    const offline = new (
      window.OfflineAudioContext || window.webkitOfflineAudioContext
    )(numChannels, length, sr);
    const src = offline.createBufferSource();
    src.buffer = audioBuffer;
    const gain = offline.createGain();
    gain.gain.value = gainLinear;
    src.connect(gain).connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();

    // encode to WAV (PCM16)
    const numCh = rendered.numberOfChannels;
    const sampleRate = rendered.sampleRate;
    const samples = rendered.length * numCh;
    const bitsPerSample = 16;
    const blockAlign = (numCh * bitsPerSample) / 8;
    const byteRate = sampleRate * blockAlign;
    const buffer = new ArrayBuffer(44 + samples * 2);
    const view = new DataView(buffer);
    function writeString(view, offset, string) {
      for (let i = 0; i < string.length; i++)
        view.setUint8(offset + i, string.charCodeAt(i));
    }
    writeString(view, 0, "RIFF");
    view.setUint32(4, 36 + samples * 2, true);
    writeString(view, 8, "WAVE");
    writeString(view, 12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numCh, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    writeString(view, 36, "data");
    view.setUint32(40, samples * 2, true);

    let offset = 44;
    const channelData = [];
    for (let ch = 0; ch < numCh; ch++)
      channelData.push(rendered.getChannelData(ch));
    for (let i = 0; i < rendered.length; i++) {
      for (let ch = 0; ch < numCh; ch++) {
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

  // Ensure a blob has at least minSeconds duration; if not, render with extra silence appended
  async function ensureMinDurationBlob(blob, minSeconds) {
    if (!blob) return blob;
    const ab = await blob.arrayBuffer();
    const decoded = await decodeAudioBufferFromArrayBuffer(ab);
    if (!decoded || decoded.duration >= minSeconds) return blob;
    const sr = decoded.sampleRate || 44100;
    const minSamples = Math.ceil(minSeconds * sr);
    return await renderBufferWithMinLength(decoded, minSamples, 1);
  }

  // Overlay audio selected by user (File)
  let selectedOverlayFile = null;
  const overlayBtn = document.getElementById("overlayBtn");
  const overlayInput = document.getElementById("overlayInput");
  if (overlayBtn && overlayInput) {
    overlayBtn.addEventListener("click", () => overlayInput.click());
    overlayInput.addEventListener("change", (ev) => {
      const f = (ev.target.files || [])[0];
      if (!f) return;
      selectedOverlayFile = f;
      overlayBtn.textContent = "Som ✓";
      overlayBtn.setAttribute("title", "Áudio selecionado: " + f.name);
      showAlert("Áudio selecionado: " + f.name);
    });
  }

  // monta lista a partir de handles (FileSystemFileHandle) ou File objects
  async function montarLista(arquivos) {
    const fs = require("fs");
    const path = require("path");
    const root =
      typeof __dirname !== "undefined"
        ? __dirname
        : path.dirname(decodeURIComponent(location.pathname));
    const possibleRoots = [root];
    if (typeof process !== "undefined" && process.resourcesPath) {
      possibleRoots.push(
        path.join(process.resourcesPath, "..", "app.asar.unpacked"),
        path.join(process.resourcesPath, "..", "app"),
        path.join(process.resourcesPath, ".."),
      );
    }
    const entradaPath = possibleRoots
      .map((candidate) => path.join(candidate, "entrada"))
      .find((candidate) => fs.existsSync(candidate));

    const items = (arquivos || []).map((name) => {
      const ext = path.extname(name).toLowerCase();
      const type =
        ext === ".wav" ? "audio/wav" : ext === ".mp3" ? "audio/mpeg" : "";
      return {
        name,
        getFile: async () => {
          const buffer = await fs.promises.readFile(
            path.join(entradaPath, name),
          );
          const arrayBuffer = buffer.buffer.slice(
            buffer.byteOffset,
            buffer.byteOffset + buffer.byteLength,
          );
          return new File([arrayBuffer], name, { type });
        },
      };
    });
    await montarListaDeFiles(items);
  }

  async function montarListaDeFiles(items) {
    // items: array of {name, getFile: async ()=>File} or File
    const arquivos = [];

    for (const it of items) {
      if (!it) continue;
      if (it.name && typeof it.getFile === "function") {
        arquivos.push({ name: it.name, getFile: () => it.getFile() });
      } else if (it instanceof File) {
        const file = it;
        arquivos.push({ name: file.name, getFile: async () => file });
      }
    }

    arquivos.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );

    // limpar e montar
    lista.innerHTML = "";

    arquivos.forEach(({ name, getFile }) => {
      const li = document.createElement("li");
      li.className = "item";
      // store getter for later batch operations
      li._getFile = getFile;
      li._name = name;

      li.innerHTML = `
        <span class="nome">${name}</span>
        <button class="play" aria-label="Tocar" title="Tocar">▶️</button>
          <input class="num1" type="number" inputmode="numeric" step="1" placeholder="LUFS" aria-label="LUFS">
          <input class="num2" type="number" inputmode="numeric" step="1" placeholder="Peak (dB)" aria-label="Peak">
        
        <button class="mix" aria-label="Ajustar" title="Ajustar">🎚️</button>
      `;

      const playBtn = li.querySelector(".play");
      let audio = null;
      let objectUrl = null;

      playBtn.addEventListener("click", async () => {
        try {
          if (!audio) {
            const file = await getFile();
            const rawLufs = li.querySelector(".num1").value;
            const rawPeak = li.querySelector(".num2").value;
            const targetLufs = parseNumberInput(rawLufs);
            const targetPeak = parseNumberInput(rawPeak);
            const perItemGain = 1;

            // show generating message
            playBtn.disabled = true;
            playBtn.textContent = "⏳";
            showAlert("Gerando pré-escuta...");

            let previewBlob = null;
            try {
              previewBlob = await createPreviewBlob(
                file,
                targetLufs,
                targetPeak,
                perItemGain,
              );
            } catch (e) {
              console.warn(
                "createPreviewBlob falhou, tocando arquivo original",
                e,
              );
              // fallback to raw file
              previewBlob = file;
            }

            objectUrl = URL.createObjectURL(previewBlob);
            audio = new Audio(objectUrl);

            // per-item gain was baked into the preview blob; do not apply extra realtime multiplier (avoids double-gain)

            // if overlay selected, create its audio
            let overlayObjectUrl = null;
            let overlayAudio = null;
            if (selectedOverlayFile) {
              try {
                overlayObjectUrl = URL.createObjectURL(selectedOverlayFile);
                overlayAudio = new Audio(overlayObjectUrl);
              } catch (e) {
                console.warn("Falha ao criar overlay audio", e);
                overlayAudio = null;
              }
            }

            const cleanup = () => {
              playBtn.textContent = "▶️";
              if (audio) audio = null;
              if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
                objectUrl = null;
              }
              if (overlayAudio) {
                try {
                  overlayAudio.pause();
                } catch (e) {}
                overlayAudio = null;
              }
              if (overlayObjectUrl) {
                URL.revokeObjectURL(overlayObjectUrl);
                overlayObjectUrl = null;
              }
            };

            audio.addEventListener("ended", cleanup);
            if (overlayAudio) overlayAudio.addEventListener("ended", cleanup);

            // overlay volume control removed; overlay plays at its original level

            // start both as close together as possible
            if (overlayAudio) {
              await Promise.all([audio.play(), overlayAudio.play()]);
            } else {
              await audio.play();
            }
            playBtn.textContent = "⏸️";
            playBtn.disabled = false;
          } else if (audio.paused) {
            try {
              await audio.play();
            } catch (e) {}
            playBtn.textContent = "⏸️";
          } else {
            try {
              audio.pause();
            } catch (e) {}
            playBtn.textContent = "▶️";
          }
        } catch (err) {
          console.error("Erro ao tocar arquivo", err);
          showAlert(
            "Erro ao tocar arquivo: " +
              (err && err.message ? err.message : err),
          );
        }
      });

      const mixBtn = li.querySelector(".mix");

      // analyze file and prefill inputs
      (async () => {
        try {
          const file = await getFile();
          if (
            window.ajustador &&
            typeof window.ajustador.analyzeFile === "function"
          ) {
            const info = await window.ajustador.analyzeFile(file);
            const n1 = li.querySelector(".num1");
            const n2 = li.querySelector(".num2");
            if (info && typeof info.lufs === "number")
              n1.value = Math.round(info.lufs).toString();
            if (info && typeof info.peak === "number")
              n2.value = Math.round(info.peak).toString();
          }
        } catch (err) {
          console.warn("analyzeFile falhou", err);
        }
      })();

      mixBtn.addEventListener("click", async () => {
        mixBtn.disabled = true;
        mixBtn.textContent = "⏳";
        try {
          const file = await getFile();
          const rawLufs = li.querySelector(".num1").value;
          const rawPeak = li.querySelector(".num2").value;
          const targetLufs = parseNumberInput(rawLufs);
          const targetPeak = parseNumberInput(rawPeak);

          const targetLufsValid = Number.isFinite(targetLufs);
          const targetPeakValid = Number.isFinite(targetPeak);

          if (!targetLufsValid && !targetPeakValid) {
            showAlert(
              "Valores inválidos. LUFS deve estar entre -70 e 0 (ex: -23,5). Peak entre -100 e 0 (ex: -1).",
            );
            throw new Error("Valores inválidos");
          }

          const useLufs = targetLufsValid ? targetLufs : null;
          const usePeak = targetPeakValid ? targetPeak : null;

          if (
            !window.ajustador ||
            typeof window.ajustador.adjustFile !== "function"
          )
            throw new Error("ajustador não disponível");

          const blob = await window.ajustador.adjustFile(
            file,
            useLufs ?? -23,
            usePeak ?? -1,
          );
          // ensure minimum duration
          const blobSafe = await ensureMinDurationBlob(blob, 0.4);

          // save blob to saida inside selectedDirHandle if available, otherwise ask user
          const outBase = name.replace(/\.[^.]+$/, "");
          await saveBlobToSaida(blobSafe, `${outBase}.mp3`);
        } catch (err) {
          console.error("Erro ao ajustar arquivo", err);
          showAlert(
            "Erro ao ajustar: " + (err && err.message ? err.message : err),
          );
        } finally {
          mixBtn.disabled = false;
          mixBtn.textContent = "🎚️";
        }
      });

      lista.appendChild(li);
    });
  }

  // Helper: parse numeric inputs but only accept integers (no decimals); returns number or NaN
  function parseNumberInput(str) {
    if (str === undefined || str === null) return NaN;
    const s = String(str).trim();
    // allow comma as thousands/locale? we disallow decimals completely
    if (s.length === 0) return NaN;
    if (!/^-?\d+$/.test(s)) return NaN;
    return parseInt(s, 10);
  }

  // Handler para o botão de selecionar pasta
  const folderBtn = document.getElementById("folderBtn");
  const folderInput = document.getElementById("folderInput");

  // keep reference to directory handle when user picked entrada via showDirectoryPicker
  let selectedDirHandle = null;
  let selectedOutDirHandle = null;
  // removed reuseOutCheckbox per UI update

  async function wavBlobToMp3Blob(wavBlob) {
    // try to ensure lamejs is loaded; loader script (js/lib/lame.min.js) should attempt to load it
    if (!window.lamejs) {
      // attempt to dynamically load local file
      await new Promise((resolve) => {
        let loaded = false;
        const check = () => {
          if (window.lamejs) {
            loaded = true;
            resolve(true);
          }
        };

        check();
        if (loaded) return;

        const s = document.createElement("script");
        s.src = "/js/lib/lame.min.js";
        s.async = true;
        s.onload = () => setTimeout(check, 50);
        s.onerror = () => {
          // try CDN directly
          const s2 = document.createElement("script");
          s2.src = "https://unpkg.com/lamejs@1.2.0/lame.min.js";
          s2.async = true;
          s2.onload = () => setTimeout(check, 50);
          s2.onerror = () => resolve(false);
          document.head.appendChild(s2);
        };
        document.head.appendChild(s);

        // timeout fallback
        setTimeout(() => resolve(!!window.lamejs), 8000);
      });
    }

    if (!window.lamejs)
      throw new Error("lamejs não encontrado (verifique js/lib/lame.min.js)");
    const ab = await wavBlob.arrayBuffer();
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const audioBuffer = await ac.decodeAudioData(ab.slice(0));
    const numChannels = audioBuffer.numberOfChannels;
    const sampleRate = audioBuffer.sampleRate;

    const mp3encoder = new window.lamejs.Mp3Encoder(
      numChannels,
      sampleRate,
      128,
    );

    const samples = audioBuffer.length;
    const left = audioBuffer.getChannelData(0);
    const right = numChannels > 1 ? audioBuffer.getChannelData(1) : null;

    const maxSamples = 1152;
    const mp3Data = [];

    for (let i = 0; i < samples; i += maxSamples) {
      const leftChunk = left.subarray(i, i + maxSamples);
      let mp3buf;
      if (numChannels === 1) {
        const left16 = floatTo16BitPCM(leftChunk);
        mp3buf = mp3encoder.encodeBuffer(left16);
      } else {
        const left16 = floatTo16BitPCM(leftChunk);
        const rightChunk = right.subarray(i, i + maxSamples);
        const right16 = floatTo16BitPCM(rightChunk);
        mp3buf = mp3encoder.encodeBuffer(left16, right16);
      }
      if (mp3buf.length > 0) mp3Data.push(mp3buf);
    }
    const flush = mp3encoder.flush();
    if (flush.length > 0) mp3Data.push(flush);

    // concat
    const blob = new Blob(mp3Data, { type: "audio/mpeg" });
    try {
      ac.close();
    } catch (e) {
      /* ignore */
    }
    return blob;
  }

  function floatTo16BitPCM(float32Array) {
    const out = new Int16Array(float32Array.length);
    for (let i = 0; i < float32Array.length; i++) {
      let s = Math.max(-1, Math.min(1, float32Array[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }

  async function saveBlobToSaida(blob, outName) {
    // Ensure outName has .mp3
    if (!/\.mp3$/i.test(outName)) {
      outName = outName.replace(/\.[^.]+$/, "") + ".mp3";
    }

    // If in Electron, ask user to pick directory
    if (
      typeof process !== "undefined" &&
      process.versions &&
      process.versions.electron &&
      window.electronAPI
    ) {
      try {
        const result = await window.electronAPI.showOpenDialog({
          properties: ["openDirectory"],
        });
        if (!result.canceled && result.filePaths.length > 0) {
          const fs = require("fs");
          const path = require("path");
          const outPath = path.join(result.filePaths[0], outName);
          const arrayBuffer = await blob.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          fs.writeFileSync(outPath, buffer);
          showAlert(`Arquivo salvo em: ${outPath}`);
          return;
        }
      } catch (err) {
        console.warn("Falha ao salvar com dialog", err);
      }
    }

    // if blob is WAV, try to convert to MP3 using lamejs
    if (blob && blob.type === "audio/wav") {
      try {
        blob = await wavBlobToMp3Blob(blob);
      } catch (err) {
        // propagate helpful error
        throw new Error("Conversão para MP3 falhou: " + err.message);
      }
    }

    // try to use selectedOutDirHandle first
    try {
      if (selectedOutDirHandle && selectedOutDirHandle.getFileHandle) {
        const fh = await selectedOutDirHandle.getFileHandle(outName, {
          create: true,
        });
        const writable = await fh.createWritable();
        await writable.write(blob);
        await writable.close();
        return;
      }

      // fallback: if user previously selected input dir, create 'saida' inside it
      if (selectedDirHandle && selectedDirHandle.getDirectoryHandle) {
        try {
          const outDir = await selectedDirHandle.getDirectoryHandle("saida", {
            create: true,
          });
          const fh = await outDir.getFileHandle(outName, { create: true });
          const writable = await fh.createWritable();
          await writable.write(blob);
          await writable.close();
          return;
        } catch (err) {
          // ignore and fall through to asking the user
        }
      }
    } catch (err) {
      console.warn(
        "Falha ao salvar em selectedDirHandle, pedindo pasta ao usuário",
        err,
      );
    }

    // ask user to pick output folder (will save directly into it)
    if (window.showDirectoryPicker) {
      const base = await window.showDirectoryPicker({ startIn: "documents" });
      // persist selection for this run
      selectedOutDirHandle = base;
      const fh = await base.getFileHandle(outName, { create: true });
      const writable = await fh.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    }

    // fallback: trigger download
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = outName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  if (folderBtn) {
    folderBtn.addEventListener("click", async () => {
      // Primeiro tentar File System Access API
      if (window.showDirectoryPicker) {
        try {
          // Nota: por razões de segurança não é possível abrir diretamente uma pasta arbitrária
          // (como ./entrada) sem interação do usuário. Podemos sugerir um 'startIn' como 'music'.
          const dirHandle = await window.showDirectoryPicker({
            startIn: "music",
          });
          const files = [];

          // save handle so we can write into saida later
          selectedDirHandle = dirHandle;

          for await (const entry of dirHandle.values()) {
            if (entry.kind === "file" && /\.(mp3|wav)$/i.test(entry.name)) {
              files.push(entry);
            }
          }

          // show converter controls now that folder selected
          const converterControls =
            document.getElementById("converterControls");
          if (converterControls) converterControls.style.display = "";
          // hide folder selection UI
          const folderBtnEl = document.getElementById("folderBtn");
          if (folderBtnEl) folderBtnEl.style.display = "none";
          const folderInputEl = document.getElementById("folderInput");
          if (folderInputEl) folderInputEl.style.display = "none";

          files.sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
          );
          await montarListaDeFiles(files);
          return;
        } catch (err) {
          console.warn("showDirectoryPicker falhou ou foi cancelado", err);
        }
      }

      // Fallback para input[webkitdirectory]
      if (folderInput) {
        folderInput.value = null;
        folderInput.click();
      }
    });
  }

  // Quando o usuário selecionar via input[webkitdirectory]
  if (folderInput) {
    folderInput.addEventListener("change", async (ev) => {
      const files = Array.from(ev.target.files || []).filter((f) =>
        /\.(mp3|wav)$/i.test(f.name),
      );
      // map to Files
      files.sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      );
      await montarListaDeFiles(files);
    });
  }

  // Batch convert button
  const batchBtn = document.getElementById("batchConvert");
  if (batchBtn) {
    batchBtn.addEventListener("click", async () => {
      batchBtn.disabled = true;
      batchBtn.textContent = "⏳ Convertendo...";
      try {
        const targetLufs = parseNumberInput(
          document.getElementById("batchLufs").value,
        );
        const targetPeak = parseNumberInput(
          document.getElementById("batchPeak").value,
        );

        if (!Number.isFinite(targetLufs)) {
          showAlert("LUFS alvo inválido. Informe um número válido.");
          throw new Error("LUFS alvo inválido");
        }
        if (!Number.isFinite(targetPeak)) {
          showAlert("Peak alvo inválido. Informe um número válido.");
          throw new Error("Peak alvo inválido");
        }

        const items = Array.from(document.querySelectorAll("#lista .item"));
        for (const item of items) {
          try {
            const getFile = item._getFile;
            if (!getFile) continue;
            const file = await getFile();
            const blob = await window.ajustador.adjustFile(
              file,
              targetLufs,
              targetPeak,
            );
            const blobSafe = await ensureMinDurationBlob(blob, 0.4);
            const outName = `${item._name.replace(/\.[^.]+$/, "")}.mp3`;
            await saveBlobToSaida(blobSafe, outName);
          } catch (err) {
            console.error("Erro no item batch", err);
          }
        }
        showAlert("Conversão em lote finalizada. Confira a pasta saida.");
      } catch (err) {
        console.error(err);
        showAlert("Erro na conversão em lote: " + (err.message || err));
      } finally {
        batchBtn.disabled = false;
        batchBtn.textContent = "Converter todos";
      }
    });
  }

  // New controls: apply batch values and conversion buttons
  const applyBatchBtn = document.getElementById("applyBatchValues");
  const convertUsingBatchBtn = document.getElementById("convertUsingBatch");
  const convertUsingIndividualBtn = document.getElementById(
    "convertUsingIndividual",
  );

  if (applyBatchBtn) {
    applyBatchBtn.addEventListener("click", () => {
      const batchLufs = parseNumberInput(
        document.getElementById("batchLufs").value,
      );
      const batchPeak = parseNumberInput(
        document.getElementById("batchPeak").value,
      );
      if (!Number.isFinite(batchLufs) && !Number.isFinite(batchPeak)) {
        showAlert("Insira LUFS ou Peak válidos para aplicar a todos.");
        return;
      }
      const items = Array.from(document.querySelectorAll("#lista .item"));
      for (const item of items) {
        if (Number.isFinite(batchLufs))
          item.querySelector(".num1").value = batchLufs.toString();
        if (Number.isFinite(batchPeak))
          item.querySelector(".num2").value = batchPeak.toString();
      }
      showAlert("Valores aplicados a todos os itens.");
    });
  }

  async function ensureOutputDirForRun() {
    // ask user to pick output folder for this run
    if (window.showDirectoryPicker) {
      try {
        const out = await window.showDirectoryPicker({ startIn: "documents" });
        selectedOutDirHandle = out;
        return true;
      } catch (err) {
        console.warn("Seleção de pasta de saída cancelada", err);
        return false;
      }
    }
    return false;
  }

  if (convertUsingBatchBtn) {
    convertUsingBatchBtn.addEventListener("click", async () => {
      convertUsingBatchBtn.disabled = true;
      convertUsingBatchBtn.textContent = "⏳ Preparando...";
      try {
        const batchLufs = parseNumberInput(
          document.getElementById("batchLufs").value,
        );
        const batchPeak = parseNumberInput(
          document.getElementById("batchPeak").value,
        );
        if (!Number.isFinite(batchLufs)) {
          showAlert("LUFS alvo inválido. Informe um número válido.");
          return;
        }
        if (!Number.isFinite(batchPeak)) {
          showAlert("Peak alvo inválido. Informe um número válido.");
          return;
        }

        const ok = await ensureOutputDirForRun();
        if (!ok) {
          showAlert("Pasta de saída é necessária para salvar os arquivos.");
          return;
        }

        const items = Array.from(document.querySelectorAll("#lista .item"));
        for (const item of items) {
          try {
            const getFile = item._getFile;
            if (!getFile) continue;
            const file = await getFile();
            const blob = await window.ajustador.adjustFile(
              file,
              batchLufs,
              batchPeak,
            );
            const blobSafe = await ensureMinDurationBlob(blob, 0.4);
            const outName = `${item._name.replace(/\.[^.]+$/, "")}.mp3`;
            await saveBlobToSaida(blobSafe, outName);
          } catch (err) {
            console.error("Erro no item batch", err);
          }
        }
        showAlert("Conversão em lote (valor único) finalizada.");
      } finally {
        convertUsingBatchBtn.disabled = false;
        convertUsingBatchBtn.textContent = "Converter todos (usar valor único)";
        selectedOutDirHandle = null;
      }
    });
  }

  if (convertUsingIndividualBtn) {
    convertUsingIndividualBtn.addEventListener("click", async () => {
      convertUsingIndividualBtn.disabled = true;
      convertUsingIndividualBtn.textContent = "⏳ Preparando...";
      try {
        const ok = await ensureOutputDirForRun();
        if (!ok) {
          showAlert("Pasta de saída é necessária para salvar os arquivos.");
          return;
        }

        const items = Array.from(document.querySelectorAll("#lista .item"));
        for (const div of items) {
          try {
            const getFile = div._getFile;
            if (!getFile) continue;
            const rawLufs = div.querySelector(".num1").value;
            const rawPeak = div.querySelector(".num2").value;
            const targetLufs = parseNumberInput(rawLufs);
            const targetPeak = parseNumberInput(rawPeak);
            const validLufs = Number.isFinite(targetLufs);
            const validPeak = Number.isFinite(targetPeak);
            if (!validLufs && !validPeak) {
              console.warn("Ignorando item com valores inválidos", item._name);
              continue;
            }

            const file = await getFile();
            const blob = await window.ajustador.adjustFile(
              file,
              validLufs ? targetLufs : -23,
              validPeak ? targetPeak : -1,
            );
            const blobSafe = await ensureMinDurationBlob(blob, 0.4);
            const outName = `${item._name.replace(/\.[^.]+$/, "")}.mp3`;
            await saveBlobToSaida(blobSafe, outName);
          } catch (err) {
            console.error("Erro no item individual", err);
          }
        }
        showAlert("Conversão em lote (valores individuais) finalizada.");
      } finally {
        convertUsingIndividualBtn.disabled = false;
        convertUsingIndividualBtn.textContent =
          "Converter todos (usar valores individuais)";
        selectedOutDirHandle = null;
      }
    });
  }

  // Tenta usar Node FS (ambientes offline como Electron ou Node-enabled)
  try {
    if (typeof require === "function") {
      const fs = require("fs");
      const path = require("path");

      const root =
        typeof __dirname !== "undefined"
          ? __dirname
          : path.dirname(decodeURIComponent(location.pathname));
      const possibleRoots = [root];
      if (typeof process !== "undefined" && process.resourcesPath) {
        possibleRoots.push(
          path.join(process.resourcesPath, "..", "app.asar.unpacked"),
          path.join(process.resourcesPath, "..", "app"),
          path.join(process.resourcesPath, ".."),
        );
      }
      const entradaPath = possibleRoots
        .map((candidate) => path.join(candidate, "entrada"))
        .find((candidate) => fs.existsSync(candidate));

      if (entradaPath) {
        let arquivos = fs
          .readdirSync(entradaPath)
          .filter((f) => /\.(mp3|wav)$/i.test(f));
        arquivos.sort((a, b) =>
          a.localeCompare(b, undefined, { sensitivity: "base" }),
        );
        montarLista(arquivos);
        return;
      }
    }
  } catch (err) {
    console.warn(
      "Node FS não disponível ou ocorreu erro; prosseguindo com fallback.",
      err,
    );
  }

  // Fallback: tenta buscar /list (caso o usuário esteja rodando um servidor local)
  try {
    const res = await fetch("/list");
    if (res.ok) {
      const arquivos = await res.json();
      arquivos.sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: "base" }),
      );
      montarLista(arquivos);
      return;
    }
  } catch (err) {
    // ignora
  }

  lista.innerHTML =
    "<p>Não foi possível listar a pasta <strong>entrada/</strong>. Abra o app em um ambiente que permita leitura local (Node/Electron) ou rode um servidor local.</p>";
});
