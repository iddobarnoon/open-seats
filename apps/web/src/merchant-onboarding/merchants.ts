import heroSupperClub from "../../../../prototypes/merchant-onboarding/public/hero/supper-club.webp"
import scenesRestaurant1 from "../../../../prototypes/merchant-onboarding/public/scenes/restaurant-1.webp"
import scenesRestaurant2 from "../../../../prototypes/merchant-onboarding/public/scenes/restaurant-2.webp"
import heroSupperClubNight from "../../../../prototypes/merchant-onboarding/public/hero/supper-club-night.webp"
import scenesSupperClub1 from "../../../../prototypes/merchant-onboarding/public/scenes/supper-club-1.webp"
import scenesSupperClub2 from "../../../../prototypes/merchant-onboarding/public/scenes/supper-club-2.webp"
import heroYogaStudio from "../../../../prototypes/merchant-onboarding/public/hero/yoga-studio.webp"
import scenesFitness1 from "../../../../prototypes/merchant-onboarding/public/scenes/fitness-1.webp"
import scenesFitness2 from "../../../../prototypes/merchant-onboarding/public/scenes/fitness-2.webp"
import heroPotteryStudio from "../../../../prototypes/merchant-onboarding/public/hero/pottery-studio.webp"
import scenesPotteryShelves from "../../../../prototypes/merchant-onboarding/public/scenes/pottery-shelves.webp"
import scenesPottery2 from "../../../../prototypes/merchant-onboarding/public/scenes/pottery-2.webp"
import heroBathhouse from "../../../../prototypes/merchant-onboarding/public/hero/bathhouse.jpg"
import scenesBathhouse1 from "../../../../prototypes/merchant-onboarding/public/scenes/bathhouse-1.webp"
import scenesBathhouse2 from "../../../../prototypes/merchant-onboarding/public/scenes/bathhouse-2.webp"
import heroSauna from "../../../../prototypes/merchant-onboarding/public/hero/sauna.png"
import scenesSauna1 from "../../../../prototypes/merchant-onboarding/public/scenes/sauna-1.webp"
import scenesSauna2 from "../../../../prototypes/merchant-onboarding/public/scenes/sauna-2.webp"
import heroArtStudio from "../../../../prototypes/merchant-onboarding/public/hero/art-studio.png"
import scenesArt1 from "../../../../prototypes/merchant-onboarding/public/scenes/art-1.webp"
import scenesArt2 from "../../../../prototypes/merchant-onboarding/public/scenes/art-2.webp"
import heroJazzPiano from "../../../../prototypes/merchant-onboarding/public/hero/jazz-piano.webp"
import scenesJazzBand from "../../../../prototypes/merchant-onboarding/public/scenes/jazz-band.webp"
import scenesJazzDance from "../../../../prototypes/merchant-onboarding/public/scenes/jazz-dance.webp"
import heroFashionShow from "../../../../prototypes/merchant-onboarding/public/hero/fashion-show.webp"
import scenesFashion1 from "../../../../prototypes/merchant-onboarding/public/scenes/fashion-1.webp"
import scenesFashion2 from "../../../../prototypes/merchant-onboarding/public/scenes/fashion-2.webp"
import heroComedyStage from "../../../../prototypes/merchant-onboarding/public/hero/comedy-stage.webp"
import scenesComedy1 from "../../../../prototypes/merchant-onboarding/public/scenes/comedy-1.webp"
import scenesComedy2 from "../../../../prototypes/merchant-onboarding/public/scenes/comedy-2.webp"
import heroCookingPasta from "../../../../prototypes/merchant-onboarding/public/hero/cooking-pasta.webp"
import scenesCooking1 from "../../../../prototypes/merchant-onboarding/public/scenes/cooking-1.webp"
import scenesCooking2 from "../../../../prototypes/merchant-onboarding/public/scenes/cooking-2.webp"
import heroDanceHiphop from "../../../../prototypes/merchant-onboarding/public/hero/dance-hiphop.webp"
import scenesDance1 from "../../../../prototypes/merchant-onboarding/public/scenes/dance-1.webp"
import scenesDance2 from "../../../../prototypes/merchant-onboarding/public/scenes/dance-2.webp"

