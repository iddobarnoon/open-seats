/** Icons are each service's own site icon, shown next to its name so merchants recognize where the data came from. */
const LOGOS: Record<string, string> = {
  "Square Appointments": "/booking/square.png",
  Mindbody: "/booking/mindbody.png",
  Resy: "/booking/resy.png",
  Tock: "/booking/tock.png",
  Eventbrite: "/booking/eventbrite.png",
  "Acuity Scheduling": "/booking/acuity.png",
  ClassPass: "/booking/classpass.png",
  OpenTable: "/booking/opentable.png",
};

export default function BookingSystem({ name }: { name: string }) {
  const logo = LOGOS[name];
  return (
    <span className="inline-flex items-center gap-1.5">
      {logo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt="" className="h-[14px] w-[14px] shrink-0 rounded-[3px] object-contain" />
      )}
      {name}
    </span>
  );
}
