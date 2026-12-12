import { describe, expect, it } from "vitest";
import {
  getLocalFallbackAkatsukiPlans,
  getLocalFallbackPaymentRules,
  getLocalFallbackSettings,
  getLocalFallbackShowcase,
  parseLocalFallbackManifest,
} from "./tonart-commercial-fallback";
import manifest from "./tonart-commercial-fallback.json";

type ManifestRecord = Record<string, unknown>;

function baseManifest(): ManifestRecord {
  return JSON.parse(JSON.stringify(manifest)) as ManifestRecord;
}

function withSettings(patch: ManifestRecord): ManifestRecord {
  const raw = baseManifest();
  raw.systemSettings = {
    ...(raw.systemSettings as ManifestRecord),
    ...patch,
  };
  return raw;
}

function withoutSettings(...keys: string[]): ManifestRecord {
  const raw = baseManifest();
  const settings = { ...(raw.systemSettings as ManifestRecord) };
  for (const key of keys) delete settings[key];
  raw.systemSettings = settings;
  return raw;
}

function withPayment(patch: ManifestRecord): ManifestRecord {
  const raw = baseManifest();
  raw.payment = { ...(raw.payment as ManifestRecord), ...patch };
  return raw;
}

function withAkatsuki(patch: ManifestRecord): ManifestRecord {
  const raw = baseManifest();
  const collections = raw.collections as ManifestRecord;
  raw.collections = {
    ...collections,
    akatsuki: { ...(collections.akatsuki as ManifestRecord), ...patch },
  };
  return raw;
}

function withPlans(plans: unknown): ManifestRecord {
  return withAkatsuki({ plans });
}

function withShowcase(showcase: unknown): ManifestRecord {
  const raw = baseManifest();
  raw.showcase = showcase;
  return raw;
}

function firstShowcasePatch(patch: ManifestRecord): ManifestRecord {
  const raw = baseManifest();
  const showcase = [...(raw.showcase as ManifestRecord[])];
  showcase[0] = { ...showcase[0], ...patch };
  return withShowcase(showcase);
}

function firstPlanPatch(patch: ManifestRecord): ManifestRecord {
  const raw = baseManifest();
  const akatsuki = (raw.collections as ManifestRecord)
    .akatsuki as ManifestRecord;
  const plans = [...(akatsuki.plans as ManifestRecord[])];
  plans[0] = { ...plans[0], ...patch };
  return withPlans(plans);
}

