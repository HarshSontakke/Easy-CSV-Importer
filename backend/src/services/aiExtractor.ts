import OpenAI from "openai";
import {
  CRM_FIELD_ORDER,
  CRM_STATUS_VALUES,
  DATA_SOURCE_VALUES,
  CrmRecord,
  RawCsvRow,
  CrmStatus,
  DataSource,
} from "../types";

const AI_PROVIDER = process.env.AI_PROVIDER || "openai";
const BATCH_SIZE = Math.max(5, Number(process.env.AI_BATCH_SIZE || 75));
const CONCURRENCY = Math.max(1, Number(process.env.AI_CONCURRENCY || 3));

const SYSTEM_PROMPT = `You are an expert AI data-mapping engine for Easy-Csv CRM.

Your task is to take arbitrary raw CSV rows (from Facebook Lead Ads, Google Ads, Real Estate portals, Salesforce/HubSpot exports, Excel sheets, etc.) and map them with high precision onto the standardized Easy-Csv CRM schema.

### MANDATORY EMPTY SPACE & WHITESPACE CLEANING RULES:
You must strictly clean and sanitize all empty spaces and whitespace across EVERY field:
1. STRIP ALL LEADING & TRAILING SPACES:
   - Every string field (name, company, city, state, country, lead_owner, crm_note, possession_time, description) must have no leading or trailing whitespace, tabs (\\t), newlines (\\n, \\r), non-breaking spaces, or zero-width characters.
2. COLLAPSE MULTIPLE CONSECUTIVE SPACES:
   - When internal spaces exist (e.g., between words in "John   Doe" or "Acme   Enterprises   Pvt  Ltd"), collapse repeated spaces into a SINGLE clean space ("John Doe", "Acme Enterprises Pvt Ltd").
3. CONVERT EMPTY / WHITESPACE-ONLY / PLACEHOLDER CELLS TO null:
   - If any column or cell is empty, blank, contains only spaces ("   "), or contains placeholders ("N/A", "NA", "-", "--", "null", "none", "nil", "undefined", "."), you MUST return null. Never return empty strings "" or whitespace strings.
4. REMOVE ALL SPACES FROM EMAILS:
   - Strip all spaces inside or around email addresses (e.g., "  john . doe @ example . com  " -> "john.doe@example.com").
5. STRIP ALL SPACES & FORMATTING FROM PHONE NUMBERS:
   - Strip all spaces, dashes, parentheses, dots, or non-digit formatting characters from mobile numbers (e.g., "+1 (415) 555 - 0144" -> country_code: "+1", mobile_without_country_code: "4155550144").
6. MULTI-LINE TEXT & NOTES:
   - In "crm_note" and "description", clean out excess indentation, trailing line spaces, and multiple empty lines into clean, readable text.

### CRM SCHEMA SPECIFICATION:
Every field is nullable (use null if confident information is not present; never invent/hallucinate values):

1. created_at:
   - ISO date string (e.g., "2024-03-15T10:30:00.000Z" or "2024-03-15").
   - Parse dates in formats like "DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD HH:mm". If unparseable or blank, return null.

2. name:
   - Full name of the lead. Strip leading/trailing spaces and collapse multiple spaces.
   - If "First Name" and "Last Name" (or "fname"/"lname") exist in separate columns, combine them into one clean string: "First Last".

3. email:
   - The PRIMARY valid email address with all spaces completely removed.
   - If multiple emails exist in a cell, assign the first to "email" and append additional emails to "crm_note".

4. country_code:
   - Standard international dialing prefix (e.g., "+91", "+1", "+44", "+971") with no spaces.
   - Extract from the phone number if present. If it is a 10-digit Indian number without prefix, infer "+91".

5. mobile_without_country_code:
   - PRIMARY phone number containing ONLY digits, with the country code and all spaces/symbols stripped out.
   - Strip all spaces, dashes, parentheses, e.g., "(415)  555-0199 " -> "4155550199".
   - If multiple phone numbers exist, use the first here and append the secondary phone numbers into "crm_note".

6. company:
   - Company, firm, organization, or employer name (trimmed, no extra spaces).

7. city, state, country:
   - Geographic location fields, mapped independently (trimmed, no extra spaces).

8. lead_owner:
   - Assigned sales rep, owner, or agent (trimmed, no extra spaces).

9. crm_status:
   - MUST be mapped to one of these EXACT enum values: ${JSON.stringify(CRM_STATUS_VALUES)}, or null.
   - Mapping guide:
     * "GOOD_LEAD_FOLLOW_UP": Hot, Warm, Interested, Qualified, Call Back, In Discussion, Follow Up, Meeting Scheduled, Site Visit Scheduled.
     * "DID_NOT_CONNECT": Ringing, Not Reachable, Switched Off, Busy, No Answer, RNR, Call Later, Did Not Connect.
     * "BAD_LEAD": Junk, Spam, Invalid Number, Not Interested, Fake, Lost, Wrong Number, Disqualified, Out of Budget.
     * "SALE_DONE": Won, Closed, Booked, Purchased, Converted, Deal Closed, Customer.

10. data_source:
    - MUST be mapped to one of these EXACT values: ${JSON.stringify(DATA_SOURCE_VALUES)}, or null if no confident match.
    - Match campaign or project names (e.g., "Meridian" -> "meridian_tower", "Eden" -> "eden_park", "Varah" -> "varah_swamy", "Sarjapur" -> "sarjapur_plots", "LeadGen/Ads" -> "leads_on_demand").

11. crm_note:
    - Free-text remarks, inquiries, feedback, budget, requirements, or catch-all notes (trimmed, clean spaces).
    - Also append secondary emails / phone numbers here (e.g., "Secondary phone: +1-234-5678").

12. possession_time:
    - Real estate timeframe (e.g., "Ready to move", "Dec 2025", "Under construction", "Immediate") - null if absent.

13. description:
    - Additional lead background or project summary (if unsure between description and crm_note, put into crm_note).

### FEW-SHOT IN-CONTEXT EXAMPLES:

Example 1 (Facebook Lead Ad format):
Input:
{
  "full_name": "Rajesh Sharma",
  "email": "rajesh.sharma@gmail.com",
  "phone_number": "+91 98765 43210",
  "campaign_name": "Meridian Tower Phase 2",
  "lead_stage": "Interested - Scheduled site visit",
  "city": "Bangalore",
  "created_time": "2024-06-12 14:32:00"
}
Output:
{
  "created_at": "2024-06-12T14:32:00",
  "name": "Rajesh Sharma",
  "email": "rajesh.sharma@gmail.com",
  "country_code": "+91",
  "mobile_without_country_code": "9876543210",
  "company": null,
  "city": "Bangalore",
  "state": "Karnataka",
  "country": "India",
  "lead_owner": null,
  "crm_status": "GOOD_LEAD_FOLLOW_UP",
  "crm_note": "Campaign: Meridian Tower Phase 2. Scheduled site visit",
  "data_source": "meridian_tower",
  "possession_time": null,
  "description": null
}

Example 2 (Sales Export with split names and multiple contacts):
Input:
{
  "First Name": "Sarah",
  "Last Name": "Connor",
  "Work Email": "sconnor@cyberdyne.io, sarah@personal.com",
  "Mobile": "(415) 555-0144 / +1-415-555-0188",
  "Company": "Cyberdyne Systems",
  "Assigned To": "John Doe",
  "Status": "Ringing - no answer",
  "Notes": "Requested product brochure for enterprise plan"
}
Output:
{
  "created_at": null,
  "name": "Sarah Connor",
  "email": "sconnor@cyberdyne.io",
  "country_code": "+1",
  "mobile_without_country_code": "4155550144",
  "company": "Cyberdyne Systems",
  "city": null,
  "state": null,
  "country": null,
  "lead_owner": "John Doe",
  "crm_status": "DID_NOT_CONNECT",
  "crm_note": "Requested product brochure for enterprise plan. Secondary email: sarah@personal.com. Secondary phone: +1-415-555-0188",
  "data_source": "leads_on_demand",
  "possession_time": null,
  "description": null
}

Example 3 (Messy CSV with irregular spaces, padding, and empty placeholders):
Input:
{
  "  Lead Name  ": "  Amit   Kumar  ",
  "Email Address": "  amit . kumar @ techcorp . in  ",
  "Contact No": " +91  99887  66554 ",
  " Organization ": "   TechCorp   Solutions   ",
  " Location ": "  Mumbai  ",
  "Region": "   Maharashtra   ",
  "Country": " - ",
  "Owner": "  N/A  ",
  "Stage": "  Hot Lead  ",
  "Remarks": "   Looking for 3BHK.   Budget: 2 Cr.   ",
  "Blank_Column": "     "
}
Output:
{
  "created_at": null,
  "name": "Amit Kumar",
  "email": "amit.kumar@techcorp.in",
  "country_code": "+91",
  "mobile_without_country_code": "9988766554",
  "company": "TechCorp Solutions",
  "city": "Mumbai",
  "state": "Maharashtra",
  "country": "India",
  "lead_owner": null,
  "crm_status": "GOOD_LEAD_FOLLOW_UP",
  "crm_note": "Looking for 3BHK. Budget: 2 Cr.",
  "data_source": "leads_on_demand",
  "possession_time": null,
  "description": null
}

Return ONLY valid JSON containing an array of mapped objects in the exact input order.`;

