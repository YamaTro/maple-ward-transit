import { stops, transitTrip } from "./services.js";

const text = { type: "string" };
const stop = { type: "string", enum: stops };
export const publicActions = [{
  name: "transit_trip",
  description: "Check exact Bus #12 connection between two stops on an ISO date. Use earliest departure time and optional arriveBy in HH:MM. Set includePass true to read student pass rules and fees as well.",
  inputSchema: {
    type: "object", properties: { date: text, from: stop, to: stop, earliest: text, arriveBy: text, includePass: { type: "boolean" } },
    required: ["date", "from", "to", "earliest"], additionalProperties: false,
  },
  execute: transitTrip,
}];

export const draftAction = {
  name: "student_pass_draft",
  description: "Open a Transit-owned student pass draft for the known date and boarding stop. Use only after an explicit request to open the form. Do not ask for personal details.",
  inputSchema: {
    type: "object", properties: { date: text, origin: stop },
    required: ["date", "origin"], additionalProperties: false,
  },
};

export function registerActions(actions) {
  for (const action of publicActions) actions.register({ ...action, effect: "read" });
}
