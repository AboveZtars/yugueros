import { describe, expect, it } from "vitest";
import { buildSummary, getRecentContacts, normalizeCategory } from "./dashboard.ts";

const rows = [
  {
    id: 1,
    nombre_completo: "Ana Piso Centro",
    telefono_1: "+34600000001",
    categoria_cliente: "Comprador",
    fuente: "Archivo 1",
    origen_importacion: "Excel",
    needs_review: false,
    fecha_importacion: "2026-05-04T10:00:00.000Z"
  },
  {
    id: 2,
    nombre_origen_excel: "Luis Alquiler",
    telefono_1: "+34600000002",
    categoria_cliente: { value: "Alquiler" },
    needs_review: true,
    fecha_importacion: "2026-05-05T10:00:00.000Z"
  },
  {
    id: 3,
    nombre_completo: "Marta Local",
    categoria_cliente: "Vendedor",
    fecha_importacion: "2026-05-03T10:00:00.000Z"
  }
];

describe("dashboard aggregation", () => {
  it("normalizes known and unknown categories", () => {
    expect(normalizeCategory("Comprador")).toBe("Comprador");
    expect(normalizeCategory({ value: "Alquiler" })).toBe("Alquiler");
    expect(normalizeCategory("")).toBe("Desconocido");
    expect(normalizeCategory("Cliente")).toBe("Desconocido");
  });

  it("builds KPI totals and chart data", () => {
    const summary = buildSummary(rows);

    expect(summary.kpis).toEqual({
      total: 3,
      compradores: 1,
      alquiler: 1,
      vendedores: 1,
      otros: 0
    });
    expect(summary.categoryDistribution).toEqual([
      { name: "Compradores", value: 1 },
      { name: "Alquiler", value: 1 },
      { name: "Vendedores", value: 1 }
    ]);
  });

  it("returns recent contacts ordered by import date", () => {
    expect(getRecentContacts(rows, 2)).toEqual([
      {
        id: 2,
        nombreCompleto: "Luis Alquiler",
        telefono: "+34600000002",
        email: "",
        categoria: "Alquiler",
        tipoInmueble: "Sin tipo",
        rolDetectado: "",
        fuente: "",
        zona: "",
        notas: "",
        origenImportacion: "",
        fechaImportacion: "2026-05-05T10:00:00.000Z",
        needsReview: true
      },
      {
        id: 1,
        nombreCompleto: "Ana Piso Centro",
        telefono: "+34600000001",
        email: "",
        categoria: "Comprador",
        tipoInmueble: "Sin tipo",
        rolDetectado: "",
        fuente: "Archivo 1",
        zona: "",
        notas: "",
        origenImportacion: "Excel",
        fechaImportacion: "2026-05-04T10:00:00.000Z",
        needsReview: false
      }
    ]);
  });
});