export type MerchantType = {
  id: string;
  /** Rotating word in the hero: "Open Seats for ___" */
  word: string;
  /** Singular noun for estimator copy: "Your ___ could make…" */
  noun: string;
  photo: string;
  alt: string;
  /** Two more photos of this kind of place, for the onboarding intro screens */
  scenes: [{ src: string; alt: string }, { src: string; alt: string }];
  /** Typical full price per seat */
  avgPrice: number;
  /** Share of released seats that typically fill through Open Seats */
  fillRate: number;
  /** Example seat chip shown over the hero photo */
  chip: { title: string; time: string; seats: number };
  /** What Neighborhood OS already knows about a sample merchant of this type */
  sample: { name: string; address: string; bookingSystem: string; since: string };
  /** The merchant's own words: a pottery studio has classes and spots, a jazz club has sets and seats */
  words: { session: string; sessions: string; spot: string; spots: string };
  /** A typical week, as read from their booking system (simulated in this prototype) */
  week: {
    perWeek: number;
    spots: number;
    booked: number;
    /** A few of their lightest sessions; offset is booked spots relative to the typical session */
    rows: { day: string; time: string; name: string; offset: number }[];
  };
};

export const MERCHANT_TYPES: [MerchantType, ...MerchantType[]] = [
  {
    id: "restaurant",
    word: "Restaurants",
    noun: "restaurant",
    photo: heroSupperClub,
    alt: "Friends at a long outdoor dinner table",
    scenes: [
      { src: scenesRestaurant1, alt: "An arched dining room lit by pendant lamps" },
      { src: scenesRestaurant2, alt: "A round dining room set for dinner service" },
    ],
    avgPrice: 65,
    fillRate: 0.62,
    chip: { title: "Chef's counter", time: "Tonight · 8:30 PM", seats: 2 },
    sample: { name: "Osteria Fiume", address: "214 Bedford Ave, Brooklyn, NY", bookingSystem: "Resy", since: "Mar 2025" },
    words: { session: "seating", sessions: "seatings", spot: "seat", spots: "seats" },
    week: {
      perWeek: 14,
      spots: 20,
      booked: 14,
      rows: [
        { day: "Tue", time: "5:30 PM", name: "Early dinner", offset: -2 },
        { day: "Wed", time: "9:00 PM", name: "Late seating", offset: -4 },
        { day: "Thu", time: "5:30 PM", name: "Early dinner", offset: 0 },
        { day: "Sun", time: "8:30 PM", name: "Chef's counter", offset: -3 },
        { day: "Fri", time: "7:30 PM", name: "Prime seating", offset: 4 },
      ],
    },
  },
  {
    id: "supper-club",
    word: "Supper clubs",
    noun: "supper club",
    photo: heroSupperClubNight,
    alt: "Guests reaching for pizza at a candlelit supper club",
    scenes: [
      { src: scenesSupperClub1, alt: "A candlelit dinner table full of plates" },
      { src: scenesSupperClub2, alt: "A long table set under a tall candelabra" },
    ],
    avgPrice: 85,
    fillRate: 0.6,
    chip: { title: "Supper club", time: "Sun · 7:00 PM", seats: 4 },
    sample: { name: "Long Table Supper Club", address: "71 Greenpoint Ave, Brooklyn, NY", bookingSystem: "Tock", since: "Oct 2025" },
    words: { session: "dinner", sessions: "dinners", spot: "seat", spots: "seats" },
    week: {
      perWeek: 4,
      spots: 24,
      booked: 18,
      rows: [
        { day: "Wed", time: "7:30 PM", name: "Pasta night", offset: -6 },
        { day: "Thu", time: "8:00 PM", name: "Natural wine dinner", offset: -3 },
        { day: "Fri", time: "8:00 PM", name: "Holiday supper", offset: 5 },
        { day: "Sun", time: "7:00 PM", name: "Supper club", offset: -4 },
      ],
    },
  },
  {
    id: "fitness",
    word: "Workout studios",
    noun: "studio",
    photo: heroYogaStudio,
    alt: "A person in a warrior pose at a yoga studio",
    scenes: [
      { src: scenesFitness1, alt: "A woman at a reformer in a bright pilates studio" },
      { src: scenesFitness2, alt: "A wood-paneled studio with mats laid out" },
    ],
    avgPrice: 36,
    fillRate: 0.58,
    chip: { title: "Power flow", time: "Tonight · 7:30 PM", seats: 4 },
    sample: { name: "Form & Flow Studio", address: "88 Bleecker St, New York, NY", bookingSystem: "Mindbody", since: "Jan 2026" },
    words: { session: "class", sessions: "classes", spot: "spot", spots: "spots" },
    week: {
      perWeek: 24,
      spots: 16,
      booked: 11,
      rows: [
        { day: "Mon", time: "6:00 AM", name: "Sunrise Flow", offset: -4 },
        { day: "Tue", time: "7:30 PM", name: "Power Flow", offset: -2 },
        { day: "Wed", time: "12:15 PM", name: "Lunch Express", offset: -5 },
        { day: "Thu", time: "7:30 PM", name: "Power Flow", offset: 1 },
        { day: "Sat", time: "9:00 AM", name: "Slow Flow", offset: 4 },
      ],
    },
  },
  {
    id: "pottery",
    word: "Pottery studios",
    noun: "pottery studio",
    photo: heroPotteryStudio,
    alt: "Hands shaping a vase on a pottery wheel",
    scenes: [
      { src: scenesPotteryShelves, alt: "Bowls and glazed cups drying on a studio shelf" },
      { src: scenesPottery2, alt: "A sunlit ceramics studio with shelves of pots" },
    ],
    avgPrice: 55,
    fillRate: 0.66,
    chip: { title: "Wheel throwing", time: "Tomorrow · 6:00 PM", seats: 3 },
    sample: { name: "Greenpoint Clay Studio", address: "123 Franklin St, Brooklyn, NY", bookingSystem: "Square Appointments", since: "Aug 2025" },
    words: { session: "class", sessions: "classes", spot: "spot", spots: "spots" },
    week: {
      perWeek: 18,
      spots: 12,
      booked: 8,
      rows: [
        { day: "Mon", time: "6:00 PM", name: "Wheel throwing", offset: -2 },
        { day: "Tue", time: "10:00 AM", name: "Hand building", offset: -4 },
        { day: "Wed", time: "6:00 PM", name: "Wheel throwing", offset: 0 },
        { day: "Thu", time: "7:30 PM", name: "Glaze night", offset: -3 },
        { day: "Sat", time: "11:00 AM", name: "Intro to the wheel", offset: 3 },
      ],
    },
  },
  {
    id: "bathhouse",
    word: "Bathhouses",
    noun: "bathhouse",
    photo: heroBathhouse,
    alt: "A person floating in a candlelit bathhouse pool",
    scenes: [
      { src: scenesBathhouse1, alt: "Bathers in a steamy hall under arched windows" },
      { src: scenesBathhouse2, alt: "A person resting in a steam room" },
    ],
    avgPrice: 75,
    fillRate: 0.54,
    chip: { title: "Evening soak", time: "Tonight · 9:00 PM", seats: 5 },
    sample: { name: "Tidewater Baths", address: "45 Orchard St, New York, NY", bookingSystem: "Mindbody", since: "Nov 2025" },
    words: { session: "session", sessions: "sessions", spot: "spot", spots: "spots" },
    week: {
      perWeek: 21,
      spots: 20,
      booked: 13,
      rows: [
        { day: "Mon", time: "6:00 PM", name: "Evening soak", offset: -5 },
        { day: "Tue", time: "1:00 PM", name: "Midday soak", offset: -7 },
        { day: "Wed", time: "9:00 PM", name: "Evening soak", offset: -2 },
        { day: "Thu", time: "9:00 PM", name: "Late soak", offset: -4 },
        { day: "Sat", time: "4:00 PM", name: "Weekend soak", offset: 6 },
      ],
    },
  },
  {
    id: "sauna",
    word: "Saunas",
    noun: "sauna",
    photo: heroSauna,
    alt: "A person walking into a wood-lined sauna",
    scenes: [
      { src: scenesSauna1, alt: "Light falling through steam in a wood sauna" },
      { src: scenesSauna2, alt: "Warm light along empty sauna benches" },
    ],
    avgPrice: 48,
    fillRate: 0.52,
    chip: { title: "Sauna + cold plunge", time: "Tonight · 8:00 PM", seats: 2 },
    sample: { name: "Cedar Room Sauna", address: "310 Flatbush Ave, Brooklyn, NY", bookingSystem: "ClassPass", since: "Jun 2026" },
    words: { session: "session", sessions: "sessions", spot: "spot", spots: "spots" },
    week: {
      perWeek: 28,
      spots: 10,
      booked: 6,
      rows: [
        { day: "Mon", time: "7:00 AM", name: "Morning heat", offset: -3 },
        { day: "Tue", time: "8:00 PM", name: "Sauna + cold plunge", offset: -1 },
        { day: "Wed", time: "2:00 PM", name: "Midday session", offset: -4 },
        { day: "Thu", time: "8:00 PM", name: "Sauna + cold plunge", offset: 0 },
        { day: "Sun", time: "10:00 AM", name: "Weekend heat", offset: 4 },
      ],
    },
  },
  {
    id: "art",
    word: "Art studios",
    noun: "art studio",
    photo: heroArtStudio,
    alt: "Painters at easels in a bright studio",
    scenes: [
      { src: scenesArt1, alt: "Brushes and jars of paint on a sunny table" },
      { src: scenesArt2, alt: "A painter reaching for brushes at a work table" },
    ],
    avgPrice: 45,
    fillRate: 0.6,
    chip: { title: "Figure drawing", time: "Thu · 6:30 PM", seats: 6 },
    sample: { name: "Easel House", address: "17 E 16th St, New York, NY", bookingSystem: "Eventbrite", since: "Feb 2026" },
    words: { session: "workshop", sessions: "workshops", spot: "spot", spots: "spots" },
    week: {
      perWeek: 10,
      spots: 14,
      booked: 9,
      rows: [
        { day: "Mon", time: "6:30 PM", name: "Figure drawing", offset: -3 },
        { day: "Tue", time: "7:00 PM", name: "Watercolor basics", offset: -5 },
        { day: "Thu", time: "6:30 PM", name: "Figure drawing", offset: -1 },
        { day: "Fri", time: "7:00 PM", name: "Paint & sip", offset: 4 },
        { day: "Sun", time: "2:00 PM", name: "Open studio", offset: -4 },
      ],
    },
  },
  {
    id: "music",
    word: "Jazz clubs",
    noun: "venue",
    photo: heroJazzPiano,
    alt: "A bassist and pianist playing under a mirrored chandelier in a candlelit room",
    scenes: [
      { src: scenesJazzBand, alt: "A band jamming in a red listening room with round ceiling lights" },
      { src: scenesJazzDance, alt: "A woman in a white dress dancing, blurred, under warm lights" },
    ],
    avgPrice: 40,
    fillRate: 0.7,
    chip: { title: "Late set", time: "Tonight · 10:30 PM", seats: 8 },
    sample: { name: "The Velvet Room", address: "29-12 Ditmars Blvd, Astoria, NY", bookingSystem: "Resy", since: "Sep 2025" },
    words: { session: "set", sessions: "sets", spot: "seat", spots: "seats" },
    week: {
      perWeek: 10,
      spots: 24,
      booked: 16,
      rows: [
        { day: "Mon", time: "8:00 PM", name: "Early set", offset: -6 },
        { day: "Tue", time: "10:30 PM", name: "Late set", offset: -8 },
        { day: "Wed", time: "8:00 PM", name: "Early set", offset: -3 },
        { day: "Thu", time: "10:30 PM", name: "Late set", offset: -2 },
        { day: "Fri", time: "8:00 PM", name: "Early set", offset: 7 },
      ],
    },
  },
  {
    id: "fashion",
    word: "Fashion shows",
    noun: "runway venue",
    photo: heroFashionShow,
    alt: "A model in a lilac satin coat walking a runway past a crowd taking photos",
    scenes: [
      { src: scenesFashion1, alt: "A model walking a dark runway between rows of guests" },
      { src: scenesFashion2, alt: "A model in a lilac satin coat and white sunglasses" },
    ],
    avgPrice: 45,
    fillRate: 0.68,
    chip: { title: "Spring runway", time: "Tonight · 8:00 PM", seats: 12 },
    sample: { name: "North Sixth Runway", address: "88 N 6th St, Brooklyn, NY", bookingSystem: "Eventbrite", since: "Jun 2025" },
    words: { session: "show", sessions: "shows", spot: "seat", spots: "seats" },
    week: {
      perWeek: 5,
      spots: 30,
      booked: 20,
      rows: [
        { day: "Thu", time: "7:00 PM", name: "Emerging designers", offset: -6 },
        { day: "Fri", time: "8:00 PM", name: "Spring runway", offset: 4 },
        { day: "Sat", time: "2:00 PM", name: "Matinee show", offset: -8 },
        { day: "Sat", time: "8:00 PM", name: "Spring runway", offset: 6 },
        { day: "Sun", time: "4:00 PM", name: "Trunk show", offset: -4 },
      ],
    },
  },
  {
    id: "comedy",
    word: "Comedy clubs",
    noun: "comedy club",
    photo: heroComedyStage,
    alt: "A comic laughing into the mic under a spotlight, in front of a cowboy painting and a packed room",
    scenes: [
      { src: scenesComedy1, alt: "A vintage microphone in front of a red curtain" },
      { src: scenesComedy2, alt: "A packed room watching a comic on stage" },
    ],
    avgPrice: 30,
    fillRate: 0.72,
    chip: { title: "Late show", time: "Tonight · 9:30 PM", seats: 6 },
    sample: { name: "The Basement Room", address: "52 Avenue A, New York, NY", bookingSystem: "Eventbrite", since: "Apr 2026" },
    words: { session: "show", sessions: "shows", spot: "seat", spots: "seats" },
    week: {
      perWeek: 8,
      spots: 40,
      booked: 28,
      rows: [
        { day: "Tue", time: "8:00 PM", name: "New material night", offset: -10 },
        { day: "Wed", time: "9:30 PM", name: "Late show", offset: -6 },
        { day: "Thu", time: "8:00 PM", name: "Showcase", offset: -2 },
        { day: "Sat", time: "9:30 PM", name: "Headliner", offset: 10 },
        { day: "Sun", time: "7:00 PM", name: "Sunday showcase", offset: -8 },
      ],
    },
  },
  {
    id: "cooking",
    word: "Cooking classes",
    noun: "cooking school",
    photo: heroCookingPasta,
    alt: "A smiling student holding up fresh pasta ribbons she just cut at a pasta class",
    scenes: [
      { src: scenesCooking1, alt: "People cooking together in a kitchen full of produce" },
      { src: scenesCooking2, alt: "Hands cooking at a stove with limes and peppers" },
    ],
    avgPrice: 95,
    fillRate: 0.6,
    chip: { title: "Handmade pasta", time: "Wed · 6:30 PM", seats: 3 },
    sample: { name: "Salt & Table Kitchen", address: "140 W 30th St, New York, NY", bookingSystem: "Acuity Scheduling", since: "Jul 2025" },
    words: { session: "class", sessions: "classes", spot: "spot", spots: "spots" },
    week: {
      perWeek: 8,
      spots: 12,
      booked: 8,
      rows: [
        { day: "Mon", time: "6:30 PM", name: "Knife skills", offset: -3 },
        { day: "Wed", time: "6:30 PM", name: "Handmade pasta", offset: -2 },
        { day: "Thu", time: "7:00 PM", name: "Dumpling night", offset: 0 },
        { day: "Sat", time: "11:00 AM", name: "Weekend brunch", offset: 3 },
        { day: "Sun", time: "4:00 PM", name: "Bread basics", offset: -4 },
      ],
    },
  },
  {
    id: "dance",
    word: "Dance studios",
    noun: "dance studio",
    photo: heroDanceHiphop,
    alt: "A hip hop class mid-routine, dancers with arms raised in a bright studio",
    scenes: [
      { src: scenesDance1, alt: "A dancer mid-move at a crowded dance night" },
      { src: scenesDance2, alt: "An empty dance studio with barres and mirrors" },
    ],
    avgPrice: 28,
    fillRate: 0.6,
    chip: { title: "Hip-hop basics", time: "Tonight · 7:00 PM", seats: 5 },
    sample: { name: "Floor Nine Dance", address: "9 W 26th St, New York, NY", bookingSystem: "Mindbody", since: "Mar 2026" },
    words: { session: "class", sessions: "classes", spot: "spot", spots: "spots" },
    week: {
      perWeek: 20,
      spots: 24,
      booked: 15,
      rows: [
        { day: "Mon", time: "7:00 PM", name: "Hip-hop basics", offset: -5 },
        { day: "Tue", time: "12:30 PM", name: "Lunch heels", offset: -8 },
        { day: "Wed", time: "8:00 PM", name: "Salsa social", offset: -2 },
        { day: "Thu", time: "7:00 PM", name: "Contemporary", offset: -4 },
        { day: "Sat", time: "11:00 AM", name: "Beginner ballet", offset: 6 },
      ],
    },
  },
];

