import {
  createPropiedadRow,
  deletePropiedadRow,
  getPropiedadRow,
  restorePropiedadRow,
  updatePropiedadRow,
  updatePropiedadWordpressMetadata
} from "./sqlite.ts";
import {
  createPropertyWithWordpressSyncCore,
  deletePropertyWithWordpressSyncCore,
  type PropertySyncDependencies,
  updatePropertyWithWordpressSyncCore
} from "./propertySyncCore.ts";
import { deleteWordpressProperty, syncWordpressProperty } from "./wordpress.ts";

const defaultDependencies: PropertySyncDependencies = {
  createPropiedadRow,
  deletePropiedadRow,
  getPropiedadRow,
  restorePropiedadRow,
  updatePropiedadRow,
  updatePropiedadWordpressMetadata,
  deleteWordpressProperty,
  syncWordpressProperty
};

export async function createPropertyWithWordpressSync(
  config: unknown,
  input: Record<string, unknown>,
  dependencies: Partial<PropertySyncDependencies> = {}
) {
  return createPropertyWithWordpressSyncCore(config, input, {
    ...defaultDependencies,
    ...dependencies
  });
}

export async function updatePropertyWithWordpressSync(
  config: unknown,
  rowId: number | string,
  input: Record<string, unknown>,
  dependencies: Partial<PropertySyncDependencies> = {}
) {
  return updatePropertyWithWordpressSyncCore(config, rowId, input, {
    ...defaultDependencies,
    ...dependencies
  });
}

export async function deletePropertyWithWordpressSync(
  config: unknown,
  rowId: number | string,
  dependencies: Partial<PropertySyncDependencies> = {}
) {
  return deletePropertyWithWordpressSyncCore(config, rowId, {
    ...defaultDependencies,
    ...dependencies
  });
}