describe("TONART commercial fallback — local SSOT (temporary, no Supabase)", () => {
  it("carries the official SSOT values for the ten new keys", () => {
    const settings = getLocalFallbackSettings();
    expect(settings.get("deposit_tier_1_max_price")).toBe(500);
    expect(settings.get("deposit_tier_1_amount")).toBe(50);
    expect(settings.get("deposit_tier_2_max_price")).toBe(1500);
    expect(settings.get("deposit_tier_2_amount")).toBe(100);
    expect(settings.get("deposit_tier_3_amount")).toBe(200);
    expect(settings.get("coins_cashback_base_percent")).toBe(5);
    expect(settings.get("coins_cashback_collector_percent")).toBe(7);
    expect(settings.get("coins_cashback_legend_percent")).toBe(8);
    expect(settings.get("coins_usage_cap_percent")).toBe(40);
    expect(settings.get("coins_plan_bonus_per_piece")).toBe(10);
    expect(settings.size).toBe(10);
    expect(getLocalFallbackSettings()).toBe(settings);
  });

  it("carries the Akatsuki 1/10 plan prices and bonuses", () => {
    expect(getLocalFallbackAkatsukiPlans()).toEqual([
      {
        plan: "avulso",
        pieces: 1,
        price: 300,
        pricePerPiece: 300,
        bonusCoins: 0,
      },
      {
        plan: "trimestral",
        pieces: 3,
        price: 750,
        pricePerPiece: 250,
        bonusCoins: 30,
      },
      {
        plan: "semestral",
        pieces: 6,
        price: 1350,
        pricePerPiece: 225,
        bonusCoins: 60,
      },
      {
        plan: "completa",
        pieces: 12,
        price: 2400,
        pricePerPiece: 200,
        bonusCoins: 120,
      },
    ]);
  });

  it("carries the 8 showcase models with SSOT prices", () => {
    expect(getLocalFallbackShowcase()).toEqual([
      { character: "Wolverine", universe: "marvel", price: 250 },
      { character: "Batman", universe: "dc", price: 250 },
      { character: "Superman", universe: "dc", price: 250 },
      {
        character: "Mulher Maravilha",
        universe: "dc",
        price: 500,
        scale: "1/8",
        heightCm: 29,
      },
      { character: "Kratos", universe: "games", price: 315 },
      { character: "Magneto", universe: "marvel", price: 380 },
      { character: "Professor Xavier", universe: "marvel", price: 490 },
      { character: "Thanos", universe: "marvel", price: 880 },
    ]);
  });

  it("carries the pre-order payment rules (Pix-only entry, 7 days)", () => {
    expect(getLocalFallbackPaymentRules()).toEqual({
      depositMethods: ["pix"],
      remainderMethods: ["pix", "credit_card"],
      settlementDaysAfterReady: 7,
      forfeitConvertsToCoins: true,
    });
  });

  it("accepts the shipped manifest as valid", () => {
    const parsed = parseLocalFallbackManifest(baseManifest());
    expect(parsed.version).toBe(1);
    expect(parsed.akatsukiScale).toBe("1/10");
    expect(parsed.akatsukiPieces).toBe(12);
    expect(parsed.akatsukiPlans).toHaveLength(4);
    expect(parsed.systemSettings.get("deposit_tier_1_amount")).toBe(50);
  });

  it.each([
    ["not a record", null],
    ["wrong version", { ...baseManifest(), version: 2 }],
    ["wrong status", { ...baseManifest(), status: "FINAL" }],
    ["missing systemSettings", { ...baseManifest(), systemSettings: null }],
    ["missing key", withoutSettings("coins_usage_cap_percent")],
    ["string instead of number", withSettings({ deposit_tier_1_amount: "50" })],
    ["tier ceiling inverted", withSettings({ deposit_tier_2_max_price: 500 })],
    ["tier amount above ceiling", withSettings({ deposit_tier_1_amount: 600 })],
    ["cashback above 100", withSettings({ coins_cashback_base_percent: 101 })],
    [
      "collector below base",
      withSettings({
        coins_cashback_base_percent: 8,
        coins_cashback_collector_percent: 7,
      }),
    ],
    [
      "legend below collector",
      withSettings({
        coins_cashback_collector_percent: 9,
        coins_cashback_legend_percent: 8,
      }),
    ],
    [
      "fractional plan bonus",
      withSettings({ coins_plan_bonus_per_piece: 2.5 }),
    ],
    ["missing payment", { ...baseManifest(), payment: null }],
    ["zero settlement days", withPayment({ settlementDaysAfterReady: 0 })],
    [
      "fractional settlement days",
      withPayment({ settlementDaysAfterReady: 7.5 }),
    ],
    [
      "forfeit does not convert",
      withPayment({ forfeitConvertsToCoins: false }),
    ],
    ["empty deposit methods", withPayment({ depositMethods: [] })],
    ["missing collections", { ...baseManifest(), collections: null }],
    ["wrong scale", withAkatsuki({ scale: "1/6" })],
    ["wrong piece count", withAkatsuki({ pieces: 11 })],
    ["wrong plan count", withPlans([])],
    ["plan out of order", firstPlanPatch({ plan: "trimestral" })],
    ["plan piece count not offered", firstPlanPatch({ pieces: 2 })],
    ["plan without price", firstPlanPatch({ price: 0 })],
    ["plan with fractional bonus", firstPlanPatch({ bonusCoins: 0.5 })],
    ["plan bonus off the per-piece rule", firstPlanPatch({ bonusCoins: 5 })],
    [
      "showcase with 7 entries",
      withShowcase((baseManifest().showcase as unknown[]).slice(0, 7)),
    ],
    ["showcase with bad universe", firstShowcasePatch({ universe: "anime" })],
    ["showcase with zero price", firstShowcasePatch({ price: 0 })],
  ])("fails closed on invalid manifest: %s", (_label, raw) => {
    expect(() => parseLocalFallbackManifest(raw)).toThrow(
      "Fallback comercial local inválido",
    );
  });
});
