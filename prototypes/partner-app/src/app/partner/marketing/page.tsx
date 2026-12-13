import PartnerApp from "../PartnerApp";

export default async function Page({ searchParams }: PageProps<"/partner/marketing">) {
  const sp = await searchParams;
  const studio = typeof sp.studio === "string" ? sp.studio : "studio_kiln";
  const focus = typeof sp.focus === "string" ? sp.focus : undefined;
  return <PartnerApp studioId={studio} tab="marketing" {...(focus ? { focus } : {})} />;
}
