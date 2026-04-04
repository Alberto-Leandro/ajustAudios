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
    const appJs = fs.readFileSync(
      path.resolve(__dirname, "../js/app.js"),
      "utf8",
    );

    // eslint-disable-next-line no-eval
    eval(appJs);
    document.dispatchEvent(new Event("DOMContentLoaded"));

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
