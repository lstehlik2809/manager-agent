import type { SurveyDimensionYear } from "./types";

/** Below this many respondents a score spread can point to individuals, so it is never shown. */
export const MIN_RESPONDENTS_FOR_SPREAD = 5;

export const spreadShown = (row: Pick<SurveyDimensionYear, "respondents">) => row.respondents >= MIN_RESPONDENTS_FOR_SPREAD;
