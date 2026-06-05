import { afterEach, describe, expect, it, vi } from "vitest";
import { buildWordpressPropertyPayload, syncWordpressProperty, uploadWordpressMedia } from "./wordpress.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("uploadWordpressMedia", () => {
  it("uploads image bytes to WordPress media and returns the WordPress URL", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json(
        {
          id: 123,
          source_url: "https://example.com/wp-content/uploads/foto.jpg",
          title: { rendered: "foto.jpg" },
          mime_type: "image/jpeg"
        },
        { status: 201 }
      )
    );

    const media = await uploadWordpressMedia(
      {
        wordpressBaseUrl: "https://example.com",
        wordpressUsername: "admin",
        wordpressAppPassword: "app-password"
      },
      {
        buffer: Buffer.from([1, 2, 3]),
        filename: "foto.jpg",
        mimeType: "image/jpeg"
      }
    );

    expect(media).toEqual({
      id: 123,
      url: "https://example.com/wp-content/uploads/foto.jpg",
      title: "foto.jpg",
      mimeType: "image/jpeg"
    });
    expect(fetch).toHaveBeenCalledWith(
      "https://example.com/wp-json/wp/v2/media",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Content-Type": "image/jpeg",
          "Content-Disposition": 'attachment; filename="foto.jpg"'
        })
      })
    );
  });

  it("uses the non-www WordPress host before falling back to www", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json(
        {
          id: 456,
          source_url: "https://example.com/wp-content/uploads/foto.jpg",
          title: { rendered: "foto.jpg" },
          mime_type: "image/jpeg"
        },
        { status: 201 }
      )
    );

    const media = await uploadWordpressMedia(
      {
        wordpressBaseUrl: "https://www.example.com",
        wordpressUsername: "admin",
        wordpressAppPassword: "app-password"
      },
      {
        buffer: Buffer.from([1, 2, 3]),
        filename: "foto.jpg",
        mimeType: "image/jpeg"
      }
    );

    expect(media.id).toBe(456);
    expect(fetch).toHaveBeenNthCalledWith(1, "https://example.com/wp-json/wp/v2/media", expect.any(Object));
  });

  it("recovers a media upload when WordPress creates the file but nginx returns 405", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("<html><center><h1>405 Not Allowed</h1></center></html>", { status: 405 }))
      .mockResolvedValueOnce(
        Response.json(
          [
            {
              id: 789,
              source_url: "https://example.com/wp-content/uploads/ChatGPT-Image-May-8-2026-11_10_35-AM.png",
              title: { rendered: "ChatGPT Image May 8 2026 11_10_35 AM" },
              mime_type: "image/png"
            }
          ],
          { status: 200 }
        )
      );

    const media = await uploadWordpressMedia(
      {
        wordpressBaseUrl: "https://www.example.com",
        wordpressUsername: "admin",
        wordpressAppPassword: "app-password"
      },
      {
        buffer: Buffer.from([1, 2, 3]),
        filename: "ChatGPT Image May 8, 2026, 11_10_35 AM.png",
        mimeType: "image/png"
      }
    );

    expect(media).toEqual({
      id: 789,
      url: "https://example.com/wp-content/uploads/ChatGPT-Image-May-8-2026-11_10_35-AM.png",
      title: "ChatGPT Image May 8 2026 11_10_35 AM",
      mimeType: "image/png"
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe("buildWordpressPropertyPayload", () => {
  it("maps active properties to published WordPress payloads with ACF fields and featured media", () => {
    const payload = buildWordpressPropertyPayload(
      { wordpressSetFeaturedImage: "true" },
      {
        referencia: "EXP-100",
        titulo: "Piso en Salamanca",
        estado_publicacion: { value: "Activa" },
        descripcion: "Descripcion comercial",
        direccion: "Calle Toro 1",
        barrio: "Centro",
        ciudad: "Salamanca",
        provincia: "Salamanca",
        tipo_transaccion_id: 11,
        precio: 215000,
        superficie_util_m2: 80,
        habitaciones: 3,
        banos: 2,
        amueblado: true,
        ascensor: true,
        garaje: true,
        wordpress_media_ids: "456\n123\n456"
      }
    );

    expect(payload).toEqual({
      title: "Piso en Salamanca",
      status: "publish",
      "tipo-de-transaccion": [11],
      featured_media: 456,
      acf: {
        descripcion: "Descripcion comercial",
        ubicacion: "Calle Toro 1, Centro, Salamanca, Salamanca",
        referencia: "EXP-100",
        precio: 215000,
        superficie_habitable: 80,
        n_habitaciones: 3,
        n_banos: 2,
        amueblado: "Si",
        caracteristicas: expect.arrayContaining(["\u2705 Amueblado", "\u2705 Elevador / Ascensor", "\u2705 Garaje privado"]),
        imagenes: [456, 123]
      }
    });
  });

  it("maps non-active properties to drafts and skips featured media when disabled", () => {
    const payload = buildWordpressPropertyPayload(
      { wordpressSetFeaturedImage: "false" },
      {
        referencia: "EXP-101",
        estado_publicacion: { value: "Borrador" },
        amueblado: false,
        wordpress_media_ids: "789"
      }
    );

    expect(payload.title).toBe("EXP-101");
    expect(payload.status).toBe("draft");
    expect(payload["tipo-de-transaccion"]).toEqual([10]);
    expect(payload.featured_media).toBeUndefined();
    expect(payload.acf.imagenes).toEqual([789]);
    expect(payload.acf.amueblado).toBe("No");
  });
});

describe("syncWordpressProperty", () => {
  it("creates a property in the configured CPT endpoint", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json(
        {
          id: 321,
          link: "https://example.com/propiedad/piso/",
          status: "publish"
        },
        { status: 201 }
      )
    );

    const result = await syncWordpressProperty(
      {
        wordpressBaseUrl: "https://example.com",
        wordpressUsername: "admin",
        wordpressAppPassword: "app-password",
        wordpressPropertiesCptSlug: "propiedad"
      },
      {
        titulo: "Piso en Salamanca",
        estado_publicacion: { value: "Activa" },
        referencia: "EXP-100"
      }
    );

    expect(result).toEqual(
      expect.objectContaining({
        id: 321,
        url: "https://example.com/propiedad/piso/",
        status: "publish"
      })
    );
    expect(fetch).toHaveBeenCalledWith(
      "https://example.com/wp-json/wp/v2/propiedad",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Content-Type": "application/json"
        }),
        body: expect.stringContaining("Piso en Salamanca")
      })
    );
  });

  it("updates an existing WordPress post when wordpress_post_id exists", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json(
        {
          id: 321,
          link: "https://example.com/propiedad/piso-actualizado/",
          status: "draft"
        },
        { status: 200 }
      )
    );

    await syncWordpressProperty(
      {
        wordpressBaseUrl: "https://example.com",
        wordpressUsername: "admin",
        wordpressAppPassword: "app-password",
        wordpressPropertiesCptSlug: "propiedad"
      },
      {
        wordpress_post_id: 321,
        titulo: "Piso actualizado",
        estado_publicacion: { value: "Borrador" },
        referencia: "EXP-100"
      }
    );

    expect(fetch).toHaveBeenCalledWith("https://example.com/wp-json/wp/v2/propiedad/321", expect.objectContaining({ method: "POST" }));
  });
});
