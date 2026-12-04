export const agency = {
  "id": "transit",
  "name": "Local Transit",
  "network": "maple_local_transit",
  "samples": [
    "What Bus #12 can I take from Town Hall to the Public Library after 9:20 tomorrow?",
    "How do I prepare a student commuter pass and get a Resident Certificate tomorrow?"
  ],
  "presets": [
    "Find my Bus #12",
    "Prepare a student pass"
  ]
};
export const partners = {
  "town-hall": {
    "label": "Town Hall",
    "base": "https://yamatro.github.io/maple-ward-town-hall/",
    "network": "maple_town_hall",
    "networkUrl": "https://yamatro.github.io/maple-ward-town-hall/maple_town_hall"
  },
  "library": {
    "label": "Public Library",
    "base": "https://maple-ward-library.netlify.app/",
    "network": "maple_public_library",
    "networkUrl": "https://maple-ward-library.netlify.app/maple_public_library"
  }
};
export const callers = [
  "https://yamatro.github.io",
  "https://maple-ward-library.netlify.app"
];
