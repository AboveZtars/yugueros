import { describe, expect, it, vi } from "vitest";
import {
  buildIdealistaPropertyInput,
  fetchIdealistaAgentListings,
  findExistingIdealistaRow,
  findWordpressProperty,
  parseIdealistaAgentListings,
  syncIdealistaAgentProperties
} from "./idealistaAgentSync.ts";

const sampleListing = {
  adId: "110000001",
  referencia: "IDEALISTA-110000001",
  title: "Chalet adosado en Calle Eras, 20, Villares de la Reina",
  urlPublica: "https://www.idealista.com/inmueble/110000001/",
  price: 250000,
  surfaceM2: 220,
  rooms: 4,
  bathrooms: 3,
  garage: true,
  photoCount: 26,
  description: "Se vende chalet amplio a cinco minutos de Salamanca."
};

function buildDeps(overrides = {}) {
  return {
    fetchIdealistaAgentListings: vi.fn().mockResolvedValue([sampleListing]),
    fetchPropiedadesRows: vi.fn().mockResolvedValue([]),
    createPropertyWithWordpressSync: vi.fn().mockResolvedValue({ id: 10 }),
    createPropiedadRow: vi.fn().mockResolvedValue({ id: 11 }),
    syncWordpressProperty: vi.fn().mockResolvedValue({ id: 123, url: "https://example.com/propiedad/chalet/" }),
    updatePropiedadWordpressMetadata: vi.fn().mockResolvedValue({ id: 10 }),
    findWordpressProperty: vi.fn().mockResolvedValue(null),
    ...overrides
  };
}

describe("Idealista agent parser", () => {
  it("extracts listing data from public Idealista cards", () => {
    const html = `
      <article class="item">
        <div class="item-multimedia">1/26</div>
        <a class="item-link" href="/inmueble/110000001/" title="Chalet adosado en Calle Eras, 20, Villares de la Reina">
          Chalet adosado en Calle Eras, 20, Villares de la Reina
        </a>
        <span class="item-price h2-simulated">250.000\u20ac</span>
        <span class="item-detail">Garaje incluido</span>
        <span class="item-detail">4 hab.</span>
        <span class="item-detail">220 m\u00b2</span>
        <span class="item-detail">3 ba\u00f1os</span>
        <p class="ellipsis">Se vende chalet amplio a cinco minutos de Salamanca.</p>
      </article>
    `;

    expect(parseIdealistaAgentListings(html, "https://www.idealista.com/pro/agente/")).toEqual([
      expect.objectContaining(sampleListing)
    ]);
  });

  it("normalizes relative property URLs to public Idealista property URLs", () => {
    const html = `
      <article class="item">
        <a href="inmueble/110000001/" title="Chalet adosado en Calle Eras, 20, Villares de la Reina">Chalet</a>
        <span>250.000\u20ac</span>
      </article>
    `;

    expect(parseIdealistaAgentListings(html, "https://www.idealista.com/pro/agente/venta-viviendas/")[0].urlPublica).toBe(
      "https://www.idealista.com/inmueble/110000001/"
    );
  });

  it("fetches the agent base URL and default category URLs", async () => {
    const requestedUrls = [];
    const fetchImpl = vi.fn().mockImplementation((url) => {
      requestedUrls.push(String(url));
      const html = String(url).includes("venta-edificios")
        ? `<a href="/inmueble/110163183/" title="Edificio en Calle Sotelo, 1, La Lana, Zamora">Edificio</a><span>749.900\u20ac</span>`
        : "";

      return Promise.resolve(new Response(html, { status: 200, headers: { "Content-Type": "text/html" } }));
    });

    const listings = await fetchIdealistaAgentListings({
      agentUrl: "https://www.idealista.com/pro/agente/",
      maxPages: 1,
      fetchImpl
    });

    expect(requestedUrls).toContain("https://www.idealista.com/pro/agente/");
    expect(requestedUrls).toContain("https://www.idealista.com/pro/agente/venta-edificios/");
    expect(requestedUrls).toContain("https://www.idealista.com/pro/agente/venta-terrenos/");
    expect(listings).toEqual([
      expect.objectContaining({
        adId: "110163183",
        urlPublica: "https://www.idealista.com/inmueble/110163183/"
      })
    ]);
  });

  it("builds a SQLite-compatible property input marked for review", () => {
    const input = buildIdealistaPropertyInput(sampleListing, {
      fallbackCity: "Salamanca",
      fallbackProvince: "Salamanca"
    });

    expect(input).toMatchObject({
      referencia: "IDEALISTA-110000001",
      tipoInmueble: "Chalet",
      operacion: "Venta",
      precio: 250000,
      superficieConstruidaM2: 220,
      habitaciones: 4,
      banos: 3,
      direccion: "Calle Eras, 20",
      ciudad: "Villares de la Reina",
      provincia: "Salamanca",
      needsReview: true
    });
  });
});

