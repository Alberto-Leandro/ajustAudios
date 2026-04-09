// Inverter cores
console.log("App.js carregado - inicializando botões");
document.getElementById("invertBtn").addEventListener("click", function () {
  console.log("Botão Inverter clicado");
  const body = document.body;

  if (body.classList.contains("dark")) {
    body.classList.remove("dark");
    body.classList.add("light");
  } else {
    body.classList.remove("light");
    body.classList.add("dark");
  }
});

// Overlay audio selected by user (File)
let selectedOverlayFile = null;
const overlayBtn = document.getElementById("overlayBtn");
const overlayInput = document.getElementById("overlayInput");
if (overlayBtn && overlayInput) {
  console.log("Adicionando event listener para overlayBtn");
  overlayBtn.addEventListener("click", () => {
    console.log("Botão Som clicado");
    overlayInput.click();
  });
  overlayInput.addEventListener("change", (ev) => {
    const f = (ev.target.files || [])[0];
    if (!f) return;
    selectedOverlayFile = f;
    overlayBtn.textContent = "Som ✓";
    overlayBtn.setAttribute("title", "Áudio selecionado: " + f.name);
    showAlert("Áudio selecionado: " + f.name);
  });
} else {
  console.error("overlayBtn ou overlayInput não encontrado no DOM");
}
// Lista arquivos da pasta local `entrada/` (prefere Node fs quando disponível)
document.addEventListener("DOMContentLoaded", async () => {
  const lista = document.getElementById("lista");

  const httpApi = {
    async select_input_directory() {
      const response = await fetch("/api/select-input", { method: "POST" });
      const payload = await response.json();
      return payload.path || null;
    },
    async select_output_directory() {
      const response = await fetch("/api/select-output", { method: "POST" });
      const payload = await response.json();
      return payload.path || null;
    },
    async list_audio_files(inputPath) {
      const query = new URLSearchParams({ inputPath: String(inputPath || "") });
      const response = await fetch(`/api/list-audio-files?${query.toString()}`);
      const payload = await response.json();
      return payload.files || [];
    },
    async read_audio_file(inputPath, filename) {
      const query = new URLSearchParams({
        inputPath: String(inputPath || ""),
        filename: String(filename || ""),
      });
      const response = await fetch(`/api/read-audio-file?${query.toString()}`);
      return response.json();
    },
    async save_output_file(outputPath, outName, base64Data, mimeType) {
      const response = await fetch("/api/save-output-file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outputPath, outName, base64Data, mimeType }),
      });
      return response.json();
    },
    async log_error(message) {
      await fetch("/api/log-error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      return true;
    },
  };

  function getHostApi() {
    if (
      window.pywebview &&
      window.pywebview.api &&
      typeof window.pywebview.api.select_input_directory === "function"
    ) {
      return window.pywebview.api;
    }
    return httpApi;
  }

  async function logHostError(message) {
    try {
      const api = getHostApi();
      if (typeof api.log_error === "function") {
        await api.log_error(String(message));
      }
    } catch (err) {
      console.error("Falha ao logar erro no host:", err);
    }
  }

  function arrayBufferToBase64(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode(...chunk);
    }
    return btoa(binary);
  }

  function base64ToFile(base64Data, name, mimeType) {
    const binary = atob(base64Data || "");
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new File([bytes.buffer], name, {
      type: mimeType || "application/octet-stream",
    });
  }

  // Testar disponibilidade da API Python após carregamento
  (async () => {
    try {
      const api = getHostApi();
      if (typeof api.select_input_directory !== "function") {
        throw new Error("API Python incompleta no carregamento da página.");
      }
      console.log("API Python disponível:", api);
    } catch (err) {
      console.error("Erro na API Python:", err);
      showAlert(
        "Erro: " +
          err.message +
          ". Este aplicativo deve ser executado em Python.",
      );
      await logHostError(
        `Erro na API Python no carregamento: ${err.message || err}`,
      );
    }
  })();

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

  // monta lista a partir de handles (FileSystemFileHandle) ou File objects
  async function montarLista(arquivos) {
    const inputPath = selectedInputPath;
    if (!inputPath) {
      throw new Error("Pasta de entrada não foi selecionada.");
    }

    const api = getHostApi();
    const items = (arquivos || []).map((name) => ({
      name,
      getFile: async () => {
        const payload = await api.read_audio_file(inputPath, name);
        if (!payload || !payload.ok) {
          throw new Error(
            (payload && payload.error) || `Erro ao ler arquivo ${name}`,
          );
        }
        return base64ToFile(payload.data, name, payload.mimeType);
      },
    }));

    await montarListaDeFiles(items);
    window.appTest = window.appTest || {};
    window.appTest.montarLista = montarLista;
    window.appTest.montarListaDeFiles = montarListaDeFiles;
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
          <input class="num1" type="number" min="-100" max="100" inputmode="numeric" step="1" placeholder="LUFS" aria-label="LUFS">
          <input class="num2" type="number" inputmode="numeric" step="1" min="-100" max="100" placeholder="Peak (dB)" aria-label="Peak">
        
        <button class="mix" aria-label="Ajustar" title="Ajustar">🎚️</button>
      `;

      const playBtn = li.querySelector(".play");
      let audio = null;
      let objectUrl = null;
      let isGenerating = false;

      playBtn.addEventListener("click", async () => {
        if (isGenerating) return;
        try {
          if (!audio) {
            const file = await getFile();
            const rawLufs = li.querySelector(".num1").value;
            const rawPeak = li.querySelector(".num2").value;
            const targetLufs = parseNumberInput(rawLufs);
            const targetPeak = parseNumberInput(rawPeak);
            const perItemGain = 1;

            // show generating message
            isGenerating = true;
            playBtn.setAttribute("aria-busy", "true");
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
            isGenerating = false;
            playBtn.removeAttribute("aria-busy");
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
          isGenerating = false;
          playBtn.removeAttribute("aria-busy");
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

  // Helper: validate LUFS range
  function validateLufs(lufs) {
    return Number.isFinite(lufs) && lufs >= -100 && lufs <= 100;
  }

  // Helper: validate Peak range
  function validatePeak(peak) {
    return Number.isFinite(peak) && peak >= -100 && peak <= 100;
  }

  // Expose helpers for automated tests
  if (typeof window !== "undefined") {
    window.appTest = window.appTest || {};
    window.appTest.montarLista = montarLista;
    window.appTest.montarListaDeFiles = montarListaDeFiles;
  }

  // Handler para o bотão de selecionar pasta

  // Input/Output directory path
  let selectedInputPath = null;
  let selectedOutputPath = null;

  async function selectInputFolder() {
    let api = null;
    try {
      api = getHostApi();
    } catch (err) {
      console.error("Falha ao obter API do host", err);
    }
    if (!api || typeof api.select_input_directory !== "function") {
      showAlert("API Python não disponível. Execute via app.py.");
      await logHostError("Tentativa de uso sem API Python disponível.");
      return;
    }
    try {
      const inputPath = await api.select_input_directory();
      if (!inputPath) {
        showAlert("Seleção de pasta de entrada cancelada.");
        return;
      }

      const fileNames = await api.list_audio_files(inputPath);
      if (!Array.isArray(fileNames)) {
        throw new Error("Falha ao listar arquivos da pasta de entrada.");
      }

      const inputFiles = fileNames.map((name) => ({
        name,
        getFile: async () => {
          const payload = await api.read_audio_file(inputPath, name);
          if (!payload || !payload.ok) {
            throw new Error(
              (payload && payload.error) || `Erro ao ler arquivo ${name}`,
            );
          }
          return base64ToFile(payload.data, name, payload.mimeType);
        },
      }));

      selectedInputPath = inputPath;
      await montarListaDeFiles(inputFiles);

      const converterControls = document.getElementById("converterControls");
      if (converterControls) converterControls.style.display = "";

      const inputPathDisplay = document.getElementById("inputPathDisplay");
      if (inputPathDisplay) inputPathDisplay.textContent = inputPath;

      showAlert("✓ Pasta de entrada selecionada: " + inputPath);
    } catch (err) {
      console.error("Erro na seleção de pasta de entrada:", err);
      await logHostError(
        `Erro na seleção de pasta de entrada: ${err.message || err}`,
      );
      showAlert("Erro: " + (err.message || err));
    }
  }

  async function selectOutputFolder() {
    let api = null;
    try {
      api = getHostApi();
    } catch (err) {
      console.error("Falha ao obter API do host", err);
    }
    if (!api || typeof api.select_output_directory !== "function") {
      showAlert("API Python não disponível. Execute via app.py.");
      await logHostError("Tentativa de uso sem API Python disponível.");
      return;
    }
    try {
      const outputPath = await api.select_output_directory();
      if (!outputPath) {
        showAlert("Seleção de pasta de saída cancelada.");
        return;
      }

      selectedOutputPath = outputPath;

      const outputPathDisplay = document.getElementById("outputPathDisplay");
      if (outputPathDisplay) outputPathDisplay.textContent = outputPath;

      showAlert("✓ Pasta de saída selecionada: " + outputPath);
    } catch (err) {
      console.error("Erro na seleção de pasta de saída:", err);
      await logHostError(
        `Erro na seleção de pasta de saída: ${err.message || err}`,
      );
      showAlert("Erro: " + (err.message || err));
    }
  }

  async function saveBlobToSaida(blob, outName) {
    // Ensure outName has .mp3
    if (!/\.mp3$/i.test(outName)) {
      outName = outName.replace(/\.[^.]+$/, "") + ".mp3";
    }

    console.log("[saveBlobToSaida] Starting save for:", outName);

    // Check if output directory is selected
    if (!selectedOutputPath) {
      throw new Error(
        "Pasta de saída não foi selecionada. Clique no botão 'Saída' para selecionar a pasta de saída primeiro.",
      );
    }

    try {
      const arrayBuffer = await blob.arrayBuffer();
      const base64Data = arrayBufferToBase64(arrayBuffer);
      const api = getHostApi();
      const result = await api.save_output_file(
        selectedOutputPath,
        outName,
        base64Data,
        blob.type || "audio/wav",
      );
      if (!result || !result.ok) {
        throw new Error((result && result.error) || "Falha ao salvar arquivo");
      }

      console.log("[saveBlobToSaida] File saved successfully:", result.path);
      showAlert(`✓ Arquivo salvo em:\n${result.path}`);
    } catch (err) {
      console.error("[saveBlobToSaida] Save failed:", err);
      throw new Error("Falha ao salvar arquivo: " + err.message);
    }
  }

  const inputBtn = document.getElementById("inputBtn");
  if (inputBtn) {
    inputBtn.addEventListener("click", selectInputFolder);
  } else {
    console.error("inputBtn não encontrado no DOM");
  }

  const outputBtn = document.getElementById("outputBtn");
  if (outputBtn) {
    outputBtn.addEventListener("click", selectOutputFolder);
  } else {
    console.error("outputBtn não encontrado no DOM");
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

  // Conversion modal helpers
  function showConversionModal() {
    const modal = document.getElementById("conversionModal");
    const title = document.getElementById("convModalTitle");
    const progress = document.getElementById("convModalProgress");
    const okBtn = document.getElementById("convModalOk");
    if (!modal) return;
    title.textContent = "Convertendo...";
    progress.textContent = "Preparando...";
    okBtn.hidden = true;
    modal.hidden = false;
    modal.focus();
  }

  function updateConversionProgress(done, total, name) {
    const progress = document.getElementById("convModalProgress");
    if (progress)
      progress.textContent = `Convertendo arquivo ${done} de ${total}${name ? ": " + name : ""}...`;
  }

  function showConversionComplete(successCount, total, outputPath) {
    const title = document.getElementById("convModalTitle");
    const progress = document.getElementById("convModalProgress");
    const okBtn = document.getElementById("convModalOk");
    if (!title) return;
    title.textContent = "Conversão concluída";
    progress.textContent =
      `${successCount} de ${total} arquivo(s) convertido(s) com sucesso.` +
      (outputPath ? `\nArquivos salvos em: ${outputPath}` : "");
    okBtn.hidden = false;
    okBtn.focus();
  }

  function hideConversionModal(returnFocusBtn) {
    const modal = document.getElementById("conversionModal");
    if (modal) modal.hidden = true;
    if (returnFocusBtn) returnFocusBtn.focus();
  }

  const applyBatchBtn = document.getElementById("applyBatchValues");
  const convertUsingBatchBtn = document.getElementById("convertUsingBatch");
  const convertUsingIndividualBtn = document.getElementById(
    "convertUsingIndividual",
  );
  const convertUsingBatchLabel =
    convertUsingBatchBtn?.textContent || "Converter Padrão";
  const convertUsingIndividualLabel =
    convertUsingIndividualBtn?.textContent || "Converter em lista";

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
      if (Number.isFinite(batchLufs) && (batchLufs < -100 || batchLufs > 100)) {
        showAlert("LUFS deve estar entre -100 e 100.");
        return;
      }
      if (Number.isFinite(batchPeak) && (batchPeak < -100 || batchPeak > 100)) {
        showAlert("Peak deve estar entre -100 e 100.");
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

  // Somar em Todos button
  const sumBatchBtn = document.getElementById("sumBatchValues");
  if (sumBatchBtn) {
    sumBatchBtn.addEventListener("click", () => {
      const batchLufs = parseNumberInput(
        document.getElementById("batchLufs").value,
      );
      const batchPeak = parseNumberInput(
        document.getElementById("batchPeak").value,
      );

      if (!Number.isFinite(batchLufs) && !Number.isFinite(batchPeak)) {
        showAlert(
          "Insira valores válidos de LUFS ou Peak para somar aos itens.",
        );
        return;
      }

      const items = Array.from(document.querySelectorAll("#lista .item"));
      if (items.length === 0) {
        showAlert("Nenhum item na lista.");
        return;
      }

      items.forEach((item) => {
        const num1 = item.querySelector(".num1");
        const num2 = item.querySelector(".num2");
        const itemLufs = parseNumberInput(num1.value);
        const itemPeak = parseNumberInput(num2.value);

        if (Number.isFinite(batchLufs)) {
          if (Number.isFinite(itemLufs)) {
            num1.value = (itemLufs + batchLufs).toString();
          } else {
            num1.value = batchLufs.toString();
          }
        }

        if (Number.isFinite(batchPeak)) {
          if (Number.isFinite(itemPeak)) {
            num2.value = (itemPeak + batchPeak).toString();
          } else {
            num2.value = batchPeak.toString();
          }
        }
      });

      showAlert("Valores somados aos itens com sucesso.");
    });
  }

  if (convertUsingBatchBtn) {
    convertUsingBatchBtn.addEventListener("click", async () => {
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

      showConversionModal();
      const items = Array.from(document.querySelectorAll("#lista .item"));
      const total = items.length;
      let successCount = 0;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        updateConversionProgress(i + 1, total, item._name);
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
          successCount++;
        } catch (err) {
          console.error("Erro no item batch", err);
        }
      }
      showConversionComplete(successCount, total, selectedOutputPath);
      document.getElementById("convModalOk").addEventListener(
        "click",
        () => {
          hideConversionModal(convertUsingBatchBtn);
        },
        { once: true },
      );
    });
  }

  if (convertUsingIndividualBtn) {
    convertUsingIndividualBtn.addEventListener("click", async () => {
      const items = Array.from(document.querySelectorAll("#lista .item"));
      const validItems = items.filter((div) => {
        const tl = parseNumberInput(div.querySelector(".num1").value);
        const tp = parseNumberInput(div.querySelector(".num2").value);
        return Number.isFinite(tl) || Number.isFinite(tp);
      });
      const total = validItems.length;

      showConversionModal();
      let successCount = 0;
      for (const div of items) {
        const rawLufs = div.querySelector(".num1").value;
        const rawPeak = div.querySelector(".num2").value;
        const targetLufs = parseNumberInput(rawLufs);
        const targetPeak = parseNumberInput(rawPeak);
        const validLufs = Number.isFinite(targetLufs);
        const validPeak = Number.isFinite(targetPeak);
        if (!validLufs && !validPeak) {
          console.warn("Ignorando item com valores inválidos", div._name);
          continue;
        }
        updateConversionProgress(successCount + 1, total, div._name);
        try {
          const getFile = div._getFile;
          if (!getFile) continue;
          const file = await getFile();
          const blob = await window.ajustador.adjustFile(
            file,
            validLufs ? targetLufs : -23,
            validPeak ? targetPeak : -1,
          );
          const blobSafe = await ensureMinDurationBlob(blob, 0.4);
          const outName = `${div._name.replace(/\.[^.]+$/, "")}.mp3`;
          await saveBlobToSaida(blobSafe, outName);
          successCount++;
        } catch (err) {
          console.error("Erro no item individual", err);
        }
      }
      showConversionComplete(successCount, total, selectedOutputPath);
      document.getElementById("convModalOk").addEventListener(
        "click",
        () => {
          hideConversionModal(convertUsingIndividualBtn);
        },
        { once: true },
      );
    });
  }

  // Apenas mostrar instrução inicial para o usuário
  // Não fazer auto-load de arquivo na inicialização
  lista.innerHTML =
    "<p style='text-align: center; margin-top: 20px; color: #ffffff;'>Desenvolvido por Alberto Leandro Lima em Março de 2026. Contato: <a href=´´mailto:umalbertoreal@getMaxListeners.com``>umalbertoreal@gmail.com</a>.</p>";
});
