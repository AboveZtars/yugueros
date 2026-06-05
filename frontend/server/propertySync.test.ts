import { describe, expect, it, vi } from "vitest";
import { createPropertyWithWordpressSync, deletePropertyWithWordpressSync, updatePropertyWithWordpressSync } from "./propertySync.ts";

function buildDeps(overrides = {}) {
  return {
    createPropiedadRow: vi.fn().mockResolvedValue({ id: 10, titulo: "Piso", referencia: "EXP-10" }),
    deletePropiedadRow: vi.fn().mockResolvedValue(null),
    getPropiedadRow: vi.fn().mockResolvedValue({ id: 20, titulo: "Antes", wordpress_post_id: 99 }),
    restorePropiedadRow: vi.fn().mockResolvedValue({ id: 20, titulo: "Antes" }),
    updatePropiedadRow: vi.fn().mockResolvedValue({ id: 20, titulo: "Despues", wordpress_post_id: 99 }),
    updatePropiedadWordpressMetadata: vi.fn().mockResolvedValue({ id: 10 }),
    deleteWordpressProperty: vi.fn().mockResolvedValue({ id: 99, status: "trash" }),
    syncWordpressProperty: vi.fn().mockResolvedValue({ id: 123, url: "https://example.com/propiedad/piso/" }),
    ...overrides
  };
}

