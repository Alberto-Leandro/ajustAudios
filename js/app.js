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

  // monta lista a partir de handles (FileSystemFileHandle) ou File objects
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
      const div = document.createElement("div");
      div.className = "item";
      // store getter for later batch operations
      div._getFile = getFile;
      div._name = name;

      div.innerHTML = `
        <span class="nome">${name}</span>
        <input class="num1" type="text" inputmode="decimal" pattern="[-0-9.,]+" placeholder="LUFS">
        <input class="num2" type="text" inputmode="decimal" pattern="[-0-9.,]+" placeholder="Peak (dB)">
        <button class="play">▶️</button>
        <button class="mix">🎚️</button>
      `;

      const playBtn = div.querySelector(".play");
      let audio = null;
      let objectUrl = null;

      playBtn.addEventListener("click", async () => {
        try {
          if (!audio) {
            const file = await getFile();
            objectUrl = URL.createObjectURL(file);
            audio = new Audio(objectUrl);
            audio.addEventListener("ended", () => {
              playBtn.textContent = "▶️";
              if (audio) audio = null;
              if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
                objectUrl = null;
              }
            });
            await audio.play();
            playBtn.textContent = "⏸️";
          } else if (audio.paused) {
            await audio.play();
            playBtn.textContent = "⏸️";
          } else {
            audio.pause();
            playBtn.textContent = "▶️";
          }
        } catch (err) {
          console.error("Erro ao tocar arquivo", err);
        }
      });

      const mixBtn = div.querySelector(".mix");

      // analyze file and prefill inputs
      (async () => {
        try {
          const file = await getFile();
          if (
            window.ajustador &&
            typeof window.ajustador.analyzeFile === "function"
          ) {
            const info = await window.ajustador.analyzeFile(file);
            const n1 = div.querySelector(".num1");
            const n2 = div.querySelector(".num2");
            if (info && typeof info.lufs === "number")
              n1.value = info.lufs.toFixed(2);
            if (info && typeof info.peak === "number")
              n2.value = info.peak.toFixed(2);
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
          const rawLufs = div.querySelector(".num1").value;
          const rawPeak = div.querySelector(".num2").value;
          const targetLufs = parseNumberInput(rawLufs);
          const targetPeak = parseNumberInput(rawPeak);

          const targetLufsValid =
            Number.isFinite(targetLufs) && targetLufs >= -70 && targetLufs <= 0;
          const targetPeakValid =
            Number.isFinite(targetPeak) &&
            targetPeak >= -100 &&
            targetPeak <= 0;

          if (!targetLufsValid && !targetPeakValid) {
            alert(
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

          // save blob to saida inside selectedDirHandle if available, otherwise ask user
          const outBase = name.replace(/\.[^.]+$/, "");
          await saveBlobToSaida(blob, `${outBase}.mp3`);
        } catch (err) {
          console.error("Erro ao ajustar arquivo", err);
          alert("Erro ao ajustar: " + (err && err.message ? err.message : err));
        } finally {
          mixBtn.disabled = false;
          mixBtn.textContent = "🎚️";
        }
      });

      lista.appendChild(div);
    });
  }

  // Helper: parse numeric inputs allowing comma or dot; returns number or NaN
  function parseNumberInput(str) {
    if (str === undefined || str === null) return NaN;
    const s = String(str).trim().replace(",", ".");
    if (!/^-?\d+(?:\.\d+)?$/.test(s)) return NaN;
    return parseFloat(s);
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

        if (
          !Number.isFinite(targetLufs) ||
          targetLufs < -70 ||
          targetLufs > 0
        ) {
          alert("LUFS alvo inválido. Informe valor entre -70 e 0 (ex: -23,5).");
          throw new Error("LUFS alvo inválido");
        }
        if (
          !Number.isFinite(targetPeak) ||
          targetPeak < -100 ||
          targetPeak > 0
        ) {
          alert("Peak alvo inválido. Informe valor entre -100 e 0 (ex: -1).");
          throw new Error("Peak alvo inválido");
        }

        const items = Array.from(document.querySelectorAll("#lista .item"));
        for (const div of items) {
          try {
            const getFile = div._getFile;
            if (!getFile) continue;
            const file = await getFile();
            const blob = await window.ajustador.adjustFile(
              file,
              targetLufs,
              targetPeak,
            );
            const outName = `${div._name.replace(/\.[^.]+$/, "")}.mp3`;
            await saveBlobToSaida(blob, outName);
          } catch (err) {
            console.error("Erro no item batch", err);
          }
        }
        alert("Conversão em lote finalizada. Confira a pasta saida.");
      } catch (err) {
        console.error(err);
        alert("Erro na conversão em lote: " + (err.message || err));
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
        alert("Insira LUFS ou Peak válidos para aplicar a todos.");
        return;
      }
      const items = Array.from(document.querySelectorAll("#lista .item"));
      for (const div of items) {
        if (Number.isFinite(batchLufs))
          div.querySelector(".num1").value = batchLufs.toString();
        if (Number.isFinite(batchPeak))
          div.querySelector(".num2").value = batchPeak.toString();
      }
      alert("Valores aplicados a todos os itens.");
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
        if (!Number.isFinite(batchLufs) || batchLufs < -70 || batchLufs > 0) {
          alert("LUFS alvo inválido. Informe valor entre -70 e 0.");
          return;
        }
        if (!Number.isFinite(batchPeak) || batchPeak < -100 || batchPeak > 0) {
          alert("Peak alvo inválido. Informe valor entre -100 e 0.");
          return;
        }

        const ok = await ensureOutputDirForRun();
        if (!ok) {
          alert("Pasta de saída é necessária para salvar os arquivos.");
          return;
        }

        const items = Array.from(document.querySelectorAll("#lista .item"));
        for (const div of items) {
          try {
            const getFile = div._getFile;
            if (!getFile) continue;
            const file = await getFile();
            const blob = await window.ajustador.adjustFile(
              file,
              batchLufs,
              batchPeak,
            );
            const outName = `${div._name.replace(/\.[^.]+$/, "")}.mp3`;
            await saveBlobToSaida(blob, outName);
          } catch (err) {
            console.error("Erro no item batch", err);
          }
        }
        alert("Conversão em lote (valor único) finalizada.");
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
          alert("Pasta de saída é necessária para salvar os arquivos.");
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
            const validLufs =
              Number.isFinite(targetLufs) &&
              targetLufs >= -70 &&
              targetLufs <= 0;
            const validPeak =
              Number.isFinite(targetPeak) &&
              targetPeak >= -100 &&
              targetPeak <= 0;
            if (!validLufs && !validPeak) {
              console.warn("Ignorando item com valores inválidos", div._name);
              continue;
            }

            const file = await getFile();
            const blob = await window.ajustador.adjustFile(
              file,
              validLufs ? targetLufs : -23,
              validPeak ? targetPeak : -1,
            );
            const outName = `${div._name.replace(/\.[^.]+$/, "")}.mp3`;
            await saveBlobToSaida(blob, outName);
          } catch (err) {
            console.error("Erro no item individual", err);
          }
        }
        alert("Conversão em lote (valores individuais) finalizada.");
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
      const entradaPath = path.join(root, "entrada");

      if (fs.existsSync(entradaPath)) {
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
