// require('dotenv').config();
// const Groq = require('groq-sdk');
// const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

// const getTodayStr = () => {
//   const n = new Date();
//   return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`;
// };

// const getDayName = (dateStr) => {
//   if (!dateStr) return null;
//   const [y, m, d] = dateStr.split('-').map(Number);
//   return DAYS[new Date(y, m - 1, d).getDay()];
// };

// const callGroq = async (prompt, maxTokens = 300, temperature = 0.3) => {
//   const primaryModel  = process.env.GROQ_MODEL;
//   const fallbackModel = process.env.GROQ_FALLBACK_MODEL;

//   try {
//     const res = await groq.chat.completions.create({
//       model: primaryModel,
//       messages: [{ role: 'user', content: prompt }],
//       max_tokens: maxTokens,
//       temperature,
//     });

//     return res.choices[0]?.message?.content?.trim() || '';

//   } catch (err) {
//     console.error('Primary model failed:', err.message);

//     // 🔁 Fallback model
//     try {
//       console.log('Switching to fallback model...');

//       const res = await groq.chat.completions.create({
//         model: fallbackModel,
//         messages: [{ role: 'user', content: prompt }],
//         max_tokens: maxTokens,
//         temperature,
//       });

//       return res.choices[0]?.message?.content?.trim() || '';

//     } catch (fallbackErr) {
//       console.error('Fallback model also failed:', fallbackErr.message);
//       throw fallbackErr;
//     }
//   }
// };

// exports.getDayName = getDayName;
// exports.DAYS       = DAYS;

// // Generate short notification label with day name
// exports.generateNotifyLabel = async (message, notifDate, reminderDate) => {
//   try {
//     const today   = getTodayStr();
//     const isToday = notifDate === today;
//     const day     = getDayName(notifDate);
//     const prefix  = isToday ? 'Today:' : day ? `${day}:` : '';

//     const result = await callGroq(
//       `Generate a SHORT notification title (max 8 words) for: "${message}"
// ${prefix ? `Start with "${prefix}"` : ''}
// Return ONLY the title. No quotes. No explanation.`,
//       30, 0.3
//     );
//     return result || `${day || 'Upcoming'} Reminder`;
//   } catch { return 'Reminder Alert'; }
// };

// // Full AI analysis for reminder
// exports.analyseReminderFull = async (message, date, location, userLat, userLng) => {
//   try {
//     const day = date ? getDayName(date) : null;
//     const locInfo = userLat ? `User location: lat=${userLat}, lng=${userLng}` : '';

//     const raw = await callGroq(
//       `Analyse this reminder and return ONLY valid JSON (no markdown):
// Reminder: "${message}"
// Date: ${date || 'none'}${day ? ` (${day})` : ''}
// Location: ${location || 'none'}
// ${locInfo}

// {
//   "category": "Health|Finance|Work|Personal|Family|Shopping|Travel|Education|Fitness|Other",
//   "priority": 1-10,
//   "priority_reason": "one sentence",
//   "is_outdoor": true/false,
//   "location_name": "extracted location or null",
//   "insight": "2 helpful sentences, practical advice, under 60 words",
//   "ai_comment": "helpful general comment about this reminder — weather suggestion, preparation tip, nearby place info, health advice. Be specific and useful. Under 80 words.",
//   "day_of_week": "${day || 'null'}"
// }`,
//       300, 0.3
//     );
//     const clean = raw.replace(/```json|```/g, '').trim();
//     return JSON.parse(clean);
//   } catch (err) {
//     console.error('analyseReminderFull error:', err.message);
//     return {
//       category: 'Personal', priority: 5, is_outdoor: false,
//       location_name: null, insight: null, ai_comment: null,
//     };
//   }
// };

// // Parse voice/typed text to reminder fields — multilingual
// exports.parseReminderText = async (text) => {
//   try {
//     const today    = getTodayStr();
//     const now      = new Date();
//     const nowTime  = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
//     const todayDay = DAYS[now.getDay()];

//     // Calculate next weekday dates
//     const getNextWeekday = (dayName) => {
//       const days = { sunday:0,monday:1,tuesday:2,wednesday:3,thursday:4,friday:5,saturday:6 };
//       const target = days[dayName.toLowerCase()];
//       if (target === undefined) return null;
//       const d = new Date();
//       d.setDate(d.getDate() + ((target - d.getDay() + 7) % 7 || 7));
//       return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
//     };

