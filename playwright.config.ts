import { defineConfig } from "@playwright/test";

const port = 3100;
export default defineConfig({
  testDir: "./tests", testMatch: "**/*.spec.ts", workers: 1, timeout: 60_000,
  use: { baseURL: "http://127.0.0.1:" + port, channel: process.env.JJS_TEST_BROWSER === "chromium" ? undefined : process.env.JJS_TEST_BROWSER || (process.platform === "win32" ? "msedge" : undefined), trace: "retain-on-failure",
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } },
  webServer: {
    command: "node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port " + port,
    url: "http://127.0.0.1:" + port,
    timeout: 90_000,
    env: { JJS_DEMO_TEST: "true", JJS_DEMO_MODE: "true", NEXT_TELEMETRY_DISABLED: "1" },
  },
});
