import { describe, expect, it } from "vitest";
import { buildPropertiesSummary, getFilteredProperties, mapProperty } from "./properties.ts";

const rows = [
  {
    id: 1,
    referencia: "11432",
    titulo: "Piso en venta",
    operacion: { value: "Venta" },
    tipo_inmueble: { value: "Piso" },
    estado_publicacion: { value: "Activa" },
    precio: 215000,
    superficie_construida_m2: 95,
    direccion: "Plaza Diego Hurtado de Mendoza",
    ciudad: "Salamanca",
    ascensor: true,
    garaje: true
  },
  {
    id: 2,
    referencia: "EXP12036/8930",
    titulo: "Terreno en venta",
    operacion: { value: "Venta" },
    tipo_inmueble: { value: "Terreno" },
    estado_publicacion: { value: "Activa" },
    precio: 146900,
    superficie_construida_m2: 728,
    direccion: "Calle Pluton, 38",
    ciudad: "Carbajosa de la Sagrada",
    caracteristicas_destacadas: "Suelo urbano consolidado"
  }
];

describe("properties aggregation", () => {
  it("builds property KPIs", () => {
    expect(buildPropertiesSummary(rows)).toEqual({
      kpis: {
        total: 2,
        activas: 2,
        venta: 2,
        precioMedio: 180950
      }
    });
  });

  it("filters properties by type and feature", () => {
    expect(getFilteredProperties(rows, { tipoInmueble: "Piso", mustHave: "ascensor" }, 50)).toEqual([
      expect.objectContaining({
        referencia: "11432",
        tipoInmueble: "Piso",
        ascensor: true
      })
    ]);
  });

  it("maps wordpress sync states for dashboard rendering", () => {
    expect(
      mapProperty({
        id: 9,
        titulo: "Piso sin publicar",
        sync_wordpress: false
      }).wordpressSyncStatus
    ).toBe("No sincronizada");

    expect(
      mapProperty({
        id: 10,
        titulo: "Piso pendiente",
        sync_wordpress: true
      }).wordpressSyncStatus
    ).toBe("Pendiente");

    expect(
      mapProperty({
        id: 11,
        titulo: "Piso sincronizado",
        sync_wordpress: true,
        last_wordpress_sync: "2026-05-08T10:15:00.000Z"
      }).wordpressSyncStatus
    ).toBe("Sincronizada");

    expect(
      mapProperty({
        id: 12,
        titulo: "Piso con error",
        sync_wordpress: true,
        wordpress_sync_error: "ACF field missing"
      }).wordpressSyncStatus
    ).toBe("Error");
  });
});
