import PartnerApp from "../PartnerApp";

export default async function Page({ searchParams }: PageProps<"/partner/concierge">) {
  const sp = await searchParams;
  const studio = typeof sp.studio === "string" ? sp.studio : "studio_kiln";
  return <PartnerApp studioId={studio} tab="concierge" />;
}
