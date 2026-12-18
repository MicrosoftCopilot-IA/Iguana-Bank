const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const express = require("express");
const jsonServer = require("json-server");
const multer = require("multer");

const app = jsonServer.create();
const imageDirectory = path.join(__dirname, "imagenes");
const imageTypes = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const upload = multer({
  storage: multer.diskStorage({
    destination: imageDirectory,
    filename(_request, file, callback) {
      callback(null, `${crypto.randomBytes(16).toString("hex")}.${imageTypes[file.mimetype]}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(_request, file, callback) {
    if (!imageTypes[file.mimetype]) {
      callback(new Error("La imagen debe ser JPG, PNG o WebP."));
      return;
    }
    callback(null, true);
  },
});

app.use(jsonServer.defaults());
app.use("/imagenes", express.static(imageDirectory));

app.post("/imagenes-usuarios", (request, response) => {
  upload.single("imagen")(request, response, (error) => {
    if (error) {
      const status = error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      response.status(status).json({ error: error.message });
      return;
    }
    if (!request.file) {
      response.status(400).json({ error: "Debes seleccionar una imagen." });
      return;
    }
    response.status(201).json({ imageUrl: `/imagenes/${request.file.filename}` });
  });
});

app.delete("/imagenes-usuarios/:filename", async (request, response, next) => {
  const { filename } = request.params;
  if (!/^[a-f0-9]{32}\.(jpg|png|webp)$/.test(filename)) {
    response.status(400).json({ error: "La imagen solicitada no es válida." });
    return;
  }

  try {
    await fs.unlink(path.join(imageDirectory, filename));
    response.json({ deleted: true });
  } catch (error) {
    if (error.code === "ENOENT") {
      response.status(404).json({ error: "No se encontró la imagen." });
      return;
    }
    next(error);
  }
});

app.use(jsonServer.router(path.join(__dirname, "db.json")));

fs.mkdir(imageDirectory, { recursive: true })
  .then(() => app.listen(3000, () => console.log("API disponible en http://localhost:3000")))
  .catch((error) => {
    console.error("No se pudo preparar la carpeta de imágenes:", error);
    process.exitCode = 1;
  });
