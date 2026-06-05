import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { buildExportFile, buildLeadExportDataset, buildPropertyExportDataset, serializeExcelXml } from "./exports.ts";

describe("exports", () => {
  it("builds a partial lead export from active filters", () => {
    const dataset = buildLeadExportDataset(
      [
        {
          id: 1,
          nombre_completo: "Ana Piso Centro",
          telefono_1: "+34600000001",
          email: "ana@example.com",
          categoria_cliente: "Comprador",
          tipo_inmueble: "Piso",
          rol_detectado: "Lead",
          fuente: "Idealista",
          zona_o_referencia_texto: "Centro",
          origen_importacion: "Excel",
          fecha_importacion: "2026-05-04T10:00:00.000Z",
          needs_review: false
        },
        {
          id: 2,
          nombre_completo: "Luis Chalet Norte",
          telefono_1: "+34600000002",
          categoria_cliente: "Vendedor",
          tipo_inmueble: "Chalet",
          rol_detectado: "Cliente",
          fecha_importacion: "2026-05-03T10:00:00.000Z",
          needs_review: true
        }
      ],
      { categoria: "Comprador" },
      { scope: "partial" }
    );

    const csvFile = buildExportFile(dataset, "csv");
    const excelFile = buildExportFile(dataset, "excel");

    expect(csvFile.filename).toMatch(/^leads-.*\.csv$/);
    expect(String(csvFile.body)).toContain("Nombre completo");
    expect(String(csvFile.body)).toContain("Ana Piso Centro");
    expect(String(csvFile.body)).not.toContain("Luis Chalet Norte");
    expect(excelFile.filename).toMatch(/^leads-.*\.xls$/);
    expect(serializeExcelXml(dataset)).toContain("<Workbook");
    expect(serializeExcelXml(dataset)).toContain("Ana Piso Centro");
  });

  it("builds a complete lead export ignoring partial filters", () => {
    const dataset = buildLeadExportDataset(
      [
        {
          id: 1,
          nombre_completo: "Ana Piso Centro",
          categoria_cliente: "Comprador",
          fecha_importacion: "2026-05-04T10:00:00.000Z"
        },
        {
          id: 2,
          nombre_completo: "Luis Chalet Norte",
          categoria_cliente: "Vendedor",
          fecha_importacion: "2026-05-03T10:00:00.000Z"
        }
      ],
      { categoria: "Comprador", dateFrom: "2026-05-04" },
      { scope: "full" }
    );

    expect(dataset.baseName).toBe("leads-completo");
    expect(dataset.rows).toHaveLength(2);
  });

  it("builds a readable SQLite export for a partial property export by date", () => {
    const dataset = buildPropertyExportDataset(
      [
        {
          id: 7,
          referencia: "EXP-700",
          titulo: "Piso reformado",
          operacion: { value: "Venta" },
          tipo_inmueble: { value: "Piso" },
          estado_publicacion: { value: "Activa" },
          precio: 215000,
          precio_m2: 2500,
          superficie_construida_m2: 86,
          superficie_util_m2: 80,
          habitaciones: 3,
          banos: 2,
          planta: 2,
          direccion: "Calle Mayor, 7",
          barrio: "Centro",
          ciudad: "Salamanca",
          provincia: "Salamanca",
          zona_texto: "Centro",
          ascensor: true,
          garaje: false,
          terraza: true,
          balcon: false,
          patio: false,
          amueblado: true,
          armarios_empotrados: true,
          sync_wordpress: true,
          wordpress_post_id: 321,
          wordpress_url: "https://example.com/propiedad/piso-reformado/",
          last_wordpress_sync: "2026-05-08T10:15:00.000Z",
          wordpress_sync_error: "",
          descripcion: "Lista para entrar a vivir",
          needs_review: false,
          review_reason: ""
        },
        {
          id: 8,
          referencia: "EXP-701",
          titulo: "Piso fuera de rango",
          operacion: { value: "Venta" },
          tipo_inmueble: { value: "Piso" },
          estado_publicacion: { value: "Activa" },
          precio: 180000,
          fecha_actualizacion_portal: "2026-04-01"
        }
      ],
      { dateFrom: "2026-05-01", dateTo: "2026-05-31" },
      { scope: "partial" }
    );

    const sqliteFile = buildExportFile(dataset, "sqlite");
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "crm-export-test-"));
    const filePath = path.join(tempDir, sqliteFile.filename);

    fs.writeFileSync(filePath, sqliteFile.body);

    const db = new DatabaseSync(filePath);

    try {
      const row = db.prepare("SELECT referencia, titulo, precio, ascensor, wordpressSyncStatus FROM propiedades").get();
      expect(row).toEqual({
        referencia: "EXP-700",
        titulo: "Piso reformado",
        precio: 215000,
        ascensor: 1,
        wordpressSyncStatus: "Sincronizada"
      });
      expect(db.prepare("SELECT COUNT(*) as total FROM propiedades").get()).toEqual({ total: 1 });
    } finally {
      db.close();
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
