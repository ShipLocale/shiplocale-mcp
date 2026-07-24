export const FIELD_TYPES = [
  "Title",
  "Subtitle",
  "Keywords",
  "ShortDescription",
  "Description",
  "PromotionalText",
  "WhatsNew",
  "IapDisplayName",
] as const;

export type FieldType = (typeof FIELD_TYPES)[number];

/** Hard character limits enforced by ShipLocale (FieldLimits.cs). */
export const FIELD_LIMITS: Record<FieldType, number> = {
  Title: 30,
  Subtitle: 30,
  Keywords: 100,
  ShortDescription: 80,
  Description: 4000,
  PromotionalText: 170,
  WhatsNew: 4000,
  IapDisplayName: 45,
};

/** Soft guidance for screenshot overlay text (hard DB cap is 200 chars). */
export const SCREENSHOT_TEXT_GUIDANCE = {
  Headline: 30,
  Caption: 60,
  hardCap: 200,
};