describe("Idealista row matching", () => {
  it("matches existing SQLite rows by Idealista URL or reference", () => {
    const property = buildIdealistaPropertyInput(sampleListing);
    const row = findExistingIdealistaRow(
      [
        {
          id: 7,
          referencia: "EXP11762",
          url_publica: "https://www.idealista.com/inmueble/110000001/"
        }
      ],
      property
    );

    expect(row?.id).toBe(7);
  });

  it("does not match existing SQLite rows by title and city alone", () => {
    const property = buildIdealistaPropertyInput(sampleListing);
    const row = findExistingIdealistaRow(
      [
        {
          id: 8,
          referencia: "EXP11762",
          titulo: sampleListing.title,
          ciudad: "Villares de la Reina",
          direccion: "Calle Eras, 20"
        }
      ],
      property
    );

    expect(row).toBeUndefined();
  });
});

describe("WordPress property lookup", () => {
  it("does not match WordPress posts by fuzzy title without an exact Idealista reference", async () => {
    const fetchImpl = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify([
            {
              id: 99,
              link: "https://example.com/propiedad/chalet-villares/",
              title: { rendered: "Chalet adosado en Calle Eras" },
              acf: { referencia: "EXP11762" }
            }
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    const result = await findWordpressProperty(
      {
        wordpressBaseUrl: "https://example.com",
        wordpressUsername: "admin",
        wordpressAppPassword: "secret",
        wordpressPropertiesCptSlug: "propiedad"
      },
      {
        property: buildIdealistaPropertyInput(sampleListing),
        fetchImpl
      }
    );

    expect(result).toBeNull();
  });

  it("matches WordPress posts by exact Idealista reference", async () => {
    const fetchImpl = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify([
            {
              id: 99,
              link: "https://example.com/propiedad/chalet-villares/",
              title: { rendered: "Chalet adosado en Calle Eras" },
              acf: { referencia: "IDEALISTA-110000001" }
            }
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    await expect(
      findWordpressProperty(
        {
          wordpressBaseUrl: "https://example.com",
          wordpressUsername: "admin",
          wordpressAppPassword: "secret",
          wordpressPropertiesCptSlug: "propiedad"
        },
        {
          property: buildIdealistaPropertyInput(sampleListing),
          fetchImpl
        }
      )
    ).resolves.toMatchObject({
      exists: true,
      id: 99,
      source: "wordpress_search"
    });
  });
});

describe("Idealista sync flow", () => {
  it("ignores properties already present in SQLite and WordPress", async () => {
    const deps = buildDeps({
      fetchPropiedadesRows: vi.fn().mockResolvedValue([
        {
          id: 20,
          referencia: "IDEALISTA-110000001",
          titulo: sampleListing.title,
          ciudad: "Villares de la Reina",
          wordpress_post_id: 99
        }
      ]),
      findWordpressProperty: vi.fn().mockResolvedValue({
        exists: true,
        id: 99,
        url: "https://example.com/propiedad/chalet/"
      })
    });

    const summary = await syncIdealistaAgentProperties({}, {}, deps);

    expect(summary.counts).toEqual({ ignored: 1 });
    expect(deps.createPropertyWithWordpressSync).not.toHaveBeenCalled();
    expect(deps.syncWordpressProperty).not.toHaveBeenCalled();
  });

  it("publishes to WordPress when the property exists only in SQLite", async () => {
    const deps = buildDeps({
      fetchPropiedadesRows: vi.fn().mockResolvedValue([
        {
          id: 21,
          referencia: "IDEALISTA-110000001",
          titulo: sampleListing.title,
          ciudad: "Villares de la Reina",
          wordpress_media_ids: "7\n8"
        }
      ])
    });

    const summary = await syncIdealistaAgentProperties({}, {}, deps);

    expect(summary.counts).toEqual({ synced_wordpress: 1 });
    expect(deps.syncWordpressProperty).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        id: 21,
        precio: 250000,
        superficie_construida_m2: 220,
        url_publica: "https://www.idealista.com/inmueble/110000001/",
        wordpress_media_ids: "7\n8",
        wordpress_post_id: null
      })
    );
    expect(deps.updatePropiedadWordpressMetadata).toHaveBeenCalledWith(
      {},
      21,
      expect.objectContaining({
        wordpressPostId: 123,
        wordpressSyncError: ""
      })
    );
  });

  it("creates SQLite and links metadata when WordPress already has the property", async () => {
    const deps = buildDeps({
      findWordpressProperty: vi.fn().mockResolvedValue({
        exists: true,
        id: 444,
        url: "https://example.com/propiedad/chalet/"
      })
    });

    const summary = await syncIdealistaAgentProperties({}, {}, deps);

    expect(summary.counts).toEqual({ created_sqlite_linked_wordpress: 1 });
    expect(deps.createPropiedadRow).toHaveBeenCalledWith({}, expect.objectContaining({ referencia: "IDEALISTA-110000001" }));
    expect(deps.createPropertyWithWordpressSync).not.toHaveBeenCalled();
    expect(deps.updatePropiedadWordpressMetadata).toHaveBeenCalledWith(
      {},
      11,
      expect.objectContaining({
        wordpressPostId: 444,
        wordpressUrl: "https://example.com/propiedad/chalet/"
      })
    );
  });
});
