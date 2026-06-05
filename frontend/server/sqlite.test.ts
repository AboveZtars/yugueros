import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildPropertyPayload, createClienteRow, updateClienteRow } from "./sqlite.ts";

const fields = [
  {
    name: "operacion",
    select_options: [{ id: 1, value: "Venta" }]
  },
  {
    name: "tipo_transaccion_id"
  },
  {
    name: "tipo_transaccion_nombre"
  },
  {
    name: "tipo_transaccion_slug"
  },
  {
    name: "tipo_inmueble",
    select_options: [{ id: 2, value: "Piso" }]
  },
  {
    name: "estado_publicacion",
    select_options: [{ id: 3, value: "Activa" }]
  },
  {
    name: "estado_vivienda",
    select_options: [{ id: 4, value: "Desconocido" }]
  },
  {
    name: "calefaccion_tipo",
    select_options: [{ id: 5, value: "Desconocido" }]
  },
  {
    name: "calefaccion_combustible",
    select_options: [{ id: 6, value: "Desconocido" }]
  },
  {
    name: "certificado_energetico_estado",
    select_options: [{ id: 7, value: "Desconocido" }]
  },
  {
    name: "wordpress_media_ids"
  }
];

describe("buildPropertyPayload", () => {
  it("always enables wordpress sync for properties saved from the dashboard", () => {
    const payload = buildPropertyPayload(
      {
        referencia: "EXP-100",
        titulo: "Piso en Salamanca",
        tipoTransaccionId: "11",
        tipoInmueble: "Piso",
        estadoPublicacion: "Activa",
        precio: 215000,
        superficieConstruidaM2: 100,
        ciudad: "Salamanca",
        imagenesUrls: "https://example.com/foto-1.jpg\nhttps://example.com/foto-2.jpg",
        wordpressMediaIds: "123\n456",
        syncWordpress: false
      },
      fields
    );

    expect(payload.sync_wordpress).toBe(true);
    expect(payload.operacion).toBe("Alquiler");
    expect(payload.tipo_transaccion_id).toBe(11);
    expect(payload.tipo_transaccion_nombre).toBe("En Alquiler");
    expect(payload.tipo_transaccion_slug).toBe("en-alquiler");
    expect(payload.imagenes_urls).toBe("https://example.com/foto-1.jpg\nhttps://example.com/foto-2.jpg");
    expect(payload.wordpress_media_ids).toBe("123\n456");
    expect(payload.precio_m2).toBe(2150);
  });
});

describe("SQLite lead updates", () => {
  it("updates an existing contact without changing its dedupe hash", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "crm-leads-"));
    const config = {
      frontendRoot: path.resolve("."),
      sqliteDbPath: path.join(tmpDir, "crm.sqlite")
    };

    const created = await createClienteRow(config, {
      nombreCompleto: "Ana Piso Centro",
      telefono: "+34600000001",
      email: "ana@example.com",
      categoria: "Comprador"
    });
    const updated = await updateClienteRow(config, created.id, {
      nombreCompleto: "Ana Piso Centro Editada",
      telefono: "+34600000002",
      categoria: "Vendedor"
    });

    expect(updated).toEqual(
      expect.objectContaining({
        id: created.id,
        nombre_completo: "Ana Piso Centro Editada",
        telefono_1: "+34600000002",
        email: "ana@example.com",
        categoria_cliente: "Vendedor",
        hash_dedupe: created.hash_dedupe
      })
    );
  });
});
