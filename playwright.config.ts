import { defineConfig } from "@playwright/test";

const port = 3100;
const hostedUrl = process.env.JJS_TEST_HOSTED_URL;
export default defineConfig({
  testDir: "./tests", testMatch: hostedUrl ? "**/hosted-demo.spec.ts" : "**/portal.spec.ts", workers: 1, timeout: 60_000,
  outputDir: hostedUrl ? "test-results-hosted" : "test-results",
  use: { baseURL: hostedUrl || "http://127.0.0.1:" + port, channel: process.env.JJS_TEST_BROWSER === "chromium" ? undefined : process.env.JJS_TEST_BROWSER || (process.platform === "win32" ? "msedge" : undefined), trace: "retain-on-failure",
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } },
  webServer: hostedUrl ? undefined : {
    command: "node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port " + port,
    url: "http://127.0.0.1:" + port,
    timeout: 90_000,
    env: { JJS_DEMO_TEST: "true", JJS_DEMO_MODE: "true", NEXT_TELEMETRY_DISABLED: "1" },
  },
});
