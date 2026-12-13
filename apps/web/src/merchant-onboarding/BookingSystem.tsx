import bookingSquare from "../../../../prototypes/merchant-onboarding/public/booking/square.png"
import bookingMindbody from "../../../../prototypes/merchant-onboarding/public/booking/mindbody.png"
import bookingResy from "../../../../prototypes/merchant-onboarding/public/booking/resy.png"
import bookingTock from "../../../../prototypes/merchant-onboarding/public/booking/tock.png"
import bookingEventbrite from "../../../../prototypes/merchant-onboarding/public/booking/eventbrite.png"
import bookingAcuity from "../../../../prototypes/merchant-onboarding/public/booking/acuity.png"
import bookingClasspass from "../../../../prototypes/merchant-onboarding/public/booking/classpass.png"
import bookingOpentable from "../../../../prototypes/merchant-onboarding/public/booking/opentable.png"

/** Icons are each service's own site icon, shown next to its name so merchants recognize where the data came from. */
const LOGOS: Record<string, string> = {
  "Square Appointments": bookingSquare,
  Mindbody: bookingMindbody,
  Resy: bookingResy,
  Tock: bookingTock,
  Eventbrite: bookingEventbrite,
  "Acuity Scheduling": bookingAcuity,
  ClassPass: bookingClasspass,
  OpenTable: bookingOpentable,
};

export default function BookingSystem({ name }: { name: string }) {
  const logo = LOGOS[name];
  return (
    <span className="inline-flex items-center gap-1.5">
      {logo && (

        <img src={logo} alt="" className="h-[14px] w-[14px] shrink-0 rounded-[3px] object-contain" />
      )}
      {name}
    </span>
  );
}
