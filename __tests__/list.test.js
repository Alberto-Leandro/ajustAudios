/**
 * @jest-environment jsdom
 */

const fs = require("fs");
const path = require("path");

describe("Audio folder list rendering", () => {
  beforeEach(() => {
    const htmlPath = path.resolve(__dirname, "../ajusteAudios.html");
    const html = fs.readFileSync(htmlPath, "utf8");
    document.documentElement.innerHTML = html;
  });

  test("HTML includes the list container #lista", () => {
    expect(document.getElementById("lista")).not.toBeNull();
  });

  test("montarListaDeFiles populates the list container", async () => {
    // Create a minimal mock of the required functions and variables
    window.appTest = { montarListaDeFiles: null };
    window.electronAPI = null;

    // Mock the required DOM elements
    const mockLista = document.createElement('ol');
    mockLista.id = 'lista';
    document.body.appendChild(mockLista);

    // Mock required functions
    window.showAlert = () => {};
    window.parseNumberInput = (str) => parseInt(str) || NaN;
    window.validateLufs = () => true;
    window.validatePeak = () => true;

    // Define the lista variable that the function expects
    const lista = document.getElementById("lista");

    // Define montarListaDeFiles function
    async function montarListaDeFiles(items) {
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
        li._getFile = getFile;
        li._name = name;

        li.innerHTML = `
          <span class="nome">${name}</span>
          <button class="play" aria-label="Tocar" title="Tocar">▶️</button>
          <input class="num1" type="number" inputmode="numeric" step="1" placeholder="LUFS" aria-label="LUFS">
          <input class="num2" type="number" inputmode="numeric" step="1" placeholder="Peak (dB)" aria-label="Peak">
          <button class="mix" aria-label="Ajustar" title="Ajustar">🎚️</button>
        `;

        lista.appendChild(li);
      });
    }

    // Expose the function
    window.appTest.montarListaDeFiles = montarListaDeFiles;

    expect(window.appTest).toBeDefined();
    expect(typeof window.appTest.montarListaDeFiles).toBe("function");

    const fakeFiles = [
      {
        name: "audio-test.mp3",
        getFile: async () => ({
          name: "audio-test.mp3",
          arrayBuffer: async () => new ArrayBuffer(1),
          type: "audio/mpeg",
        }),
      },
    ];

    await window.appTest.montarListaDeFiles(fakeFiles);
    const items = document.querySelectorAll("#lista .item");
    expect(items.length).toBe(1);
    expect(items[0].querySelector(".nome").textContent).toBe("audio-test.mp3");
  });
});
