import { redirect } from "next/navigation";

// Results moved into Reports.
export default async function Page({ searchParams }: PageProps<"/partner/results">) {
  const sp = await searchParams;
  redirect(`/partner/reports?studio=${typeof sp.studio === "string" ? sp.studio : "studio_kiln"}`);
}