//     // Tomorrow date
//     const tmr = new Date();
//     tmr.setDate(tmr.getDate() + 1);
//     const tomorrowStr = `${tmr.getFullYear()}-${String(tmr.getMonth()+1).padStart(2,'0')}-${String(tmr.getDate()).padStart(2,'0')}`;

//     const raw = await callGroq(
//       `You are a multilingual reminder parser. Extract reminder details from text in ANY language (Tamil, English, Hindi, Telugu, Tanglish, Hinglish, mixed).

// Text: "${text}"
// Today: ${today} (${todayDay})
// Tomorrow: ${tomorrowStr}
// Current time: ${nowTime}

// Rules:
// - "tomorrow"/"நாளை"/"कल"/"రేపు" = ${tomorrowStr}
// - "today"/"இன்று"/"आज"/"ఈరోజు" = ${today}
// - "next Monday" etc = calculate actual YYYY-MM-DD
// - "daily"/"every day"/"தினமும்"/"हर दिन" = DAILY type
// - Convert ALL times to 24h: "3pm"=15:00:00, "9am"=09:00:00, "12pm"=12:00:00, "12am"=00:00:00
// - "evening"="18:00:00", "morning"="09:00:00", "night"="20:00:00", "afternoon"="14:00:00"
// - Extract location from text if mentioned
// - Translate message to clear English

// Return ONLY valid JSON (no markdown, no explanation):
// {
//   "message": "clear English reminder message",
//   "date": "YYYY-MM-DD or null",
//   "time": "HH:MM:SS in 24h or null",
//   "location": "location name or null",
//   "type": "ONCE or DAILY"
// }`,
//       250, 0.1
//     );
//     const clean = raw.replace(/```json|```/g, '').trim();
//     const parsed = JSON.parse(clean);

//     // Validate date format
//     if (parsed.date && !/^\d{4}-\d{2}-\d{2}$/.test(parsed.date)) {
//       parsed.date = null;
//     }
//     // Validate time format
//     if (parsed.time && !/^\d{2}:\d{2}:\d{2}$/.test(parsed.time)) {
//       parsed.time = null;
//     }
//     return parsed;
//   } catch (err) {
//     console.error('parseReminderText error:', err.message);
//     return null;
//   }
// };

// // Parse filter text — multilingual
// exports.parseFilterText = async (text) => {
//   try {
//     const today = getTodayStr();
//     const raw   = await callGroq(
//       `Extract reminder filter criteria from text in ANY language.
// Text: "${text}"
// Today: ${today}

// Return ONLY valid JSON:
// {
//   "filter": "upcoming|today|yesterday|closed|deleted|null",
//   "message": "search keyword or null",
//   "location": "location keyword or null",
//   "type": "ONCE|DAILY|null",
//   "category": "Health|Finance|Work|Personal|Family|Shopping|Travel|Education|Fitness|Other|null",
//   "date_from": "YYYY-MM-DD or null",
//   "date_to": "YYYY-MM-DD or null"
// }`,
//       200, 0.1
//     );
//     const clean = raw.replace(/```json|```/g, '').trim();
//     return JSON.parse(clean);
//   } catch (err) {
//     console.error('parseFilterText error:', err.message);
require('dotenv').config();
const Groq = require('groq-sdk');

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

/* -------------------- DATE HELPERS -------------------- */

