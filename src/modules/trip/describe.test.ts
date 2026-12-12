import { describe, expect, it } from "vitest";
import {
  describeTrip,
  parseBudget,
  parseDays,
  parseDietary,
  parseInterests,
  parseMode,
  parseOrigin,
  parseStartDate,
  type DescribeContext,
} from "./describe";

const ctx: DescribeContext = {
  originNames: ["Delhi", "Mumbai", "Leh", "Kaza", "Puri", "Mon", "Shimla", "Kochi"],
  regions: [
    { slug: "ladakh", name: "Ladakh" },
    { slug: "himachal-pradesh", name: "Himachal Pradesh" },
    { slug: "kerala", name: "Kerala" },
    { slug: "delhi", name: "Delhi" },
    { slug: "odisha", name: "Odisha" },
  ],
  cities: [
    { name: "Leh", regionSlug: "ladakh" },
    { name: "Kaza", regionSlug: "himachal-pradesh" },
    { name: "Shimla", regionSlug: "himachal-pradesh" },
    { name: "Kochi", regionSlug: "kerala" },
    { name: "Delhi", regionSlug: "delhi" },
    { name: "Puri", regionSlug: "odisha" },
  ],
  today: "2026-12-11",
};

describe("parseDays", () => {
  it.each([
    ["10 days in the hills", 10],
    ["ten days", 10],
    ["a 5-day trip", 5],
    ["ten quiet days", 10],
    ["a few days", 3],
    ["a couple of relaxed days", 2],
    ["5 nights in Goa", 6],
    ["a week away", 7],
    ["two weeks", 14],
    ["a fortnight", 14],
    ["a long weekend", 3],
    ["just the weekend", 2],
    ["somewhere nice", null],
  ])("%s → %s", (text, days) => expect(parseDays(text)).toBe(days));
});

describe("parseBudget", () => {
  it.each([
    ["about ₹1 lakh", 100000],
    ["1.5 lakhs", 150000],
    ["50k budget", 50000],
    ["Rs. 75,000", 75000],
    ["₹2,50,000", 250000],
    ["budget of 60000", 60000],
    ["my budget is around 20,000", 20000],
    ["budget: approximately 20000", 20000],
    ["20000 rs", 20000],
    ["20,000 budget", 20000],
    ["we can spend under 15000", 15000],
    ["going in 2027 for a week", null],
    ["budget trip, 1500 km by bike", null],
    ["10 days, 3 cities", null],
    ["a 50 km hike", null],
  ])("%s → %s", (text, rupees) => expect(parseBudget(text)).toBe(rupees));
});

describe("parseStartDate", () => {
  const today = "2026-12-11";
  it("resolves a month to its next occurrence", () => {
    expect(parseStartDate("in March", today)).toBe("2027-03-01");
    expect(parseStartDate("going in October", today)).toBe("2027-10-01");
  });
  it("treats the current month as from today", () => {
    expect(parseStartDate("later in December", today)).toBe("2026-12-11");
  });
  it("reads a day and month either way round", () => {
    expect(parseStartDate("from 15 March", today)).toBe("2027-03-15");
    expect(parseStartDate("leaving Jan 3rd", today)).toBe("2027-01-03");
    expect(parseStartDate("on 20 December", today)).toBe("2026-12-20");
  });
  it("does not read 'may' the verb as a month", () => {
    expect(parseStartDate("we may go to the hills", today)).toBeNull();
    expect(parseStartDate("in May", today)).toBe("2027-05-01");
  });
  it("passes an ISO date through", () => {
    expect(parseStartDate("start 2027-04-02", today)).toBe("2027-04-02");
  });
});

describe("parseMode", () => {
  it("finds one stated mode", () => {
    expect(parseMode("by train").mode).toBe("train");
    expect(parseMode("on my Royal Enfield").mode).toBe("bike");
    expect(parseMode("a road trip").mode).toBe("car");
    expect(parseMode("we'll fly").mode).toBe("flight");
  });
  it("leaves it open when several are named", () => {
    const r = parseMode("fly to Delhi then take the train");
    expect(r.mode).toBeNull();
    expect(r.several).toEqual(["flight", "train"]);
  });
});

describe("parseDietary", () => {
  it.each([
    ["vegetarian", "vegetarian"],
    ["pure veg only", "vegetarian"],
    ["we are vegan", "vegan"],
    ["Jain food please", "Jain"],
    ["non-veg is fine", null],
    ["non veg but no pork", "no pork"],
    ["gluten free and vegetarian", "vegetarian, gluten-free"],
    ["veg and non-veg both", null],
  ])("%s → %s", (text, diet) => expect(parseDietary(text)).toBe(diet));
});

describe("parseInterests", () => {
  it("maps everyday words to interests", () => {
    expect(parseInterests("mountains, temples and quiet places")).toEqual(["nature", "culture", "hidden_gem"]);
    expect(parseInterests("street food and old forts")).toEqual(["culture", "food"]);
    expect(parseInterests("relax")).toEqual([]);
  });
});

describe("parseOrigin", () => {
  it("needs a cue — a destination is not a starting point", () => {
    expect(parseOrigin("from Delhi to Leh", ctx.originNames)?.name).toBe("Delhi");
    expect(parseOrigin("I live in Mumbai", ctx.originNames)?.name).toBe("Mumbai");
    expect(parseOrigin("a week in Leh", ctx.originNames)).toBeNull();
  });
  it("does not mistake the dish for the town", () => {
    expect(parseOrigin("from puri and sabzi stalls", ctx.originNames)).toBeNull();
    expect(parseOrigin("from Puri", ctx.originNames)?.name).toBe("Puri");
  });
});

describe("describeTrip", () => {
  it("reads a full description", () => {
    const r = describeTrip(
      "Ten quiet days in the mountains of Himachal from Delhi, vegetarian, about ₹1 lakh, by train in March.",
      { ...ctx, regions: [...ctx.regions, { slug: "himachal-pradesh-alias", name: "Himachal" }] },
    );
    expect(r.prefill).toMatchObject({
      days: 10,
      origin: "Delhi",
      budget: 100000,
      dietary: "vegetarian",
      mode: "train",
      startDate: "2027-03-01",
    });
    expect(r.prefill.interests).toEqual(["nature", "hidden_gem"]);
    expect(r.understood).toMatch(/10 days · from Delhi/);
  });

  it("scopes to the region of a named city, not the origin's", () => {
    const r = describeTrip("a week in Leh from Delhi", ctx);
    expect(r.regionSlug).toBe("ladakh");
    expect(r.prefill.origin).toBe("Delhi");
  });

  it("asks rather than guesses when several states are named", () => {
    const r = describeTrip("Leh and Kochi, two weeks", ctx);
    expect(r.regionSlug).toBeNull();
    expect(r.understood).toMatch(/several states/);
  });

  it("says so when nothing can be read", () => {
    const r = describeTrip("surprise me", ctx);
    expect(r.understood).toMatch(/couldn't pick out/);
  });
});
