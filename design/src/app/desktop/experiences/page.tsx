import { redirect } from "next/navigation";

/* Experiences now lives on the Neighborhood page (Kaya, Dec 12: "they should not be 2 separate things"). */
export default function Experiences() {
  redirect("/desktop#explore");
}