const getTodayStr = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`;
};

const getDayName = (dateStr) => {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  return DAYS[new Date(y, m - 1, d).getDay()];
};

/* -------------------- SAFE JSON PARSER -------------------- */

const safeJSONParse = (text) => {
  if (!text) return null;
  try {
    // 1. Try direct parse
    return JSON.parse(text.trim());
  } catch {
    try {
      // 2. Try cleaning typical markdown and whitespace
      const clean = text.replace(/```json|```/g, "").trim();
      return JSON.parse(clean);
    } catch {
      try {
        // 3. Extract JSON object using regex (most robust)
        const match = text.match(/\{[\s\S]*\}/);
        if (match) {
          return JSON.parse(match[0]);
        }
      } catch {
        return null;
      }
    }
  }
  return null;
};

/* -------------------- GROQ CALL (WITH FALLBACK + TIMEOUT + RETRY) -------------------- */
const callGroq = async (prompt, maxTokens = 300, temperature = 0.3) => {
  const primaryModel  = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
  const fallbackModel = process.env.GROQ_FALLBACK_MODEL || "llama-3.1-8b-instant";

  const makeCall = async (model) => {
    if (!model) throw new Error("Model is undefined");

    return await Promise.race([
      groq.chat.completions.create({
        model,
        messages: [
          { role: "system", content: "Return valid JSON or text only" },
          { role: "user", content: prompt }
        ],
        max_tokens: maxTokens,
        temperature,
      }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Groq timeout")), 5000)
      )
    ]);
  };

  try {
    const res = await makeCall(primaryModel);
    return res.choices[0]?.message?.content?.trim() || '';
  } catch (err) {
    const isRateLimit = err.status === 429 || (err.message && err.message.includes('429')) || (err.message && err.message.includes('rate_limit'));
    
    if (isRateLimit) {
      console.warn(`⏳ Groq Rate Limit (429) primary hit. Skipping retries for speed.`);
    } else {
      console.error(`❌ Primary model failed:`, err.message);
    }

    try {
      const res = await makeCall(fallbackModel);
      return res.choices[0]?.message?.content?.trim() || '';
    } catch (fallbackErr) {
      const fallbackIsRateLimit = fallbackErr.status === 429 || (fallbackErr.message && fallbackErr.message.includes('429'));
      if (!fallbackIsRateLimit) {
        console.error('❌ Fallback model also failed:', fallbackErr.message);
      }
      return '';
    }
  }
};

/* -------------------- LANGUAGE MAP -------------------- */
const LANG_NAMES = {
  en: 'English',
  ta: 'Tamil',
  tanglish: 'Tanglish (Tamil written in English script)',
  hi: 'Hindi',
  hinglish: 'Hinglish (Hindi written in English script)',
};

/* -------------------- EXPORTS -------------------- */

exports.getDayName = getDayName;
exports.DAYS = DAYS;

/* -------------------- NOTIFICATION LABEL -------------------- */

exports.generateNotifyLabel = async (message, notifDate) => {
  try {
    const today = getTodayStr();
    const isToday = notifDate === today;
    const day = getDayName(notifDate);
    const prefix = isToday ? 'Today:' : day ? `${day}:` : '';

    const result = await callGroq(
      `Generate a SHORT notification title (max 8 words) for: "${message}"
${prefix ? `Start with "${prefix}"` : ''}
Return ONLY text.`,
      30, 0.3
    );

    return result || `${day || 'Upcoming'} Reminder`;
  } catch {
    return 'Reminder Alert';
  }
};

/* -------------------- FULL ANALYSIS -------------------- */

exports.analyseReminderFull = async (message, date, location, language = 'en') => {
  try {
    const day = date ? getDayName(date) : null;
    const langName = LANG_NAMES[language] || 'English';

    const raw = await callGroq(
      `Analyze the following reminder carefully. Return ONLY valid JSON:
Reminder: "${message}"
Date: ${date || 'none'} (${day || ''})
Location: ${location || 'none'}

CRITICAL GUIDELINES:
1. Respond ENTIRELY in the same language as the reminder message. Do NOT translate to English unless asked.
2. Provide a highly situational "insight" focused on expected **Traffic**, **Weather**, or physical **Checkpoints/Prep** required.
3. The "ai_comment" must clearly list out structural preparation steps related to the task.

