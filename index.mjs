#!/usr/bin/env node
/**
 * IndexGuard Release Gate — Zero-Dependency GitHub Action (Node 20+)
 * Operator: techrelis Sp. z o.o. | Contact: mikolaj@techrelis.com
 * License: MIT
 */

import fs from "node:fs";

function getInput(name, fallback = "") {
  const key = `INPUT_${name.replace(/ /g, "_").toUpperCase()}`;
  return (process.env[key] ?? fallback).trim();
}

function asBool(val, defaultVal = false) {
  if (!val) return defaultVal;
  return ["1", "true", "yes", "on"].includes(val.toLowerCase());
}

function setOutput(name, value) {
  const outPath = process.env.GITHUB_OUTPUT;
  if (outPath) {
    fs.appendFileSync(outPath, `${name}=${String(value)}\n`, "utf8");
  }
}

function parseUrls(raw) {
  return Array.from(
    new Set(
      raw
        .split(/[\r\n,]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && !s.startsWith("#"))
    )
  );
}

async function main() {
  const urls = parseUrls(getInput("urls"));
  if (urls.length === 0) {
    console.error("IndexGuard: input 'urls' must contain at least one public URL.");
    process.exit(1);
  }

  const endpoint = getInput("endpoint", "https://indexguard.packpasseu.com").replace(/\/$/, "");
  const apiKey = getInput("api_key", "");
  const failOnWarning = asBool(getInput("fail_on_warning", "false"), false);
  const failOnStagingLeak = asBool(getInput("fail_on_staging_leak", "true"), true);
  const failOnAiBotBlock = asBool(getInput("fail_on_ai_bot_block", "false"), false);

  const useAuthenticated = apiKey.length > 0;
  const targetEndpoint = useAuthenticated ? `${endpoint}/v1/ci-check` : `${endpoint}/api/v1/check`;

  let failedCount = 0;

  for (const url of urls) {
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "IndexGuard-GitHub-Action/1.0 (+https://indexguard.packpasseu.com/bot)",
    };
    if (useAuthenticated) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const body = useAuthenticated
      ? {
          url,
          fail_on_warning: failOnWarning,
          fail_on_staging_leak: failOnStagingLeak,
          fail_on_ai_bot_block: failOnAiBotBlock,
        }
      : { url };

    const resp = await fetch(targetEndpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });

    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data) {
      failedCount += 1;
      console.error(`FAIL  ${url} — API error HTTP ${resp.status}: ${data?.error || "unexpected response"}`);
      continue;
    }

    if (useAuthenticated) {
      if (data.passed) {
        console.log(`PASS  ${url} — ${data.verdict_label} (quota remaining: ${data.quota?.remaining ?? "?"})`);
      } else {
        failedCount += 1;
        console.error(`FAIL  ${url} — ${(data.failure_reasons || []).join("; ")}`);
      }
      continue;
    }

    // Standalone free endpoint evaluation
    const reasons = [];
    if (data.verdict_code === "blocked_noindex") {
      reasons.push(`noindex detected (${(data.noindex_sources || []).join(", ") || "robots directive"})`);
    }
    if (data.verdict_code === "blocked_robots") {
      reasons.push("Googlebot disallowed by robots.txt");
    }
    if (data.verdict_code === "http_error") {
      reasons.push(`HTTP error (${data.final_status || "unreachable"})`);
    }
    if (failOnStagingLeak && data.canonical?.staging_leak) {
      reasons.push(`Staging host leak: ${(data.canonical.staging_hosts || []).join(", ")}`);
    }
    if (failOnWarning && data.verdict_code === "warning") {
      reasons.push(data.verdict_summary || "Warning verdict");
    }
    if (failOnAiBotBlock && Array.isArray(data.bots)) {
      const blocked = data.bots
        .filter((b) => ["OAI-SearchBot", "GPTBot", "ClaudeBot", "PerplexityBot"].includes(b.bot) && !b.allowed)
        .map((b) => b.bot);
      if (blocked.length > 0) {
        reasons.push(`AI crawlers blocked: ${blocked.join(", ")}`);
      }
    }

    if (reasons.length === 0) {
      console.log(`PASS  ${url} — ${data.verdict_label} (HTTP ${data.final_status})`);
    } else {
      failedCount += 1;
      console.error(`FAIL  ${url} — ${reasons.join("; ")}`);
    }
  }

  const passed = failedCount === 0;
  setOutput("passed", String(passed));
  setOutput("checked_count", String(urls.length));
  setOutput("failed_count", String(failedCount));

  if (!passed) {
    console.error(`\nIndexGuard release gate failed: ${failedCount}/${urls.length} URL(s) regressed.`);
    process.exit(1);
  }
  console.log(`\nIndexGuard release gate passed: ${urls.length}/${urls.length} URL(s) healthy.`);
}

main().catch((err) => {
  console.error(`IndexGuard unexpected error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
