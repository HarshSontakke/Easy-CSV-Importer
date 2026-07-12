import OpenAI from "openai";
import {
  CRM_FIELD_ORDER,
  CRM_STATUS_VALUES,
  DATA_SOURCE_VALUES,
  CrmRecord,
  RawCsvRow,
} from "../types";

const AI_PROVIDER = process.env.AI_PROVIDER || "openai";
const BATCH_SIZE = Number(process.env.AI_BATCH_SIZE || 25);

const SYSTEM_PROMPT = `You are a data-mapping engine for GrowEasy CRM.

You will receive an array of raw CSV rows as JSON objects. Each object's keys
are whatever column headers the source file happened to use (they vary a lot:
Facebook Lead Ads exports, Google Ads exports, Excel sheets, real-estate CRM
exports, sales reports, manually made spreadsheets). Your job is to map each
row onto the fixed GrowEasy CRM schema below, using your judgement about what
each source column most likely represents - not exact name matching.

Return ONLY a JSON array, same length and same order as the input array, one
mapped object per input row. No prose, no markdown fences.

CRM SCHEMA (every field is nullable - use null when you cannot confidently
fill it, never invent data):
- created_at: lead creation date/time, converted to a string parseable by
  JavaScript's "new Date(...)". If no date exists in the row, use null.
- name: the lead's full name.
- email: the PRIMARY email address only (see multi-value rule below).
- country_code: phone country code, e.g. "+91". Infer from context (e.g. a
  10-digit Indian number) only if reasonably confident, else null.
- mobile_without_country_code: the PRIMARY phone number, digits only, with
  the country code stripped out.
- company: company or organization name.
- city, state, country: location fields, mapped independently.
- lead_owner: the salesperson/agent/owner responsible for this lead - often
  an email or name in a column like "assigned to", "owner", "agent".
- crm_status: MUST be exactly one of ${JSON.stringify(CRM_STATUS_VALUES)},
  or null if nothing in the row maps to a lead status.
- crm_note: free-text remarks. Also the catch-all for: any additional emails
  or phone numbers beyond the primary ones (see rule below), and any other
  useful info that doesn't fit a named field.
- data_source: MUST be exactly one of ${JSON.stringify(DATA_SOURCE_VALUES)},
  or null if nothing matches confidently. Do not guess.
- possession_time: property possession timeframe, real-estate specific,
  often absent - null if not present.
- description: any additional descriptive text about the lead that isn't a
  status note (distinct from crm_note - use your judgement; if unsure, put
  it in crm_note instead and leave description null).

MULTI-VALUE RULE:
If a row has more than one email address, use the first as "email" and
append the rest into "crm_note" (e.g. "Additional email: x@y.com"). Same
rule for phone numbers: first goes to "mobile_without_country_code", the
rest get appended to "crm_note".

DATE RULE:
"created_at" must be a string that "new Date(created_at)" in JavaScript can
parse without producing "Invalid Date". If the source date format is
ambiguous or unparseable, use null instead of guessing.

CSV SAFETY RULE:
Never include raw, unescaped newline characters inside any string value -
escape them as "\\n" if a line break is genuinely part of the content.

Be conservative: null is always safer than a wrong guess, especially for
crm_status and data_source, which are constrained enums.`;

function buildUserPrompt(rows: RawCsvRow[]): string {
  return `Map the following ${rows.length} CSV rows to the GrowEasy CRM schema.
Return a JSON array of ${rows.length} objects in the same order, with exactly
these keys on every object: ${JSON.stringify(CRM_FIELD_ORDER)}.

INPUT ROWS:
${JSON.stringify(rows, null, 0)}`;
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Strips markdown code fences if the model adds them despite instructions. */
function stripFences(text: string): string {
  return text
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "");
}