{
  "category": "Health|Finance|Work|Personal|Family|Shopping|Travel|Education|Fitness|Other",
  "priority": 1-10,
  "is_outdoor": true/false,
  "location_name": "string or null",
  "insight": "e.g. 'Expect 20m traffic delays near downtown. Grab an umbrella.'",
  "ai_comment": "e.g. '1. Bring your ID  2. Download the tickets offline  3. Check commute time prior'"
}`,
      250, 0.3
    );

    const parsed = safeJSONParse(raw);
    if (!parsed) throw new Error("Invalid JSON");

    return parsed;

  } catch (err) {
    console.error('analyseReminderFull error:', err.message);
    return {
      category: 'Personal',
      priority: 5,
      is_outdoor: false,
      location_name: null,
      insight: null,
      ai_comment: null,
    };
  }
};

/* -------------------- PARSE REMINDER -------------------- */

exports.parseReminderText = async (text, localDateStr = null, localTimeStr = null, language = 'en') => {
  try {
    const today = localDateStr || getTodayStr();
    const now = new Date();
    const nowTime = localTimeStr || `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
    
    // Quick empty check for just "Remind me"
    const trimmed = text.toLowerCase().trim();
    if (trimmed === 'remind me' || trimmed === 'remind us') {
      return { is_empty: true };
    }

    const [y, m, d] = today.split('-').map(Number);
    const todayDay = DAYS[new Date(y, m - 1, d).getDay()];
    
    // Tomorrow date
    const tmr = new Date(y, m - 1, d);
    tmr.setDate(tmr.getDate() + 1);
    const tomorrowStr = `${tmr.getFullYear()}-${String(tmr.getMonth()+1).padStart(2,'0')}-${String(tmr.getDate()).padStart(2,'0')}`;

    const langName = LANG_NAMES[language] || 'English';

    const raw = await callGroq(
      `Extract reminder details strictly returning ONLY valid JSON format.
CRITICAL RULES:
1. "message": Extract ONLY the core task (e.g., "Buy Milk"). NEVER include "Remind me to", "Can you", or conversational fillers.
2. "category": Predict the best category from: Health, Finance, Work, Personal, Family, Shopping, Travel, Education, Fitness, Other.
3. "date": Calculate the absolute YYYY-MM-DD. "tomorrow" is ${tomorrowStr}, "today" is ${today}.
4. "time": Extract the EXACT 24-hour HH:MM:SS format (e.g. "17:00:00"). If a time (morning, evening, tonight, 5pm) is mentioned, DO NOT return null.
5. "type": "DAILY" if repeating (e.g. "every day"), "ONCE" otherwise.
6. "detected_language": Identify the language of the task (e.g., "English", "Tamil", "Hindi"). Strip "Remind me" before analyzing.

Context to help calculate dates mathematically:
- Current Text: "${text}"
- Today's Date: ${today} (${todayDay})
- Tomorrow's Date: ${tomorrowStr}
- Current Time (24h): ${nowTime}

Return ONLY valid JSON (no markdown):
{
  "message": "the clean task description",
  "category": "category name",
  "date": "YYYY-MM-DD",
  "end_date": "YYYY-MM-DD or null",
  "time": "HH:MM:SS",
  "location": "location or null",
  "type": "ONCE or DAILY",
  "priority": 1-10,
  "detected_language": "language name"
}`,
      300, 0.1
    );

    const parsed = safeJSONParse(raw);

    const cleanMessage = (str) => {
      let m = (str || '').replace(/^(can you )?remind (me|us) (to|about|of|that)?\s*/i, '').trim();
      if (m.length > 0) m = m.charAt(0).toUpperCase() + m.slice(1);
      return m || str; // fallback to original if completely empty
    };

    const extractTimeFallback = (str) => {
      const lower = (str || '').toLowerCase();
      // Match 12h: "5pm", "10:30 am", "5:30.pm.", "10:15.p.m."
      const match12 = lower.match(/\b(1[0-2]|[1-9])([:.)][0-5][0-9])?(\.)?\s*(am|pm|a\.m\.|p\.m\.)/);
      if (match12) {
        let h = parseInt(match12[1], 10);
        let m = (match12[2] || '00').replace(/[:.)]/g, '');
        const isPM = match12[4].includes('p');
        if (isPM && h !== 12) h += 12;
        if (!isPM && h === 12) h = 0;
        return `${String(h).padStart(2, '0')}:${m}:00`;
      }
      // Match "6 in the evening", "6 in the morning"
      const matchEvening = lower.match(/\b([1-9]|1[0-2])\s+(in|at)?\s+(the\s+)?(morning|evening|afternoon|night)\b/);
      if (matchEvening) {
        let h = parseInt(matchEvening[1], 10);
        const tod = matchEvening[4];
        if ((tod === 'evening' || tod === 'night' || tod === 'afternoon') && h < 12) h += 12;
        if (tod === 'morning' && h === 12) h = 0;
        return `${String(h).padStart(2, '0')}:00:00`;
      }
      // Match "at 5", "at 17:30"
      const matchAt = lower.match(/\bat\s+([01]?[0-9]|2[0-3])(:[0-5][0-9])?\b/);
      if (matchAt) {
        let h = parseInt(matchAt[1], 10);
        let m = matchAt[2] ? matchAt[2].replace(':', '') : '00';
        return `${String(h).padStart(2, '0')}:${m}:00`;
      }
      // Match "5 o'clock"
      const matchOclock = lower.match(/\b([1-9]|1[0-2])\s*o'clock\b/);
      if (matchOclock) {
        let h = parseInt(matchOclock[1], 10);
        return `${String(h).padStart(2, '0')}:00:00`;
      }
      return null;
    };

    if (!parsed) {
      return {
        message: cleanMessage(text),
        date: null,
        end_date: null,
        time: extractTimeFallback(text),
        location: null,
        type: "ONCE"
      };
    }

    if (parsed.message) {
      parsed.message = cleanMessage(parsed.message);
    }
    
    // Aggressive Override & Normalization: 
    // If the time is messy (e.g. 10:15.p.m.) or missing, fix it now.
    const finalTime = parsed.time || extractTimeFallback(text);
    if (finalTime) {
      // Re-run through extractTimeFallback to ensure a clean HH:MM:SS format
      const clean = extractTimeFallback(finalTime) || extractTimeFallback(text);
      if (clean) parsed.time = clean;
    }

    return parsed;

  } catch (err) {
    console.error('parseReminderText error:', err.message);
    return null;
  }
};

