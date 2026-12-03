import { headers } from "next/headers";
import { localDemo } from "@/lib/demo-store";
import { Portal } from "@/components/portal";

export const dynamic = "force-dynamic";
export default async function Home() {
  const host = (await headers()).get("host") ?? "";
  const hostedDemo = process.env.JJS_HOSTED_DEMO === "enabled" && !process.env.NEXT_PUBLIC_SUPABASE_URL;
  const demo = hostedDemo || localDemo(host.replace(/:\d+$/, ""));
  return <Portal demo={demo} hostedDemo={hostedDemo}/>;
}
