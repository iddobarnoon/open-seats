import { listingPool, SIMULATED_HOME } from "@/lib/member";

/** Live listings for the explore map. No Bilt or Claude calls. */
export async function GET() {
  return Response.json({ pool: listingPool(), home: SIMULATED_HOME });
}