/* -------------------- FILTER PARSER -------------------- */

exports.parseFilterText = async (text, localDateStr) => {
  try {
    const raw = await callGroq(
      `Extract filter JSON from the following request.
"Today is: ${localDateStr || 'Unknown'}"
"${text}"

Return ONLY valid JSON matching this exact structure (use null if a field is not mentioned):
{
  "type": "ONCE or DAILY",
  "keyword": "search term for the message",
  "date": "YYYY-MM-DD",
  "category": "e.g. Health, Work"
}`,
      150, 0.1
    );

    return safeJSONParse(raw);

  } catch {
    return null;
  }
};

/* -------------------- TIME SUGGESTION -------------------- */

exports.suggestBestTime = async (history, language = 'en') => {
  try {
    const langName = LANG_NAMES[language] || 'English';
    const raw = await callGroq(
      `Given this past reminder completion history: ${JSON.stringify(history)}
Suggest the best time for a new daily reminder.

IMPORTANT: The "reason" field MUST be written in ${langName}.

Return ONLY valid JSON:
{
  "suggested_time": "HH:MM",
  "reason": "Short explanation in ${langName}",
  "peak_hours": ["HH:MM", "HH:MM"]
}`,
      150, 0.2
    );
    return safeJSONParse(raw) || { suggested_time: '09:00:00', reason: 'Morning is a great start.', peak_hours: ['09:00'] };
  } catch {
    return { suggested_time: '09:00:00', reason: 'Morning is a great start.', peak_hours: ['09:00'] };
  }
};

/* -------------------- GENERAL CONTEXT -------------------- */
exports.getGeneralContext = async (message, location, language = 'en') => {
  try {
    const langName = LANG_NAMES[language] || 'English';
    const raw = await callGroq(
      `Analyze the following reminder to provide a helpful, highly accurate Smart Context that is easy to understand. Provide realistic expectations (e.g., preparation steps, travel, weather impacts, or precise actionable tips).
Reminder: "${message}"
Location: ${location || 'none'}

CRITICAL FORMAT: Return exactly 5 highly detailed, understandable, and relatable bullet points using "• " as the bullet character. Each point MUST be a fully complete grammatical sentence. DO NOT cut off mid-sentence.
IMPORTANT: Respond ENTIRELY in the same language as the reminder message. Do NOT explain what language was detected. Do not include intros or outros. Return ONLY the 5 bullet points.`,
      600, 0.5
    );
    return raw || "Stay prepared and have a great time!";
  } catch {
    return "Stay prepared and have a great time!";
  }
};

