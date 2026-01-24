const http = require("http");
const fs = require("fs");
const path = require("path");
const url = require("url");

const PORT = process.env.PORT || 3000;
const root = __dirname;
const entrada = path.join(root, "entrada");

const mime = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
};

function send404(res) {
  res.statusCode = 404;
  res.end("Not found");
}

function send500(res, err) {
  res.statusCode = 500;
  res.end("Server error");
  console.error(err);
}

const server = http.createServer((req, res) => {
  const parsed = url.parse(req.url);
  const pathname = decodeURIComponent(parsed.pathname);

  if (pathname === "/list") {
    // return json list of audio files in entrada
    fs.readdir(entrada, (err, files) => {
      if (err) return send500(res, err);
      const audios = files.filter((f) => {
        const l = f.toLowerCase();
        return l.endsWith(".mp3") || l.endsWith(".wav");
      });
      audios.sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: "base" }),
      );
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(audios));
    });
    return;
  }

  // serve static files (project root) and allow file access under /entrada and /saida
  let filePath = path.join(root, pathname);

  // if requesting '/', serve ajusteAudios.html
  if (pathname === "/" || pathname === "") {
    filePath = path.join(root, "ajusteAudios.html");
  }

  fs.stat(filePath, (err, stats) => {
    if (err) return send404(res);
    if (stats.isDirectory()) {
      // try index.html
      const index = path.join(filePath, "index.html");
      fs.stat(index, (err2, stats2) => {
        if (!err2 && stats2.isFile()) {
          serveFile(index, res);
        } else {
          send404(res);
        }
      });
    } else if (stats.isFile()) {
      serveFile(filePath, res);
    } else {
      send404(res);
    }
  });
});

function serveFile(absolutePath, res) {
  const ext = path.extname(absolutePath).toLowerCase();
  const type = mime[ext] || "application/octet-stream";
  res.setHeader("Content-Type", type);
  const stream = fs.createReadStream(absolutePath);
  stream.on("error", (err) => send500(res, err));
  stream.pipe(res);
}

server.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
  console.log("Lista disponível em http://localhost:" + PORT + "/list");
});
