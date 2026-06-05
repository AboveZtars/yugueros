import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Dashboard from "./Dashboard.jsx";

vi.mock("../components/charts/CategoryPieChart.jsx", () => ({
  default: ({ data }) => <div>Chart: {data.length}</div>
}));

function fillRequiredPropertyFields({ referencia = "EXP-TEST", titulo = "Piso con fotos", precio = "215000", ciudad = "Salamanca" } = {}) {
  fireEvent.change(screen.getByLabelText("Referencia *"), { target: { value: referencia } });
  fireEvent.change(screen.getByLabelText("Titulo *"), { target: { value: titulo } });
  fireEvent.change(screen.getByLabelText("Precio *"), { target: { value: precio } });
  fireEvent.change(screen.getByLabelText("Ciudad *"), { target: { value: ciudad } });
}

async function openCreatePropertyModal() {
  render(<Dashboard />);

  fireEvent.click(screen.getByRole("button", { name: "Propiedades" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Anadir propiedad" })).toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: "Anadir propiedad" }));

  await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Dashboard", () => {
  it("renders KPI values and recent contacts", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((url) => {
      if (String(url).includes("/summary")) {
        return Promise.resolve(
          Response.json({
            kpis: {
              total: 1020,
              compradores: 409,
              alquiler: 120,
              vendedores: 116,
              otros: 55
            },
            categoryDistribution: [{ name: "Compradores", value: 409 }]
          })
        );
      }

      return Promise.resolve(
        Response.json([
          {
            id: 1,
            nombreCompleto: "Ana Piso Centro",
            telefono: "+34600000001",
            categoria: "Comprador",
            fuente: "Archivo 1",
            origenImportacion: "Excel",
            fechaImportacion: "2026-05-04T10:00:00.000Z",
            needsReview: false
          }
        ])
      );
    });

    render(<Dashboard />);

    await waitFor(() => expect(screen.getByText("1020")).toBeInTheDocument());
    expect(screen.getByText("Ana Piso Centro")).toBeInTheDocument();
    expect(screen.getByText("+34600000001")).toBeInTheDocument();
  });

  it("shows an error state when the API fails", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(() => Promise.resolve(Response.json({ error: "Missing token" }, { status: 500 })));

    render(<Dashboard />);

    await waitFor(() => expect(screen.getByText("No se pudieron cargar los datos.")).toBeInTheDocument());
    expect(screen.getByText(/Missing token/)).toBeInTheDocument();
  });

  it("deletes a contact after confirmation and reloads the lead list", async () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal("confirm", confirm);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation((url, options = {}) => {
      const requestUrl = String(url);

      if (requestUrl.includes("/api/leads/1") && options.method === "DELETE") {
        return Promise.resolve(Response.json({ deleted: true }));
      }

      if (requestUrl.includes("/summary")) {
        return Promise.resolve(
          Response.json({
            kpis: {
              total: requestUrl.includes("/api/dashboard/summary") && fetchMock.mock.calls.length > 3 ? 0 : 1,
              compradores: 0,
              alquiler: 0,
              vendedores: 0,
              otros: 0
            },
            categoryDistribution: []
          })
        );
      }

      if (requestUrl.includes("/api/google/people/status")) {
        return Promise.resolve(Response.json({ configured: false, connected: false, lastSyncAt: "" }));
      }

      if (requestUrl.includes("/api/leads")) {
        const deleted = fetchMock.mock.calls.some(([calledUrl, calledOptions]) => String(calledUrl).includes("/api/leads/1") && calledOptions?.method === "DELETE");
        return Promise.resolve(
          Response.json(
            deleted
              ? []
              : [
                  {
                    id: 1,
                    nombreCompleto: "Ana Piso Centro",
                    telefono: "+34600000001",
                    categoria: "Comprador",
                    fuente: "Archivo 1",
                    origenImportacion: "Excel",
                    fechaImportacion: "2026-05-04T10:00:00.000Z",
                    needsReview: false
                  }
                ]
          )
        );
      }

      return Promise.resolve(Response.json([]));
    });

    render(<Dashboard />);

    await waitFor(() => expect(screen.getByText("Ana Piso Centro")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Eliminar Ana Piso Centro" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/leads/1", { method: "DELETE" }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Eliminar Ana Piso Centro?"));
    await waitFor(() => expect(screen.getByText("Contacto eliminado correctamente.")).toBeInTheDocument());
    expect(screen.getByText("No hay contactos recientes.")).toBeInTheDocument();
  });

  it("edits a contact from the results table", async () => {
    let patchBody = null;
    vi.spyOn(globalThis, "fetch").mockImplementation((url, options = {}) => {
      const requestUrl = String(url);

      if (requestUrl.includes("/api/leads/1") && options.method === "PATCH") {
        patchBody = JSON.parse(options.body);
        return Promise.resolve(Response.json({ id: 1 }));
      }

      if (requestUrl.includes("/summary")) {
        return Promise.resolve(
          Response.json({
            kpis: { total: 1, compradores: 1, alquiler: 0, vendedores: 0, otros: 0 },
            categoryDistribution: [{ name: "Compradores", value: 1 }]
          })
        );
      }

      if (requestUrl.includes("/api/google/people/status")) {
        return Promise.resolve(Response.json({ configured: false, connected: false, lastSyncAt: "" }));
      }

      return Promise.resolve(
        Response.json([
          {
            id: 1,
            nombreCompleto: "Ana Piso Centro",
            telefono: "+34600000001",
            email: "ana@example.com",
            categoria: "Comprador",
            tipoInmueble: "Piso",
            rolDetectado: "Lead",
            fuente: "Archivo 1",
            zona: "Centro",
            notas: "Busca piso centrico",
            origenImportacion: "Excel",
            fechaImportacion: "2026-05-04T10:00:00.000Z",
            needsReview: false
          }
        ])
      );
    });

    render(<Dashboard />);

    await waitFor(() => expect(screen.getByText("Ana Piso Centro")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Editar Ana Piso Centro" }));

    await waitFor(() => expect(screen.getByRole("heading", { name: "Editar lead" })).toBeInTheDocument());
    expect(screen.getByLabelText("Nombre")).toHaveValue("Ana Piso Centro");
    expect(screen.getByLabelText("Telefono")).toHaveValue("+34600000001");
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ana Piso Centro Editada" } });
    fireEvent.change(screen.getByLabelText("Telefono"), { target: { value: "+34600000002" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() =>
      expect(patchBody).toEqual(
        expect.objectContaining({
          nombreCompleto: "Ana Piso Centro Editada",
          telefono: "+34600000002",
          email: "ana@example.com",
          categoria: "Comprador",
          tipoInmueble: "Piso",
          rolDetectado: "Lead",
          fuente: "Archivo 1",
          zona: "Centro",
          notas: "Busca piso centrico"
        })
      )
    );
    await waitFor(() => expect(screen.getByText("Lead actualizado correctamente.")).toBeInTheDocument());
  });

  it("switches to the properties view from the navigation", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((url) => {
      if (String(url).includes("/properties/summary")) {
        return Promise.resolve(Response.json({ kpis: { total: 1, activas: 1, venta: 1, precioMedio: 146900 } }));
      }

      if (String(url).includes("/summary")) {
        return Promise.resolve(Response.json({ kpis: { total: 0, compradores: 0, alquiler: 0, vendedores: 0, otros: 0 }, categoryDistribution: [] }));
      }

      if (String(url).includes("/properties")) {
        return Promise.resolve(
          Response.json([
            {
              id: 2,
              referencia: "EXP12036/8930",
              titulo: "Terreno en venta en Calle Pluton, 38",
              operacion: "Venta",
              tipoInmueble: "Terreno",
              precio: 146900,
              superficieConstruidaM2: 728,
              direccion: "Calle Pluton, 38",
              ciudad: "Carbajosa de la Sagrada",
              imagenesUrls: "https://example.com/terreno.jpg"
            }
          ])
        );
      }

      return Promise.resolve(Response.json([]));
    });

    render(<Dashboard />);

    fireEvent.click(screen.getByRole("button", { name: "Propiedades" }));

    expect(screen.getByRole("heading", { name: "Propiedades", level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Propiedades" })).toHaveAttribute("aria-current", "page");
    await waitFor(() => expect(screen.getByText("Terreno en venta en Calle Pluton, 38")).toBeInTheDocument());
    expect(screen.getByAltText("Imagen de Terreno en venta en Calle Pluton, 38")).toHaveAttribute("src", "https://example.com/terreno.jpg");
  });

  it("downloads a partial leads export with date range criteria", async () => {
    const anchorClick = vi.fn();
    const originalClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = anchorClick;
    const createObjectUrl = vi.fn(() => "blob:test");
    const revokeObjectUrl = vi.fn();
    Object.defineProperty(globalThis.URL, "createObjectURL", { writable: true, value: createObjectUrl });
    Object.defineProperty(globalThis.URL, "revokeObjectURL", { writable: true, value: revokeObjectUrl });

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation((url) => {
      const requestUrl = String(url);

      if (requestUrl.includes("/api/leads/export")) {
        return Promise.resolve(
          new Response("id,nombre\n1,Ana Piso Centro", {
            status: 200,
            headers: {
              "content-disposition": 'attachment; filename="leads-export.csv"',
              "content-type": "text/csv; charset=utf-8"
            }
          })
        );
      }

      if (requestUrl.includes("/summary")) {
        return Promise.resolve(
          Response.json({
            kpis: {
              total: 1,
              compradores: 1,
              alquiler: 0,
              vendedores: 0,
              otros: 0
            },
            categoryDistribution: [{ name: "Compradores", value: 1 }]
          })
        );
      }

      return Promise.resolve(
        Response.json([
          {
            id: 1,
            nombreCompleto: "Ana Piso Centro",
            telefono: "+34600000001",
            categoria: "Comprador",
            fuente: "Archivo 1",
            origenImportacion: "Excel",
            fechaImportacion: "2026-05-04T10:00:00.000Z",
            needsReview: false
          }
        ])
      );
    });

    render(<Dashboard />);

    await waitFor(() => expect(screen.getByText("Ana Piso Centro")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Exportar" }));
    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
    fireEvent.click(screen.getByText("Parcial"));
    fireEvent.change(screen.getByLabelText("Fecha de importacion desde"), { target: { value: "2026-05-01" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Exportar" })[1]);

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([url]) =>
          String(url).includes("/api/leads/export?format=csv&scope=partial&dateFrom=2026-05-01")
        )
      ).toBe(true)
    );
    expect(createObjectUrl).toHaveBeenCalled();
    expect(anchorClick).toHaveBeenCalled();

    HTMLAnchorElement.prototype.click = originalClick;
  });

  it("downloads a complete properties SQLite export from the properties view", async () => {
    const anchorClick = vi.fn();
    const originalClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = anchorClick;
    const createObjectUrl = vi.fn(() => "blob:test");
    const revokeObjectUrl = vi.fn();
    Object.defineProperty(globalThis.URL, "createObjectURL", { writable: true, value: createObjectUrl });
    Object.defineProperty(globalThis.URL, "revokeObjectURL", { writable: true, value: revokeObjectUrl });

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation((url) => {
      const requestUrl = String(url);

      if (requestUrl.includes("/api/properties/export")) {
        return Promise.resolve(
          new Response("sqlite-binary", {
            status: 200,
            headers: {
              "content-disposition": 'attachment; filename="propiedades-export.sqlite"',
              "content-type": "application/vnd.sqlite3"
            }
          })
        );
      }

      if (requestUrl.includes("/properties/summary")) {
        return Promise.resolve(Response.json({ kpis: { total: 1, activas: 1, venta: 1, precioMedio: 146900 } }));
      }

      if (requestUrl.includes("/summary")) {
        return Promise.resolve(Response.json({ kpis: { total: 0, compradores: 0, alquiler: 0, vendedores: 0, otros: 0 }, categoryDistribution: [] }));
      }

      if (requestUrl.includes("/properties")) {
        return Promise.resolve(
          Response.json([
            {
              id: 2,
              referencia: "EXP12036/8930",
              titulo: "Terreno en venta en Calle Pluton, 38",
              operacion: "Venta",
              tipoInmueble: "Terreno",
              precio: 146900,
              superficieConstruidaM2: 728,
              direccion: "Calle Pluton, 38",
              ciudad: "Carbajosa de la Sagrada"
            }
          ])
        );
      }

      return Promise.resolve(Response.json([]));
    });

    render(<Dashboard />);

    fireEvent.click(screen.getByRole("button", { name: "Propiedades" }));
    await waitFor(() => expect(screen.getByText("Terreno en venta en Calle Pluton, 38")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Exportar" }));
    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
    fireEvent.click(screen.getByText("SQLite"));
    fireEvent.click(screen.getByText("Completo"));
    fireEvent.click(screen.getAllByRole("button", { name: "Exportar" })[1]);

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/api/properties/export?format=sqlite&scope=full"))).toBe(true)
    );
    expect(createObjectUrl).toHaveBeenCalled();
    expect(anchorClick).toHaveBeenCalled();

    HTMLAnchorElement.prototype.click = originalClick;
  });

  it("submits the selected WordPress transaction type when creating a property", async () => {
    let submittedProperty = null;
    vi.spyOn(globalThis, "fetch").mockImplementation((url, options = {}) => {
      const requestUrl = String(url);

      if (requestUrl.includes("/api/properties") && options.method === "POST") {
        submittedProperty = JSON.parse(options.body);
        return Promise.resolve(Response.json({ id: 99 }, { status: 201 }));
      }

      if (requestUrl.includes("/properties/summary")) {
        return Promise.resolve(Response.json({ kpis: { total: 0, activas: 0, venta: 0, precioMedio: 0 } }));
      }

      if (requestUrl.includes("/summary")) {
        return Promise.resolve(Response.json({ kpis: { total: 0, compradores: 0, alquiler: 0, vendedores: 0, otros: 0 }, categoryDistribution: [] }));
      }

      return Promise.resolve(Response.json([]));
    });

    render(<Dashboard />);

    fireEvent.click(screen.getByRole("button", { name: "Propiedades" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Anadir propiedad" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Anadir propiedad" }));

    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
    fillRequiredPropertyFields({ titulo: "Local en alquiler", precio: "300" });
    fireEvent.change(screen.getByLabelText("Tipo transaccion *"), { target: { value: "11" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar propiedad" }));

    await waitFor(() =>
      expect(submittedProperty).toEqual(
        expect.objectContaining({
          operacion: "Alquiler",
          tipoTransaccionId: "11",
          tipoTransaccionNombre: "En Alquiler",
          tipoTransaccionSlug: "en-alquiler"
        })
      )
    );
  });

  it("uploads multiple property images and submits the selected primary image first", async () => {
    let submittedProperty = null;
    const mediaResponses = [
      { id: 101, url: "https://example.com/foto-1.jpg" },
      { id: 202, url: "https://example.com/foto-2.jpg" }
    ];
    let mediaIndex = 0;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation((url, options = {}) => {
      const requestUrl = String(url);

      if (requestUrl.includes("/api/wordpress/media")) {
        const media = mediaResponses[mediaIndex];
        mediaIndex += 1;
        return Promise.resolve(Response.json(media, { status: 201 }));
      }

      if (requestUrl.includes("/api/properties") && options.method === "POST") {
        submittedProperty = JSON.parse(options.body);
        return Promise.resolve(Response.json({ id: 99 }, { status: 201 }));
      }

      if (requestUrl.includes("/properties/summary")) {
        return Promise.resolve(Response.json({ kpis: { total: 0, activas: 0, venta: 0, precioMedio: 0 } }));
      }

      if (requestUrl.includes("/summary")) {
        return Promise.resolve(Response.json({ kpis: { total: 0, compradores: 0, alquiler: 0, vendedores: 0, otros: 0 }, categoryDistribution: [] }));
      }

      return Promise.resolve(Response.json([]));
    });

    await openCreatePropertyModal();
    fillRequiredPropertyFields();
    fireEvent.change(screen.getByLabelText("Subir fotos"), {
      target: {
        files: [
          new File(["foto-1"], "foto-1.jpg", { type: "image/jpeg" }),
          new File(["foto-2"], "foto-2.jpg", { type: "image/jpeg" })
        ]
      }
    });

    await waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => String(url).includes("/api/wordpress/media"))).toHaveLength(2));
    await waitFor(() => expect(screen.getByText("2 fotos")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Usar imagen 2 como principal" }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar propiedad" }));

    await waitFor(() =>
      expect(submittedProperty).toEqual(
        expect.objectContaining({
          wordpressMediaIds: "202\n101",
          imagenesUrls: "https://example.com/foto-2.jpg\nhttps://example.com/foto-1.jpg",
          multimediaFotosCount: "2"
        })
      )
    );
  });

  it("removes and reorders uploaded property images before saving", async () => {
    let submittedProperty = null;
    const mediaResponses = [
      { id: 101, url: "https://example.com/foto-1.jpg" },
      { id: 202, url: "https://example.com/foto-2.jpg" },
      { id: 303, url: "https://example.com/foto-3.jpg" }
    ];
    let mediaIndex = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation((url, options = {}) => {
      const requestUrl = String(url);

      if (requestUrl.includes("/api/wordpress/media")) {
        const media = mediaResponses[mediaIndex];
        mediaIndex += 1;
        return Promise.resolve(Response.json(media, { status: 201 }));
      }

      if (requestUrl.includes("/api/properties") && options.method === "POST") {
        submittedProperty = JSON.parse(options.body);
        return Promise.resolve(Response.json({ id: 100 }, { status: 201 }));
      }

      if (requestUrl.includes("/properties/summary")) {
        return Promise.resolve(Response.json({ kpis: { total: 0, activas: 0, venta: 0, precioMedio: 0 } }));
      }

      if (requestUrl.includes("/summary")) {
        return Promise.resolve(Response.json({ kpis: { total: 0, compradores: 0, alquiler: 0, vendedores: 0, otros: 0 }, categoryDistribution: [] }));
      }

      return Promise.resolve(Response.json([]));
    });

    await openCreatePropertyModal();
    fillRequiredPropertyFields({ referencia: "EXP-REORDER" });
    fireEvent.change(screen.getByLabelText("Subir fotos"), {
      target: {
        files: [
          new File(["foto-1"], "foto-1.jpg", { type: "image/jpeg" }),
          new File(["foto-2"], "foto-2.jpg", { type: "image/jpeg" }),
          new File(["foto-3"], "foto-3.jpg", { type: "image/jpeg" })
        ]
      }
    });

    await waitFor(() => expect(screen.getByText("3 fotos")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Eliminar imagen 2" }));
    await waitFor(() => expect(screen.getByText("2 fotos")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Mover imagen 2 a la izquierda" }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar propiedad" }));

    await waitFor(() =>
      expect(submittedProperty).toEqual(
        expect.objectContaining({
          wordpressMediaIds: "303\n101",
          imagenesUrls: "https://example.com/foto-3.jpg\nhttps://example.com/foto-1.jpg",
          multimediaFotosCount: "2"
        })
      )
    );
  });

  it("previews Google contacts with checked selections before syncing", async () => {
    let syncBody = null;
    vi.spyOn(globalThis, "fetch").mockImplementation((url, options = {}) => {
      const requestUrl = String(url);

      if (requestUrl.includes("/api/google/people/preview")) {
        return Promise.resolve(
          Response.json({
            previewId: "preview-1",
            newContactsCount: 2,
            existingUpdatesCount: 1,
            contacts: [
              {
                resourceName: "people/new-1",
                displayName: "Luis Nuevo",
                email: "luis@example.com",
                telefono: "+34600000001",
                organizacion: ""
              },
              {
                resourceName: "people/new-2",
                displayName: "Marta Nueva",
                email: "marta@example.com",
                telefono: "",
                organizacion: "Yugueros"
              }
            ]
          })
        );
      }

      if (requestUrl.includes("/api/google/people/sync")) {
        syncBody = JSON.parse(options.body);
        return Promise.resolve(Response.json({ created: 1, updated: 0, skippedExisting: 1 }));
      }

      if (requestUrl.includes("/api/google/people/status")) {
        return Promise.resolve(Response.json({ configured: true, connected: true, lastSyncAt: "" }));
      }

      if (requestUrl.includes("/summary")) {
        return Promise.resolve(Response.json({ kpis: { total: 0, compradores: 0, alquiler: 0, vendedores: 0, otros: 0 }, categoryDistribution: [] }));
      }

      return Promise.resolve(Response.json([]));
    });

    render(<Dashboard />);

    await waitFor(() => expect(screen.getByRole("button", { name: "Google sync" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Google sync" }));

    await waitFor(() => expect(screen.getByRole("heading", { name: "Confirmar Google Contacts" })).toBeInTheDocument());
    expect(screen.getByText("2 contactos nuevos listos para anadir. 1 ya existen y se omitiran.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Luis Nuevo/)).toBeChecked();
    expect(screen.getByLabelText(/Marta Nueva/)).toBeChecked();

    fireEvent.click(screen.getByLabelText(/Marta Nueva/));
    fireEvent.click(screen.getByRole("button", { name: "Sincronizar seleccionados" }));

    await waitFor(() =>
      expect(syncBody).toEqual({
        previewId: "preview-1",
        selectedResourceNames: ["people/new-1"]
      })
    );
    await waitFor(() => expect(screen.getByText("Google Contacts sincronizado: 1 nuevos anadidos.")).toBeInTheDocument());
  });
});