/* -------------------- AI SUGGESTION FOR CREATE SCREEN -------------------- */
exports.generateSuggestion = async (message, date, time, location, language = 'en') => {
  try {
    const langName = LANG_NAMES[language] || 'English';
    const raw = await callGroq(
      `User is creating a reminder: "${message}"
Date: ${date || 'Unknown'}
Time: ${time || 'Unknown'}
Location: ${location || 'Unknown'}

Write highly specific, relatable, and accurate suggestions fulfilling the user's task.
- Detail exactly what to prepare for THIS specific activity
- Foresee potential obstacles and give practical, understandable advice
- Make the advice directly actionable based on the specific context of their message

CRITICAL FORMAT: Return exactly 5 detailed bullet points (using "• ") containing helpful, fulfilled advice. Each point MUST be a fully complete grammatical sentence. DO NOT cut off mid-sentence.
IMPORTANT: Respond ENTIRELY in the same language as the reminder message. Do NOT explain what language was detected. Return ONLY the bullet points, no intros or outros.`,
      600, 0.5
    );
    return raw || null;
  } catch {
    return null;
  }
};

/* -------------------- WEEKLY DIGEST -------------------- */
exports.generateWeeklyDigest = async (userName, completed, missed, upcoming, language = 'en') => {
  try {
    const langName = LANG_NAMES[language] || 'English';
    const compStr = completed.map(c => c.message).join(', ') || 'None';
    const missStr = missed.map(m => m.message).join(', ') || 'None';
    const upStr   = upcoming.map(u => u.message).join(', ') || 'None';

    const raw = await callGroq(
      `Write a short, encouraging weekly summary for ${userName}.
Completed: ${compStr}
Missed: ${missStr}
Upcoming: ${upStr}

IMPORTANT: Respond ENTIRELY in ${langName}. Do not use English.

Keep it friendly, max 3-4 sentences. Include a tip for the upcoming week based on what they missed or have coming up.
Return ONLY the text.`,
      250, 0.6
    );
    return raw || `Great work this week, ${userName}! Stay prepared for what's coming next.`;
  } catch {
    return `Great work this week, ${userName}! Stay prepared for what's coming next.`;
  }
};

/* -------------------- WEATHER ANALYSIS -------------------- */
exports.analyseWeatherForReminder = async (message, location, forecastStr, language = 'en') => {
  try {
    const langName = LANG_NAMES[language] || 'English';
    const raw = await callGroq(
      `Return ONLY valid JSON.
Reminder: "${message}" matches Location: "${location}".
Forecast: ${forecastStr}

IMPORTANT: Detect the language of the reminder message "${message}". The "advice" field MUST be written in that EXACT SAME language.

Determine if the weather affects this activity.
{
  "affected": true/false,
  "severity": "none|low|med|high",
  "advice": "short weather advice in the detected language"
}`,
      150, 0.2
    );
    return safeJSONParse(raw) || { affected: false, severity: 'none', advice: null };
  } catch {
    return { affected: false, severity: 'none', advice: null };
  }
};

/* -------------------- LOCATION COMMENT -------------------- */
exports.getLocationComment = async (message, locationStr, userLat, userLng, distanceKm, language = 'en') => {
  try {
    const langName = LANG_NAMES[language] || 'English';
    const raw = await callGroq(
      `The user is ${distanceKm.toFixed(1)} km from "${locationStr}".
Reminder: "${message}"

IMPORTANT: Detect the language of the reminder message "${message}". Respond ENTIRELY in that EXACT SAME language.

Are they close enough to do this right now? If yes, give a very short 1-sentence push. If no, say nothing (return empty).
Return ONLY the text response.`,
      100, 0.3
    );
    return raw || null;
  } catch { return null; }
};

