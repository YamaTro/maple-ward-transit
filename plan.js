import { friendlyDate } from "./dates.js";

const money = amount => new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY" }).format(amount);
const timeToMinutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const form = (agency, name, args) => ({ agency, name, args });

export function makePlan(reads, currentAgency) {
  const valid = reads.filter(call => call.output?.ok);
  const find = (agency, name) => valid.findLast(record => record.agency === agency && record.name === name);
  const hall = find("town-hall", "residency_office")?.output;
  const wasteRecord = find("town-hall", "waste_sticker");
  const waste = wasteRecord?.output;
  const library = find("library", "library_desk")?.output;
  const transit = find("transit", "transit_trip")?.output;
  const plan = { steps: [], fees: [], notices: [], title: "Your visit plan" };
  const add = (title, when, text, documents = [], action = undefined) => {
    plan.steps.push({ title, when, text, documents, action });
  };
  const linkedMorning = currentAgency === "town-hall" && hall && library && transit;
  const sameDay = linkedMorning && hall.date === library.date && hall.date === transit.date;
  const onTime = sameDay && transit.connection && transit.from === "Town Hall" && transit.to === "Public Library"
    && timeToMinutes(transit.connection.departure) >= timeToMinutes(hall.opens) + hall.minutes
    && timeToMinutes(transit.connection.arrival) + 5 <= timeToMinutes(library.firstMorningSlot);
  const slot = onTime ? library.firstMorningSlot : library?.slots.find(value =>
    !sameDay || !transit.connection || timeToMinutes(value) >= timeToMinutes(transit.connection.arrival) + 5);
  const libraryAction = library && slot
    ? form("library", "library_card_draft", { date: library.date, slot }) : undefined;
  const passAction = transit?.pass && form("transit", "student_pass_draft", { date: transit.date, origin: transit.from });
  const wasteText = waste ? ` Buy a ${money(waste.fee)} ${waste.item} sticker at the counter. Put the item out by ${waste.curbBy} on ${friendlyDate(waste.pickup)}.` : "";

  if (hall) {
    add("Town Hall", hall.opens + " · " + friendlyDate(hall.date),
      `Register your address and get your ${hall.certificate}. Allow about ${hall.minutes} minutes.` + wasteText, hall.documents);
    plan.fees.push(["Address registration and certificate", hall.fee]);
  } else if (waste) {
    add("Bulky-waste sticker", friendlyDate(waste.date), wasteText.trim());
  }
  if (waste) {
    plan.fees.push([`Waste sticker · ${waste.ward}`, waste.fee]);
    if (wasteRecord.input.ward === "central") {
      plan.notices.push("The sticker estimate uses Central Maple Ward. Check your district before visiting.");
    }
  }

  if (transit?.connection) {
    const { departure, arrival } = transit.connection;
    add(transit.route, departure + " · " + friendlyDate(transit.date),
      `Board at ${transit.from}. Arrive at ${transit.to} at ${arrival}.`);
    plan.fees.push(["Single-ride bus fare", transit.fare]);
  } else if (transit) {
    plan.notices.push("Transit found no bus that meets the requested stops and times.");
  }

  if (library && slot) {
    const transitAtLibrary = sameDay || (currentAgency === "library" && transit?.date === library.date);
    const canUseTrip = transitAtLibrary && transit.connection;
    const passAtStop = onTime && transit.pass && timeToMinutes(slot) + library.minutes <= timeToMinutes(transit.pass.opens);
    const libraryText = hall ? "Bring the certificate from Town Hall to pick up your library card." : "Bring your Resident Certificate to pick up your library card.";
    const passText = passAtStop
      ? ` Then take the certificate and proof of enrollment to the Transit desk at the Library stop at ${transit.pass.opens} for your student pass.`
      : "";
    const timingText = transitAtLibrary && !canUseTrip
      ? " This pickup time requires a separate way to reach the Library." : "";
    add("Public Library", slot + " · " + friendlyDate(library.date), libraryText + timingText + passText,
      passAtStop ? [...new Set([...library.documents, ...transit.pass.documents])] : library.documents,
      libraryAction);
    plan.fees.push(["Library card", library.fee]);
    if (passAtStop) plan.pass = passAction;
  } else if (library) {
    plan.notices.push("No published library pickup time fits after this bus.");
  }

  if (transit?.pass && !plan.pass) {
    add("Student commuter pass", transit.pass.opens + " · " + friendlyDate(transit.date),
      `Take your documents to the ${transit.pass.location}. The counter closes at ${transit.pass.closes}.`,
      transit.pass.documents, passAction);
  }
  if (transit?.pass) plan.fees.push(["One-month student pass", transit.pass.fee]);
  if (onTime) plan.title = "Morning Action Plan";
  if (linkedMorning && !onTime) {
    plan.notices.push("The returned times have not confirmed a complete morning connection.");
  }
  return plan;
}

export { money };