export type Neighborhood = { name: string; membersWithinMile: number; lat: number; lng: number };

export const NEIGHBORHOODS: [Neighborhood, ...Neighborhood[]] = [
  { name: "Williamsburg", membersWithinMile: 2140, lat: 40.7128, lng: -73.9573 },
  { name: "West Village", membersWithinMile: 1890, lat: 40.7347, lng: -74.0040 },
  { name: "Lower East Side", membersWithinMile: 2310, lat: 40.7168, lng: -73.9861 },
  { name: "Downtown Brooklyn", membersWithinMile: 1720, lat: 40.6928, lng: -73.9879 },
  { name: "Union Square", membersWithinMile: 2480, lat: 40.7359, lng: -73.9906 },
  { name: "Astoria", membersWithinMile: 1260, lat: 40.7644, lng: -73.9235 },
  { name: "Harlem", membersWithinMile: 980, lat: 40.8090, lng: -73.9468 },
  { name: "Long Island City", membersWithinMile: 1430, lat: 40.7447, lng: -73.9485 },
];

/** Open Seats never releases below this share of full price by default. */
export const DEFAULT_FLOOR = 0.7;
const WEEKS_PER_MONTH = 4.3;

/**
 * Open Seats only releases last-minute gaps within the merchant's limits,
 * so only part of a week's open spots ever reach members.
 */
