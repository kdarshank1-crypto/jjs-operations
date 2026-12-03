import { headers } from "next/headers";
import { localDemo } from "@/lib/demo-store";
import { Portal } from "@/components/portal";

export const dynamic = "force-dynamic";
export default async function Home() {
  const host = (await headers()).get("host") ?? "";
  return <Portal demo={localDemo(host.replace(/:\d+$/, ""))} />;
}
