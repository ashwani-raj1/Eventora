const topics = [
  [/design systems|product design|ui\/ux|ux design/i, "photo-1586717791821-3f44a563fa4c"],
  [/cloud infrastructure|data center|devops|cloud computing/i, "photo-1558494949-ef010cbdcc31"],
  [/data visualization|analytics|data science/i, "photo-1551288049-bebda4e38f71"],
  [/mobile development|mobile app|android|ios development/i, "photo-1512941937669-90a1b58e7e9c"],
  [/mongodb|database/i, "photo-1544383835-bda2bc66a55d"],
  [/accessibility|inclusive design/i, "photo-1516321318423-f06f85e504b3"],
  [/open source|git workshop/i, "photo-1522071820081-009f0129c71c"],
  [/react|developer tools|programming|software development/i, "photo-1498050108023-c5249f4df085"],
];

const categories = {
  conference: "photo-1540575467063-178a50c2df87",
  workshop: "photo-1573166364839-1bfe9196c23e",
  meetup: "photo-1595419580155-6e6691f102cd",
  webinar: "photo-1516321318423-f06f85e504b3",
  hackathon: "photo-1522071820081-009f0129c71c",
};
const demoSlugs = new Set([
  "build-together-summit-demo",
  "design-systems-workshop-demo",
  "community-demo-night-demo",
]);

export function isSampleEvent(event) {
  return demoSlugs.has(event.slug) || /-sample-[a-f\d]{24}-\d+$/i.test(event.slug ?? "");
}

export function eventStockPhoto(event, width, { categoryOnly = false } = {}) {
  const category = event?.category?.trim().toLowerCase();
  const topicPhoto = categoryOnly
    ? undefined
    : topics.find(([pattern]) => pattern.test(event?.name ?? ""))?.[1];
  const photo =
    topicPhoto || (Object.hasOwn(categories, category) ? categories[category] : categories.conference);
  return "https://images.unsplash.com/" + photo + "?auto=format&fit=crop&w=" + width + "&q=82";
}