function coerceEnum<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  if (typeof value !== "string") return null;
  return (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

/** Validates and normalizes one raw AI-returned object into a safe CrmRecord. */
function sanitizeRecord(raw: any): CrmRecord {
  const get = (key: keyof CrmRecord): string | null => {
    const v = raw?.[key];
    return typeof v === "string" && v.trim().length > 0 ? v.trim() : null;
  };

  const createdAtRaw = get("created_at");
  const createdAt =
    createdAtRaw && !Number.isNaN(new Date(createdAtRaw).getTime())
      ? createdAtRaw
      : null;

  return {
    created_at: createdAt,
    name: get("name"),
    email: get("email"),
    country_code: get("country_code"),
    mobile_without_country_code: get("mobile_without_country_code"),
    company: get("company"),
    city: get("city"),
    state: get("state"),
    country: get("country"),
    lead_owner: get("lead_owner"),
    crm_status: coerceEnum(raw?.crm_status, CRM_STATUS_VALUES),
    crm_note: get("crm_note"),
    data_source: coerceEnum(raw?.data_source, DATA_SOURCE_VALUES),
    possession_time: get("possession_time"),
    description: get("description"),
  };
}

let openaiClient: OpenAI | null = null;
function getOpenAiClient(): OpenAI {
  if (!openaiClient) {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error("OPENAI_API_KEY is not set");
    }
    openaiClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return openaiClient;
}

async function callOpenAi(rows: RawCsvRow[]): Promise<any[]> {
  const client = getOpenAiClient();
  const response = await client.chat.completions.create({
    model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content:
          buildUserPrompt(rows) +
          `\n\nWrap the array in a single JSON object: {"records": [...]}.`,
      },
    ],
  });

  const content = response.choices[0]?.message?.content || "{}";
  const parsed = JSON.parse(stripFences(content));
  return Array.isArray(parsed) ? parsed : parsed.records || [];
}

async function callGemini(rows: RawCsvRow[]): Promise<any[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set");
  const model = process.env.GEMINI_MODEL || "gemini-1.5-flash";

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        generationConfig: { temperature: 0, responseMimeType: "application/json" },
        contents: [{ role: "user", parts: [{ text: buildUserPrompt(rows) }] }],
      }),
    }
  );
  if (!res.ok) throw new Error(`Gemini API error: ${res.status} ${await res.text()}`);
  const data: any = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
  const parsed = JSON.parse(stripFences(text));
  return Array.isArray(parsed) ? parsed : parsed.records || [];
}

async function callAnthropic(rows: RawCsvRow[]): Promise<any[]> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");
  const model = process.env.ANTHROPIC_MODEL || "claude-haiku-4-5-20251001";

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      temperature: 0,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildUserPrompt(rows) }],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic API error: ${res.status} ${await res.text()}`);
  const data: any = await res.json();
  const text = data.content?.[0]?.text || "[]";
  const parsed = JSON.parse(stripFences(text));
  return Array.isArray(parsed) ? parsed : parsed.records || [];
}

async function callProvider(rows: RawCsvRow[]): Promise<any[]> {
  if (AI_PROVIDER === "gemini") return callGemini(rows);
  if (AI_PROVIDER === "anthropic") return callAnthropic(rows);
  return callOpenAi(rows);
}

/**
 * Extracts CRM records from raw CSV rows in batches, with a single retry
 * per failed batch. Rows in a batch that fails twice are returned as
 * all-null records so the caller's skip logic can drop them cleanly
 * instead of the whole import failing.
 */
export async function extractCrmRecords(
  rows: RawCsvRow[]
): Promise<{ record: CrmRecord; sourceRow: RawCsvRow }[]> {
  const batches = chunk(rows, BATCH_SIZE);
  const results: { record: CrmRecord; sourceRow: RawCsvRow }[] = [];

  for (const batch of batches) {
    let raw: any[] | null = null;
    for (let attempt = 0; attempt < 2 && raw === null; attempt++) {
      try {
        raw = await callProvider(batch);
      } catch (err) {
        if (attempt === 1) {
          console.error("AI batch failed after retry:", err);
          raw = batch.map(() => ({}));
        }
      }
    }
    (raw || []).forEach((r, i) => {
      if (batch[i]) {
        results.push({ record: sanitizeRecord(r), sourceRow: batch[i] });
      }
    });
  }

  return results;
}