/* -------------------- AI CHATBOT WITH DB CONTEXT -------------------- */
exports.chatWithContext = async (userMessage, reminders, userName, localDateStr = null, localTimeStr = null, language = 'en') => {
  try {
    const langName = LANG_NAMES[language] || 'English';
    const upcomingCount = reminders.filter(r => !r.closed && !r.deleted).length;
    const closedCount = reminders.filter(r => r.closed).length;
    const todayStr = localDateStr || getTodayStr();
    const todayReminders = reminders.filter(r => r.reminder_date && r.reminder_date.startsWith(todayStr) && !r.deleted);
    const categories = {};
    reminders.filter(r => !r.deleted).forEach(r => {
      const cat = r.category || 'Personal';
      categories[cat] = (categories[cat] || 0) + 1;
    });

    const summaryText = `
User: ${userName}
Total active reminders: ${upcomingCount}
Total closed: ${closedCount}
Today's reminders: ${todayReminders.length} — ${todayReminders.slice(0,5).map(r => `"${r.message}" (ID: ${r.id}) at ${r.reminder_time}`).join(', ') || 'none'}
Categories: ${Object.entries(categories).map(([k,v]) => `${k}(${v})`).join(', ')}
Recent reminders: ${reminders.slice(0,10).map(r => `"${r.message}" (ID: ${r.id}) [${r.reminder_type}] ${r.reminder_date || ''}`).join('; ')}
`;

    const raw = await callGroq(
      `You are a helpful AI assistant for ${userName}.
You can manage their reminders by returning JSON.

Database Context:
${summaryText}

User says: "${userMessage}"
Current Local Time: ${localTimeStr || 'Unknown'}

IMPORTANT: The "reply" field MUST be written ENTIRELY in ${langName}.

If the user wants to MUTATE a reminder (e.g. "Move my Friday meeting to Saturday", "Delete my workout"), figure out the exact target ID from the given Context.
CRITICAL SAFETY RULE: You are ONLY permitted to return a target_id that exists in the database context provided above.
If you intend to DELETE or UPDATE, ask a confirmation question in the reply (e.g. "Are you sure you want to delete 'Medicine'?") and set the action block so the front-end knows to enter confirmation mode.
If the user wants general info (e.g. "What do I have tomorrow?"), answer warmly.

CRITICAL: Return ONLY valid JSON in this exact format:
{
  "reply": "Conversational response in ${langName} answering the user or confirming the action",
  "action": {
    "type": "UPDATE" | "DELETE" | null,
    "target_id": 123 | null,
    "new_date": "YYYY-MM-DD" | null,
    "new_time": "HH:MM:SS" | null
  }
}`,
      300, 0.2
    );
    
    return safeJSONParse(raw) || { reply: "I'm not sure how to help with that. Try asking about your reminders!", action: null };
  } catch (err) {
    console.error('chatWithContext error:', err.message);
    return { reply: "Sorry, I couldn't process that right now. Please try again.", action: null };
  }
};

/* -------------------- SMART CONFLICT RESOLUTION -------------------- */
exports.suggestAlternativeTime = async (conflicts, originalTime, language = 'en') => {
  try {
    const langName = LANG_NAMES[language] || 'English';
    const conflictStr = conflicts.map(c => `"${c.message}" at ${c.reminder_time}`).join(', ');
    const raw = await callGroq(
      `User wanted to schedule a reminder at ${originalTime}, but there are conflicts: ${conflictStr}.
What is the next best available time on the same day? Try to suggest a time at least 30-60 minutes away from existing conflicts.
Respond with ONLY valid JSON:
{
  "new_time": "HH:MM:00",
  "reason": "Short conversational explanation in ${langName} explaining the clash and suggesting the new time. E.g. '10:00 AM overlaps with Dental Appointment. I suggest 11:30 AM instead.'"
}`,
      200, 0.2
    );
    return safeJSONParse(raw);
  } catch (err) {
    console.error('suggestAlternativeTime error:', err.message);
    return null;
  }
};

/* -------------------- SEMANTIC SEARCH -------------------- */
exports.semanticSearchReminders = async (searchQuery, userReminders) => {
  try {
    const listStr = userReminders.map(r => `[ID:${r.id}] Msg:"${r.message}" | Loc:${r.location||'none'} | Cat:${r.category||'none'} | Date:${r.reminder_date||'none'} Time:${r.reminder_time||'none'}`).join('\n');
    const raw = await callGroq(
      `User has the following active reminders:
${listStr}

User is searching for: "${searchQuery}"

Which reminders semantically match the search query? For example, if they search "doctor", match "dentist" or "medical" reminders.
Return ONLY a valid JSON array of integers containing the IDs of matching reminders. If none match, return []. 
Example response: [42, 45]`,
      150, 0.1
    );
    const result = safeJSONParse(raw);
    return Array.isArray(result) ? result : [];
  } catch (err) {
    console.error('semanticSearchReminders error:', err.message);
    return [];
  }
};