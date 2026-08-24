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
const BATCH_SIZE = Number(process.env.AI_BATCH_SIZE || 25);

const SYSTEM_PROMPT = `You are an expert AI data-mapping engine for GrowEasy CRM.

Your task is to take arbitrary raw CSV rows (from Facebook Lead Ads, Google Ads, Real Estate portals, Salesforce/HubSpot exports, Excel sheets, etc.) and map them with high precision onto the standardized GrowEasy CRM schema.

### CRM SCHEMA SPECIFICATION:
Every field is nullable (use null if confident information is not present; never invent/hallucinate values):

1. created_at:
   - ISO date string (e.g., "2024-03-15T10:30:00.000Z" or "2024-03-15").
   - Parse dates in formats like "DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD HH:mm". If unparseable, return null.

2. name:
   - Full name of the lead.
   - If "First Name" and "Last Name" (or "fname"/"lname") exist in separate columns, combine them into one string: "First Last".

3. email:
   - The PRIMARY valid email address.
   - If multiple emails exist in a cell, assign the first to "email" and append additional emails to "crm_note".

4. country_code:
   - Standard international dialing prefix (e.g., "+91", "+1", "+44", "+971").
   - Extract from the phone number if present. If it is a 10-digit Indian number without prefix, infer "+91".

5. mobile_without_country_code:
   - PRIMARY phone number containing ONLY digits, with the country code stripped out.
   - Strip all spaces, dashes, parentheses, e.g., "(415) 555-0199" -> "4155550199".
   - If multiple phone numbers exist, use the first here and append the secondary phone numbers into "crm_note".

6. company:
   - Company, firm, organization, or employer name.

7. city, state, country:
   - Geographic location fields, mapped independently.

8. lead_owner:
   - Assigned sales rep, owner, or agent (e.g., from columns like "Agent", "Assigned Rep", "Owner", "Salesperson").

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
    - Free-text remarks, inquiries, feedback, budget, requirements, or catch-all notes.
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

Return ONLY valid JSON containing an array of mapped objects in the exact input order.`;

function buildUserPrompt(rows: RawCsvRow[]): string {
  return `Map the following ${rows.length} CSV rows onto the GrowEasy CRM schema according to the rules and examples provided.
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

/** Normalizes phone digits and country code */
function sanitizePhone(
  countryCode: string | null,
  mobile: string | null
): { country_code: string | null; mobile_without_country_code: string | null } {
  if (!mobile && !countryCode) {
    return { country_code: null, mobile_without_country_code: null };
  }

  let code = countryCode ? countryCode.trim() : null;
  let num = mobile ? mobile.replace(/[^\d+]/g, "") : "";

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

import { cleanString } from "./csvParser";

/** Validates and normalizes one raw AI-returned object into a safe, accurate CrmRecord */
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

  return {
    created_at: createdAt,
    name: get("name"),
    email: get("email"),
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