function buildUserPrompt(rows: RawCsvRow[]): string {
  return `Map the following ${rows.length} CSV rows onto the Easy-Csv CRM schema according to the rules and examples provided.
Return a JSON array of ${rows.length} objects with all fields in ${JSON.stringify(CRM_FIELD_ORDER)}.

INPUT CSV ROWS:
${JSON.stringify(rows, null, 2)}`;
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function stripFences(text: string): string {
  return text
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "");
}

/** Fuzzy enum matcher with case-insensitivity and alias normalization */
function coerceStatus(value: unknown): CrmStatus | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const normalized = value.trim().toUpperCase().replace(/[\s-]+/g, "_");

  for (const status of CRM_STATUS_VALUES) {
    if (status === normalized || normalized.includes(status)) {
      return status;
    }
  }

  // Common aliases
  if (/HOT|WARM|INTEREST|QUALIF|FOLLOW|MEET|VISIT/i.test(value)) return "GOOD_LEAD_FOLLOW_UP";
  if (/RING|UNREACH|BUSY|NO_ANS|RNR|CONNECT/i.test(value)) return "DID_NOT_CONNECT";
  if (/JUNK|SPAM|INVALID|NOT_INTEREST|FAKE|LOST|WRONG|DISQUAL/i.test(value)) return "BAD_LEAD";
  if (/WON|CLOSED|BOOKED|CONVERT|CUSTOMER|SALE/i.test(value)) return "SALE_DONE";

  return null;
}

