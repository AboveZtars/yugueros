import { getConfig } from "../frontend/server/config.ts";
import { getPropiedadRow, updatePropiedadWordpressMetadata } from "../frontend/server/sqlite.ts";
import { syncWordpressProperty } from "../frontend/server/wordpress.ts";

const config = getConfig();
const row = await getPropiedadRow(config, 14);
const wordpressResult = await syncWordpressProperty(config, row);

await updatePropiedadWordpressMetadata(config, 14, {
  wordpressPostId: wordpressResult.id,
  wordpressUrl: wordpressResult.url,
  lastWordpressSync: new Date().toISOString(),
  wordpressSyncError: ""
});

console.log(JSON.stringify({
  rowId: 14,
  wordpressPostId: wordpressResult.id,
  wordpressUrl: wordpressResult.url
}));
