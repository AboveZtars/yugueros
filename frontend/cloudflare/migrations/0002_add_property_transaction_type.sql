ALTER TABLE propiedades ADD COLUMN tipo_transaccion_id INTEGER;
ALTER TABLE propiedades ADD COLUMN tipo_transaccion_nombre TEXT;
ALTER TABLE propiedades ADD COLUMN tipo_transaccion_slug TEXT;

UPDATE propiedades
SET
  tipo_transaccion_id = CASE
    WHEN operacion = 'Alquiler' THEN 11
    WHEN operacion = 'Alquiler / Posibilidad de Venta' THEN 12
    WHEN operacion = 'TERRENO' THEN 16
    ELSE 10
  END,
  tipo_transaccion_nombre = CASE
    WHEN operacion = 'Alquiler' THEN 'En Alquiler'
    WHEN operacion = 'Alquiler / Posibilidad de Venta' THEN 'Alquiler / Posibilidad de Venta'
    WHEN operacion = 'TERRENO' THEN 'TERRENO'
    ELSE 'En Venta'
  END,
  tipo_transaccion_slug = CASE
    WHEN operacion = 'Alquiler' THEN 'en-alquiler'
    WHEN operacion = 'Alquiler / Posibilidad de Venta' THEN 'alquiler-posibilidad-de-venta'
    WHEN operacion = 'TERRENO' THEN 'terreno'
    ELSE 'en-venta'
  END
WHERE tipo_transaccion_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_propiedades_tipo_transaccion_id ON propiedades(tipo_transaccion_id);