const RELEASE_SHARE = 0.4;

export type WeekInput = { perWeek: number; spots: number; booked: number };

export type Estimate = {
  openPerWeek: number;
  /** Share of open spots Bilt members typically fill */
  fillShare: number;
  seatsFilled: number;
  revenue: number;
  perSeat: number;
  newGuests: number;
};

export const defaultWeek = (type: MerchantType): WeekInput => ({
  perWeek: type.week.perWeek,
  spots: type.week.spots,
  booked: type.week.booked,
});

/**
 * A deliberately simple, explainable model:
 * open spots a week × share members fill × price at the floor × weeks in a month.
 */
export function estimate(type: MerchantType, week: WeekInput, floor: number = DEFAULT_FLOOR): Estimate {
  const openPerWeek = Math.max(0, week.perWeek * (week.spots - week.booked));
  const fillShare = type.fillRate * RELEASE_SHARE;
  const perSeat = Math.round(type.avgPrice * floor);
  const seatsFilled = Math.round(openPerWeek * fillShare * WEEKS_PER_MONTH);
  const revenue = seatsFilled * perSeat;
  // Roughly a third of filled spots are first-time guests who rebook at full price.
  const newGuests = Math.round(seatsFilled * 0.35);
  return { openPerWeek, fillShare, seatsFilled, revenue, perSeat, newGuests };
}

export const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
