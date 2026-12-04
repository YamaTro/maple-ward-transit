import { validDate, validTime } from "./dates.js";
import { partners } from "./agency.js";

export const route = "Bus #12";
export const stops = ["Maple Ward", "Town Hall", "Public Library"];
export const timetable = [
  ["08:35", "08:45", "09:00"],
  ["09:35", "09:45", "10:00"],
  ["10:35", "10:45", "11:00"],
  ["11:35", "11:45", "12:00"],
];
export const returnTimetable = [
  ["10:15", "10:30", "10:40"],
  ["11:15", "11:30", "11:40"],
  ["12:15", "12:30", "12:40"],
];
export const fare = 200;
export const pass = {
  documents: ["Resident Certificate", "Current student ID or proof of enrollment"],
  opens: "10:20", closes: "12:30", location: "Transit desk at the Public Library stop",
  term: "One month", fee: 2800,
};

export function transitTrip({ date, from, to, earliest, arriveBy, includePass = false }) {
  if (!validDate(date) || !validTime(earliest) || (arriveBy && !validTime(arriveBy))) {
    return { ok: false, reason: "Choose a valid date and time." };
  }
  let start = stops.indexOf(from);
  let end = stops.indexOf(to);
  if (start === end || start < 0 || end < 0) return { ok: false, reason: "Select two different stops on Bus #12." };
  let schedule = timetable;
  if (end < start) {
    schedule = returnTimetable;
    start = stops.length - 1 - start;
    end = stops.length - 1 - end;
  }
  const trip = schedule.find(row => row[start] >= earliest && (!arriveBy || row[end] <= arriveBy));
  return {
    ok: true, date, route, from, to, earliest, arriveBy: arriveBy || null,
    connection: trip ? { departure: trip[start], arrival: trip[end] } : null,
    fare, pass: includePass ? pass : null, agencies: Object.fromEntries(Object.entries(partners).map(([id, peer]) => [id, peer.base])),
  };
}

export function checkDraft({ date, origin }) {
  if (!validDate(date) || !stops.includes(origin)) {
    return { ok: false, reason: "Choose a valid date and a boarding stop." };
  }
  return { ok: true, date, origin, documents: pass.documents, term: pass.term };
}
