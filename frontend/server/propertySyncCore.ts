export type PropertySyncDependencies = {
  createPropiedadRow: (context: unknown, input: Record<string, unknown>) => Promise<{ id: number } & Record<string, unknown>>;
  deletePropiedadRow: (context: unknown, rowId: number | string) => Promise<unknown>;
  getPropiedadRow: (context: unknown, rowId: number | string) => Promise<{ id: number } & Record<string, unknown>>;
  restorePropiedadRow: (context: unknown, rowId: number | string, previousRow: Record<string, unknown>) => Promise<unknown>;
  updatePropiedadRow: (
    context: unknown,
    rowId: number | string,
    input: Record<string, unknown>
  ) => Promise<{ id: number } & Record<string, unknown>>;
  updatePropiedadWordpressMetadata: (
    context: unknown,
    rowId: number | string,
    metadata: {
      wordpressPostId: number | null;
      wordpressUrl: string | null;
      lastWordpressSync: string;
      wordpressSyncError: string;
    }
  ) => Promise<unknown>;
  deleteWordpressProperty: (context: unknown, postId: number | string) => Promise<unknown>;
  syncWordpressProperty: (context: unknown, property: Record<string, unknown>) => Promise<{ id: number; url?: string }>;
};

function normalizeErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error || "Error desconocido");
}

function buildWordpressError(error: unknown) {
  const wrapped = new Error(`No se pudo sincronizar la propiedad con WordPress: ${normalizeErrorMessage(error)}`);
  const typedError = error as { statusCode?: number; wordpressStatus?: number | null; details?: unknown };
  // @ts-expect-error custom error shape
  wrapped.statusCode = typedError?.statusCode || 502;
  // @ts-expect-error custom error shape
  wrapped.wordpressStatus = typedError?.wordpressStatus || null;
  // @ts-expect-error custom error shape
  wrapped.details = typedError?.details || null;
  return wrapped;
}

function buildRollbackError({ action, wordpressError, rollbackError }: { action: string; wordpressError: unknown; rollbackError: unknown }) {
  const error = new Error(
    `No se pudo sincronizar la propiedad con WordPress y fallo el rollback en la persistencia CRM (${action}): ${normalizeErrorMessage(wordpressError)}`
  );
  // @ts-expect-error custom error shape
  error.statusCode = 502;
  // @ts-expect-error custom error shape
  error.details = {
    wordpressError: normalizeErrorMessage(wordpressError),
    rollbackError: normalizeErrorMessage(rollbackError)
  };
  return error;
}

async function saveWordpressMetadata(
  context: unknown,
  rowId: number,
  wordpressResult: { id: number; url?: string },
  deps: PropertySyncDependencies
) {
  return deps.updatePropiedadWordpressMetadata(context, rowId, {
    wordpressPostId: wordpressResult.id,
    wordpressUrl: wordpressResult.url || null,
    lastWordpressSync: new Date().toISOString(),
    wordpressSyncError: ""
  });
}

export async function createPropertyWithWordpressSyncCore(
  context: unknown,
  input: Record<string, unknown>,
  deps: PropertySyncDependencies
) {
  const row = await deps.createPropiedadRow(context, input);
  let wordpressResult: { id: number; url?: string } | null = null;

  try {
    wordpressResult = await deps.syncWordpressProperty(context, row);
  } catch (wordpressError) {
    try {
      await deps.deletePropiedadRow(context, row.id);
    } catch (rollbackError) {
      throw buildRollbackError({ action: "borrar fila nueva", wordpressError, rollbackError });
    }

    throw buildWordpressError(wordpressError);
  }

  await saveWordpressMetadata(context, row.id, wordpressResult, deps);
  return { id: row.id };
}

export async function updatePropertyWithWordpressSyncCore(
  context: unknown,
  rowId: number | string,
  input: Record<string, unknown>,
  deps: PropertySyncDependencies
) {
  const previousRow = await deps.getPropiedadRow(context, rowId);
  const updatedRow = await deps.updatePropiedadRow(context, rowId, input);
  let wordpressResult: { id: number; url?: string } | null = null;

  try {
    wordpressResult = await deps.syncWordpressProperty(context, updatedRow);
  } catch (wordpressError) {
    try {
      await deps.restorePropiedadRow(context, rowId, previousRow);
    } catch (rollbackError) {
      throw buildRollbackError({ action: "restaurar fila previa", wordpressError, rollbackError });
    }

    throw buildWordpressError(wordpressError);
  }

  await saveWordpressMetadata(context, updatedRow.id, wordpressResult, deps);
  return { id: updatedRow.id };
}

export async function deletePropertyWithWordpressSyncCore(
  context: unknown,
  rowId: number | string,
  deps: PropertySyncDependencies
) {
  const row = await deps.getPropiedadRow(context, rowId);

  if (row.wordpress_post_id) {
    try {
      await deps.deleteWordpressProperty(context, Number(row.wordpress_post_id));
    } catch (wordpressError) {
      throw buildWordpressError(wordpressError);
    }
  }

  await deps.deletePropiedadRow(context, rowId);
  return {
    id: Number(rowId),
    wordpressPostId: row.wordpress_post_id || null
  };
}