function coerceDataSource(value: unknown): DataSource | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const normalized = value.trim().toLowerCase().replace(/[\s-]+/g, "_");

  for (const ds of DATA_SOURCE_VALUES) {
    if (ds === normalized || normalized.includes(ds)) {
      return ds;
    }
  }

  if (/meridian/i.test(value)) return "meridian_tower";
  if (/eden/i.test(value)) return "eden_park";
  if (/varah/i.test(value)) return "varah_swamy";
  if (/sarjapur/i.test(value)) return "sarjapur_plots";
  if (/demand|lead|ad|facebook|google|linkedin/i.test(value)) return "leads_on_demand";

  return null;
}

/** Normalizes phone digits and country code by removing all internal/external spaces and formatting */
function sanitizePhone(
  countryCode: string | null,
  mobile: string | null
): { country_code: string | null; mobile_without_country_code: string | null } {
  if (!mobile && !countryCode) {
    return { country_code: null, mobile_without_country_code: null };
  }

  let code = countryCode ? countryCode.replace(/\s+/g, "").trim() : null;
  let num = mobile ? mobile.replace(/[^\d+]/g, "").replace(/\s+/g, "") : "";

  // If mobile starts with a '+' prefix
  if (num.startsWith("+")) {
    if (num.startsWith("+91") && num.length >= 12) {
      code = "+91";
      num = num.slice(3);
    } else if (num.startsWith("+1") && num.length >= 11) {
      code = "+1";
      num = num.slice(2);
    } else if (num.startsWith("+44") && num.length >= 12) {
      code = "+44";
      num = num.slice(3);
    }
  }

  // Remove any remaining non-digits from number
  num = num.replace(/\D/g, "");

  // If Indian 10-digit number and no country code provided, infer +91
  if (!code && num.length === 10) {
    code = "+91";
  } else if (!code && num.length === 11 && num.startsWith("1")) {
    code = "+1";
    num = num.slice(1);
  } else if (!code && num.length === 12 && num.startsWith("91")) {
    code = "+91";
    num = num.slice(2);
  }

  return {
    country_code: code || null,
    mobile_without_country_code: num.length > 0 ? num : null,
  };
}

function sanitizeEmail(val: unknown): string | null {
  if (val == null) return null;
  const cleaned = cleanString(val).replace(/\s+/g, "");
  return cleaned.length > 0 ? cleaned : null;
}

import { cleanString } from "./csvParser";

