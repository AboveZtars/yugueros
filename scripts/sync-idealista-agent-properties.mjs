import { getConfig } from "../frontend/server/config.ts";
import { DEFAULT_IDEALISTA_AGENT_SLUG, syncIdealistaAgentProperties } from "../frontend/server/idealistaAgentSync.ts";

function readArgValue(args, index) {
  const value = args[index];
  if (value.includes("=")) return value.split("=").slice(1).join("=");
  return args[index + 1];
}

function parseBoolean(value, fallback = true) {
  if (value === undefined || value === null || value === "") return fallback;
  return !["0", "false", "no", "off"].includes(String(value).trim().toLowerCase());
}

function parseArgs(argv) {
  const options = {};

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--dry-run") {
      options.dryRun = true;
      continue;
    }

    if (arg === "--no-wordpress-validation") {
      options.validateWordpress = false;
      continue;
    }

    if (arg.startsWith("--wordpress-validation")) {
      options.validateWordpress = parseBoolean(readArgValue(argv, index), true);
      if (!arg.includes("=")) index += 1;
      continue;
    }

    if (arg.startsWith("--agent-url")) {
      options.agentUrl = readArgValue(argv, index);
      if (!arg.includes("=")) index += 1;
      continue;
    }

    if (arg.startsWith("--agent-urls")) {
      options.agentUrls = readArgValue(argv, index);
      if (!arg.includes("=")) index += 1;
      continue;
    }

    if (arg.startsWith("--agent-slug")) {
      const slug = readArgValue(argv, index) || DEFAULT_IDEALISTA_AGENT_SLUG;
      options.agentUrl = `https://www.idealista.com/pro/${slug.replace(/^\/+|\/+$/g, "")}/`;
      if (!arg.includes("=")) index += 1;
      continue;
    }

    if (arg.startsWith("--max-pages")) {
      options.maxPages = Number(readArgValue(argv, index));
      if (!arg.includes("=")) index += 1;
      continue;
    }

    if (arg.startsWith("--timeout-ms")) {
      options.timeoutMs = Number(readArgValue(argv, index));
      if (!arg.includes("=")) index += 1;
      continue;
    }

    if (arg.startsWith("--fallback-city")) {
      options.fallbackCity = readArgValue(argv, index);
      if (!arg.includes("=")) index += 1;
      continue;
    }

    if (arg.startsWith("--fallback-province")) {
      options.fallbackProvince = readArgValue(argv, index);
      if (!arg.includes("=")) index += 1;
    }
  }

  return options;
}

function compactResult(result) {
  return {
    action: result.action,
    reason: result.reason,
    rowId: result.rowId,
    wordpressPostId: result.wordpressPostId,
    referencia: result.referencia,
    titulo: result.titulo,
    wordpressUrl: result.wordpressUrl
  };
}

try {
  const config = getConfig();
  const summary = await syncIdealistaAgentProperties(config, parseArgs(process.argv.slice(2)));

  for (const result of summary.results) {
    console.log(JSON.stringify(compactResult(result)));
  }

  console.log(
    JSON.stringify({
      summary: {
        agentUrl: summary.agentUrl,
        agentUrls: summary.agentUrls,
        fetched: summary.fetched,
        dryRun: summary.dryRun,
        counts: summary.counts
      }
    })
  );

  if (summary.counts.error) process.exitCode = 1;
} catch (error) {
  console.error(
    JSON.stringify({
      action: "fatal_error",
      error: error.message,
      details: error.details || null
    })
  );
  process.exitCode = 1;
}
