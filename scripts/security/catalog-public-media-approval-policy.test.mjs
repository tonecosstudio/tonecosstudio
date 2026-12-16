import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deriveQuarantineBlockedCatalogModelIds,
  partitionCatalogModelsByQuarantine,
  quarantineBlockedCatalogModelIds,
} from "./catalog-public-media-approval-policy.mjs";

// M8 root fix (2026-12-16): the public catalog load must never write a
// confirmed SpecialSTL model that was not released per-model through
// public-render-approvals.json. These tests pin the derivation and the
// partition the baseline loader applies on export AND on load.

const ZANGIEF = "mdl_00e9f012e7d8987802fb"; // street-fighter-zangief-02
const PENDING = "mdl_1111111111111111";
const RELEASED = "mdl_2222222222222222";
const COMMON = "mdl_3333333333333333";
const RELEASED_KEY = `media/${RELEASED}/img_abc123/card.webp`;

const restrictedFixture = {
  version: 1,
  confirmed: [
    {
      modelId: PENDING,
      slug: "sealed-pending",
      coverStorageKey: `media/${PENDING}/img_abc123/card.webp`,
      replacement: {
        status: "pending_authorized_clean_photo",
        approvedImageStorageKey: null,
      },
    },
    {
      modelId: RELEASED,
      slug: "released-model",
      coverStorageKey: `media/${RELEASED}/img_old999/card.webp`,
      replacement: {
        status: "approved_authorized_render",
        approvedImageStorageKey: RELEASED_KEY,
      },
    },
  ],
};

const approvalEntry = {
  modelId: RELEASED,
  slug: "released-model",
  coverStorageKey: RELEASED_KEY,
  provenance: "tonart-original-render",
  rightsHolder: "Tonart Studio",
  creatorCredit: "Tonart",
  sourceFileRef: "drive:ABCDEFGHIJKLMNOPQRSTUV",
  rightsEvidenceRef: "repo:docs/rights/released-model.md",
  sourceSha256: "a".repeat(64),
  publicationScope: "tonartstudio.com.br",
  ownerApproved: true,
  approvedOn: "2026-12-16",
};
const approvalsFixture = { version: 1, approved: [approvalEntry] };
const noApprovals = { version: 1, approved: [] };

test("real manifests: all 264 confirmed models are blocked while approvals are empty", () => {
  assert.equal(quarantineBlockedCatalogModelIds.size, 264);
  assert.ok(quarantineBlockedCatalogModelIds.has(ZANGIEF));
  assert.deepEqual(
    deriveQuarantineBlockedCatalogModelIds(),
    quarantineBlockedCatalogModelIds,
  );
});

test("confirmed pending model is blocked; per-model approved release is not", () => {
  const blocked = deriveQuarantineBlockedCatalogModelIds(
    restrictedFixture,
    approvalsFixture,
  );
  assert.deepEqual([...blocked], [PENDING]);
});

test("without the approval entry, the releasable model stays blocked too", () => {
  const blocked = deriveQuarantineBlockedCatalogModelIds(
    restrictedFixture,
    noApprovals,
  );
  assert.deepEqual([...blocked].sort(), [PENDING, RELEASED].sort());
});

test("an approval that does not match the recorded replacement fails closed", () => {
  const mismatched = {
    version: 1,
    approved: [{ ...approvalEntry, coverStorageKey: `media/${RELEASED}/img_zzz999/card.webp` }],
  };
  assert.throws(
    () => deriveQuarantineBlockedCatalogModelIds(restrictedFixture, mismatched),
    /specialstl_media_still_quarantined/,
  );
});

test("empty quarantine blocks nothing", () => {
  const blocked = deriveQuarantineBlockedCatalogModelIds(
    { version: 1, confirmed: [] },
    noApprovals,
  );
  assert.equal(blocked.size, 0);
});

test("partition drops only the blocked model (export-path rows)", () => {
  const blockedIds = deriveQuarantineBlockedCatalogModelIds(
    restrictedFixture,
    approvalsFixture,
  );
  const rows = [
    { id: PENDING, slug: "sealed-pending" },
    { id: RELEASED, slug: "released-model" },
    { id: COMMON, slug: "common-model" },
    { id: "tg_0123456789abcdef01234567", slug: "telegram-studio-x" },
  ];
  const { publishable, blocked } = partitionCatalogModelsByQuarantine(rows, blockedIds);
  assert.deepEqual(blocked.map((m) => m.id), [PENDING]);
  assert.deepEqual(
    publishable.map((m) => m.id),
    [RELEASED, COMMON, "tg_0123456789abcdef01234567"],
  );
});

test("partition on stale-export rows (load path) drops the sealed model, keeps the rest", () => {
  // Rows shaped exactly like models.jsonl entries of a pre-fix export:
  // the load path re-partitions them with the real blocked set.
  const rows = [
    { id: ZANGIEF, slug: "street-fighter-zangief-02", telegram_preview: null },
    { id: COMMON, slug: "common-model", telegram_preview: null },
    { id: "org-21828", slug: "vyra-saturn", telegram_preview: null },
  ];
  const { publishable, blocked } = partitionCatalogModelsByQuarantine(rows);
  assert.deepEqual(blocked.map((m) => m.id), [ZANGIEF]);
  assert.deepEqual(publishable.map((m) => m.id), [COMMON, "org-21828"]);
});
