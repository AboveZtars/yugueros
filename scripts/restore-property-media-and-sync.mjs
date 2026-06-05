import { getConfig } from "../frontend/server/config.ts";
import { getPropiedadRow, patchPropiedadRow, updatePropiedadWordpressMetadata } from "../frontend/server/sqlite.ts";
import { syncWordpressProperty } from "../frontend/server/wordpress.ts";

const config = getConfig();

const mediaByProperty = [
  { rowId: 12, imageCount: 6, mediaIds: [858, 859, 860, 861, 862, 863] },
  { rowId: 13, imageCount: 14, mediaIds: [864, 865, 866, 867, 868, 869, 870, 871, 872, 873, 874, 875, 876, 877] },
  {
    rowId: 14,
    imageCount: 58,
    mediaIds: [
      878, 879, 880, 881, 882, 883, 884, 885, 886, 887, 888, 889, 890, 891, 892, 893, 894, 895, 896, 897,
      898, 899, 900, 901, 902, 903, 904, 905, 906, 907, 908, 909, 910, 911, 912, 913, 914, 915, 916, 917,
      918, 919, 920, 921, 922, 923, 924, 925, 926, 927, 928, 929, 930, 931, 932, 933, 934, 935
    ]
  },
  { rowId: 15, imageCount: 7, mediaIds: [936, 937, 938, 939, 940, 941, 942] },
  {
    rowId: 2,
    imageCount: 28,
    mediaIds: [
      943, 944, 945, 946, 947, 948, 949, 950, 951, 952, 953, 954, 955, 956, 957, 958, 959, 960,
      961, 962, 963, 964, 965, 966, 967, 968, 969, 970
    ]
  }
];

async function fetchMediaUrl(mediaId) {
  const auth = Buffer.from(`${config.wordpressUsername}:${config.wordpressAppPassword}`).toString("base64");
  const response = await fetch(`${config.wordpressBaseUrl}/wp-json/wp/v2/media/${mediaId}?context=edit`, {
    headers: { Authorization: `Basic ${auth}` }
  });
  if (!response.ok) return "";

  const media = await response.json();
  return media.source_url || media.guid?.rendered || "";
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

for (const item of mediaByProperty) {
  try {
    await getPropiedadRow(config, item.rowId);
    const urls = await Promise.all(item.mediaIds.map(fetchMediaUrl));
    const patchedRow = await patchPropiedadRow(config, item.rowId, {
      wordpress_media_ids: item.mediaIds.join("\n"),
      imagenes_urls: urls.filter(Boolean).join("\n"),
      multimedia_fotos_count: item.imageCount,
      sync_wordpress: true
    });

    const wordpressResult = await syncWordpressProperty(config, patchedRow);
    await updatePropiedadWordpressMetadata(config, item.rowId, {
      wordpressPostId: wordpressResult.id,
      wordpressUrl: wordpressResult.url,
      lastWordpressSync: new Date().toISOString(),
      wordpressSyncError: ""
    });

    console.log(JSON.stringify({
      rowId: item.rowId,
      imageCount: item.imageCount,
      mediaIds: item.mediaIds.length,
      imageUrls: urls.filter(Boolean).length,
      wordpressPostId: wordpressResult.id,
      wordpressUrl: wordpressResult.url
    }));
  } catch (error) {
    console.error(JSON.stringify({
      rowId: item.rowId,
      imageCount: item.imageCount,
      error: error.message,
      wordpressStatus: error.wordpressStatus || null
    }));
    process.exitCode = 1;
  }

  await wait(10000);
}