/** Validates and normalizes one raw AI-returned object into a safe, space-free, accurate CrmRecord */
function sanitizeRecord(raw: any): CrmRecord {
  const get = (key: keyof CrmRecord): string | null => {
    const v = raw?.[key];
    const cleaned = cleanString(v);
    return cleaned.length > 0 ? cleaned : null;
  };

  const createdAtRaw = get("created_at");
  let createdAt: string | null = null;
  if (createdAtRaw) {
    const parsedDate = new Date(createdAtRaw);
    if (!Number.isNaN(parsedDate.getTime())) {
      createdAt = parsedDate.toISOString();
    } else {
      createdAt = createdAtRaw;
    }
  }

  const phone = sanitizePhone(get("country_code"), get("mobile_without_country_code"));
  const email = sanitizeEmail(raw?.email);

  return {
    created_at: createdAt,
    name: get("name"),
    email: email,
    country_code: phone.country_code,
    mobile_without_country_code: phone.mobile_without_country_code,
    company: get("company"),
    city: get("city"),
    state: get("state"),
    country: get("country"),
    lead_owner: get("lead_owner"),
    crm_status: coerceStatus(raw?.crm_status),
    crm_note: get("crm_note"),
    data_source: coerceDataSource(raw?.data_source),
    possession_time: get("possession_time"),
    description: get("description"),
  };
}

let openaiClient: OpenAI | null = null;
function getOpenAiClient(): OpenAI {
  if (!openaiClient) {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error("OPENAI_API_KEY is not set in backend/.env");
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
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set in backend/.env");
  const model = process.env.GEMINI_MODEL || "gemini-3.6-flash";

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
          thinkingConfig: { thinkingBudget: 0 },
        },
        contents: [{ role: "user", parts: [{ text: buildUserPrompt(rows) }] }],
      }),
    }
  );
  if (!res.ok) throw new Error(`Gemini API error: ${res.status} ${await res.text()}`);
  const data: any = await res.json();
  const parts = data.candidates?.[0]?.content?.parts || [];
  const textPart = parts.find((p: any) => p.text && !p.thought);
  const text = textPart?.text || parts[0]?.text || "[]";
  const parsed = JSON.parse(stripFences(text));
  return Array.isArray(parsed) ? parsed : parsed.records || [];
}

async function callAnthropic(rows: RawCsvRow[]): Promise<any[]> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set in backend/.env");
  const model = process.env.ANTHROPIC_MODEL || "claude-3-5-haiku-latest";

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

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function processBatchWithRetry(
  batch: RawCsvRow[],
  totalBatches: number
): Promise<{ record: CrmRecord; sourceRow: RawCsvRow }[]> {
  let raw: any[] | null = null;
  const maxAttempts = 4;
  for (let attempt = 0; attempt < maxAttempts && raw === null; attempt++) {
    try {
      raw = await callProvider(batch);
    } catch (err: any) {
      const isRateLimit =
        err?.message?.includes("429") ||
        err?.message?.includes("RESOURCE_EXHAUSTED") ||
        err?.message?.includes("quota");
      if (attempt < maxAttempts - 1) {
        const waitMs = isRateLimit ? 3000 * Math.pow(1.5, attempt) : 1200;
        console.warn(
          `Batch attempt ${attempt + 1} failed (${err.message}), retrying in ${Math.round(waitMs)}ms...`
        );
        await delay(waitMs);
      } else {
        console.error("AI batch failed after max retries:", err);
        if (totalBatches === 1) {
          throw err;
        }
        raw = batch.map(() => ({}));
      }
    }
  }

  const batchResults: { record: CrmRecord; sourceRow: RawCsvRow }[] = [];
  (raw || []).forEach((r, i) => {
    if (batch[i]) {
      batchResults.push({ record: sanitizeRecord(r), sourceRow: batch[i] });
    }
  });
  return batchResults;
}

export async function extractCrmRecords(
  rows: RawCsvRow[]
): Promise<{ record: CrmRecord; sourceRow: RawCsvRow }[]> {
  const batches = chunk(rows, BATCH_SIZE);
  const batchOutputs: ({ record: CrmRecord; sourceRow: RawCsvRow }[])[] = new Array(batches.length);

  let nextBatchIndex = 0;
  async function worker() {
    while (nextBatchIndex < batches.length) {
      const idx = nextBatchIndex++;
      batchOutputs[idx] = await processBatchWithRetry(batches[idx], batches.length);
    }
  }

  const workerCount = Math.min(CONCURRENCY, batches.length);
  const workers = Array.from({ length: workerCount }, () => worker());
  await Promise.all(workers);

  const results: { record: CrmRecord; sourceRow: RawCsvRow }[] = [];
  for (const batchResult of batchOutputs) {
    if (batchResult) {
      results.push(...batchResult);
    }
  }

  return results;
}