describe("property WordPress sync flow", () => {
  it("creates in SQLite, creates WordPress, and stores sync metadata", async () => {
    const deps = buildDeps();

    await expect(createPropertyWithWordpressSync({}, { titulo: "Piso" }, deps)).resolves.toEqual({ id: 10 });

    expect(deps.createPropiedadRow).toHaveBeenCalledWith({}, { titulo: "Piso" });
    expect(deps.syncWordpressProperty).toHaveBeenCalledWith({}, { id: 10, titulo: "Piso", referencia: "EXP-10" });
    expect(deps.updatePropiedadWordpressMetadata).toHaveBeenCalledWith(
      {},
      10,
      expect.objectContaining({
        wordpressPostId: 123,
        wordpressUrl: "https://example.com/propiedad/piso/",
        wordpressSyncError: ""
      })
    );
    expect(deps.deletePropiedadRow).not.toHaveBeenCalled();
  });

  it("deletes the new SQLite row when WordPress creation fails", async () => {
    const wordpressError = new Error("ACF field missing");
    wordpressError.statusCode = 502;
    const deps = buildDeps({
      syncWordpressProperty: vi.fn().mockRejectedValue(wordpressError)
    });

    await expect(createPropertyWithWordpressSync({}, { titulo: "Piso" }, deps)).rejects.toMatchObject({
      statusCode: 502,
      message: expect.stringContaining("ACF field missing")
    });

    expect(deps.deletePropiedadRow).toHaveBeenCalledWith({}, 10);
    expect(deps.updatePropiedadWordpressMetadata).not.toHaveBeenCalled();
  });

  it("reports both WordPress and rollback failures when create rollback fails", async () => {
    const deps = buildDeps({
      syncWordpressProperty: vi.fn().mockRejectedValue(new Error("WordPress offline")),
      deletePropiedadRow: vi.fn().mockRejectedValue(new Error("SQLite delete failed"))
    });

    await expect(createPropertyWithWordpressSync({}, { titulo: "Piso" }, deps)).rejects.toMatchObject({
      statusCode: 502,
      details: {
        wordpressError: "WordPress offline",
        rollbackError: "SQLite delete failed"
      }
    });
  });

  it("does not roll back SQLite when WordPress succeeded but metadata update fails", async () => {
    const metadataError = new Error("SQLite metadata failed");
    metadataError.statusCode = 502;
    const deps = buildDeps({
      updatePropiedadWordpressMetadata: vi.fn().mockRejectedValue(metadataError)
    });

    await expect(createPropertyWithWordpressSync({}, { titulo: "Piso" }, deps)).rejects.toBe(metadataError);

    expect(deps.syncWordpressProperty).toHaveBeenCalled();
    expect(deps.deletePropiedadRow).not.toHaveBeenCalled();
  });

  it("updates SQLite first, then WordPress, and stores sync metadata", async () => {
    const deps = buildDeps();

    await expect(updatePropertyWithWordpressSync({}, 20, { titulo: "Despues" }, deps)).resolves.toEqual({ id: 20 });

    expect(deps.getPropiedadRow).toHaveBeenCalledWith({}, 20);
    expect(deps.updatePropiedadRow).toHaveBeenCalledWith({}, 20, { titulo: "Despues" });
    expect(deps.syncWordpressProperty).toHaveBeenCalledWith({}, { id: 20, titulo: "Despues", wordpress_post_id: 99 });
    expect(deps.updatePropiedadWordpressMetadata).toHaveBeenCalledWith(
      {},
      20,
      expect.objectContaining({
        wordpressPostId: 123,
        wordpressUrl: "https://example.com/propiedad/piso/",
        wordpressSyncError: ""
      })
    );
    expect(deps.restorePropiedadRow).not.toHaveBeenCalled();
  });

  it("restores the previous SQLite row when WordPress update fails", async () => {
    const previousRow = { id: 20, titulo: "Antes", wordpress_post_id: 99 };
    const deps = buildDeps({
      getPropiedadRow: vi.fn().mockResolvedValue(previousRow),
      syncWordpressProperty: vi.fn().mockRejectedValue(new Error("WordPress rejected update"))
    });

    await expect(updatePropertyWithWordpressSync({}, 20, { titulo: "Despues" }, deps)).rejects.toMatchObject({
      statusCode: 502,
      message: expect.stringContaining("WordPress rejected update")
    });

    expect(deps.restorePropiedadRow).toHaveBeenCalledWith({}, 20, previousRow);
    expect(deps.updatePropiedadWordpressMetadata).not.toHaveBeenCalled();
  });

  it("reports both WordPress and rollback failures when update rollback fails", async () => {
    const deps = buildDeps({
      syncWordpressProperty: vi.fn().mockRejectedValue(new Error("WordPress rejected update")),
      restorePropiedadRow: vi.fn().mockRejectedValue(new Error("SQLite restore failed"))
    });

    await expect(updatePropertyWithWordpressSync({}, 20, { titulo: "Despues" }, deps)).rejects.toMatchObject({
      statusCode: 502,
      details: {
        wordpressError: "WordPress rejected update",
        rollbackError: "SQLite restore failed"
      }
    });
  });

  it("trashes WordPress before deleting a linked SQLite property", async () => {
    const deps = buildDeps({
      getPropiedadRow: vi.fn().mockResolvedValue({ id: 20, titulo: "Piso", wordpress_post_id: 99 })
    });

    await expect(deletePropertyWithWordpressSync({}, 20, deps)).resolves.toEqual({
      id: 20,
      wordpressPostId: 99
    });

    expect(deps.getPropiedadRow).toHaveBeenCalledWith({}, 20);
    expect(deps.deleteWordpressProperty).toHaveBeenCalledWith({}, 99);
    expect(deps.deletePropiedadRow).toHaveBeenCalledWith({}, 20);
  });

  it("deletes only SQLite when the property has no WordPress post", async () => {
    const deps = buildDeps({
      getPropiedadRow: vi.fn().mockResolvedValue({ id: 20, titulo: "Piso", wordpress_post_id: null })
    });

    await expect(deletePropertyWithWordpressSync({}, 20, deps)).resolves.toEqual({
      id: 20,
      wordpressPostId: null
    });

    expect(deps.deleteWordpressProperty).not.toHaveBeenCalled();
    expect(deps.deletePropiedadRow).toHaveBeenCalledWith({}, 20);
  });

  it("keeps the SQLite property when WordPress delete fails", async () => {
    const deps = buildDeps({
      getPropiedadRow: vi.fn().mockResolvedValue({ id: 20, titulo: "Piso", wordpress_post_id: 99 }),
      deleteWordpressProperty: vi.fn().mockRejectedValue(new Error("WordPress refused delete"))
    });

    await expect(deletePropertyWithWordpressSync({}, 20, deps)).rejects.toMatchObject({
      statusCode: 502,
      message: expect.stringContaining("WordPress refused delete")
    });

    expect(deps.deletePropiedadRow).not.toHaveBeenCalled();
  });
});
