import fs from "node:fs/promises";
import path from "node:path";
import { getConfig } from "../frontend/server/config.ts";
import { getPropiedadRow, patchPropiedadRow, updatePropiedadWordpressMetadata } from "../frontend/server/sqlite.ts";
import { syncWordpressProperty, uploadWordpressMedia } from "../frontend/server/wordpress.ts";

const config = getConfig();
const root = "C:\\Users\\Rafael\\Documents\\ESYDE\\Practicas";

const imageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"]);
const mimeTypes = new Map([
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".webp", "image/webp"],
  [".gif", "image/gif"],
  [".avif", "image/avif"]
]);

const jobs = [
  {
    rowId: 12,
    label: "Edificio hotelero Avenida las Termas",
    folders: ["Baños de montemayor"]
  },
  {
    rowId: 13,
    label: "Edificio Calle Sotelo Zamora",
    folders: ["EDIFzamora"]
  },
  {
    rowId: 14,
    label: "Chalet Calzada Vieja",
    folders: ["CHALET CALZADA"]
  },
  {
    rowId: 15,
    label: "Casa Calle Larga Buenamadre",
    folders: ["Idealista-buenamadre-callelarga"]
  },
  {
    rowId: 2,
    label: "Terreno Calle Pluton Carbajosa",
    folders: ["parcela-albahonda-carbajosadelasagrada", "Terreno carbajosa de la sagrada"]
  }
];

function naturalSort(a, b) {
  return a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });
}

function existingIds(row) {
  return String(row.wordpress_media_ids || "")
    .split(/[\s,;]+/)
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value > 0);
}

async function listImages(folderName) {
  const folderPath = path.join(root, folderName);
  const entries = await fs.readdir(folderPath, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && imageExtensions.has(path.extname(entry.name).toLowerCase()))
    .map((entry) => path.join(folderPath, entry.name))
    .sort(naturalSort);

  return files;
}

async function uploadImage(filePath, property) {
  const extension = path.extname(filePath).toLowerCase();
  const buffer = await fs.readFile(filePath);
  const filename = `${property.referencia || property.id}-${path.basename(filePath)}`;

  return uploadWordpressMedia(config, {
    buffer,
    filename,
    mimeType: mimeTypes.get(extension) || "application/octet-stream"
  });
}

for (const job of jobs) {
  const row = await getPropiedadRow(config, job.rowId);

  if (existingIds(row).length > 0) {
    console.log(JSON.stringify({
      action: "skip",
      rowId: job.rowId,
      label: job.label,
      reason: "La propiedad ya tiene wordpress_media_ids en SQLite.",
      existingMediaCount: existingIds(row).length
    }));
    continue;
  }

  const filesByFolder = await Promise.all(job.folders.map(listImages));
  const files = filesByFolder.flat();
  const media = [];

  for (const [index, filePath] of files.entries()) {
    const uploaded = await uploadImage(filePath, row);
    media.push(uploaded);
    console.log(JSON.stringify({
      action: "uploaded",
      rowId: job.rowId,
      label: job.label,
      index: index + 1,
      total: files.length,
      mediaId: uploaded.id,
      file: path.basename(filePath)
    }));
  }

  const wordpressMediaIds = media.map((item) => item.id).join("\n");
  const imageUrls = media.map((item) => item.url).filter(Boolean).join("\n");
  const patchedRow = await patchPropiedadRow(config, job.rowId, {
    wordpress_media_ids: wordpressMediaIds,
    imagenes_urls: imageUrls,
    multimedia_fotos_count: files.length,
    sync_wordpress: true
  });

  const wordpressResult = await syncWordpressProperty(config, patchedRow);
  await updatePropiedadWordpressMetadata(config, job.rowId, {
    wordpressPostId: wordpressResult.id,
    wordpressUrl: wordpressResult.url,
    lastWordpressSync: new Date().toISOString(),
    wordpressSyncError: ""
  });

  console.log(JSON.stringify({
    action: "synced",
    rowId: job.rowId,
    label: job.label,
    imageCount: files.length,
    wordpressPostId: wordpressResult.id,
    wordpressUrl: wordpressResult.url
  }));
}
