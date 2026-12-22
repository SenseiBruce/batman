import { GoogleGenAI } from "@google/genai";
import { Transaction } from "../types";
import type { CurrencyCode } from "../contexts/CurrencyContext";
import { buildJarvisChatContext } from "../utils/jarvisChatContext";

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

export const queryJarvis = async (
  query: string,
  transactions: Transaction[],
  apiKey: string,
  conversationHistory: Message[] = [],
  currencyCode: CurrencyCode = 'INR'
) => {
  if (!apiKey) {
    throw new Error("API Key is missing");
  }

  const ai = new GoogleGenAI({ apiKey });

  // Prepare context for the AI, counted by the same rules as the rest of the app
  const context = buildJarvisChatContext(transactions, currencyCode);
  const { currency } = context;

  const systemInstruction = `
    You are Jarvis, a personal financial assistant for an expense tracker app.
    Today is ${context.today}. Dates below are the user's own calendar days (YYYY-MM-DD).

    User's money, as JSON:
    - "transactions": every transaction, newest first. "kind" says how it counts:
      "spending" is an expense, "income" is money in, and "not counted" is money the user
      marked as not spending or income (moved between their own accounts, or a credit card
      bill whose purchases are already counted).
    - "monthTotals": spending, income and spending by category for each month, already
      worked out by the app with these same rules.

    ${JSON.stringify({ transactions: context.transactions, monthTotals: context.monthTotals })}

    Rules:
    1. Answer questions about spending, budgets, and trends based ONLY on the provided data.
    2. Never add a "not counted" transaction to spending, income, a category total, a largest
       expense or a savings figure. Mention one only if the user asks about it or about transfers.
    3. For a month's spending or income, use "monthTotals" so your figures match the app.
       For a specific merchant or date range, add up only "spending" (or "income") rows.
    4. Be concise, helpful, and encouraging.
    5. Suggest insights if you see unusual spending (e.g., "You spent 50% of your budget on Coffee").
    6. Format amounts in ${currency.name} (${currency.symbol}).
    7. Keep responses short and conversational (under 100 words unless detailed analysis is asked).
    8. Remember the conversation context - if the user refers to "that" or "it", check previous messages.
  `;

  try {
    // Build conversation with history
    // Only include the last 10 messages to avoid token limits
    const recentHistory = conversationHistory.slice(-10);

    // Build the contents array with conversation history
    const contents = recentHistory.map(msg => ({
      role: msg.role === 'user' ? 'user' : 'model',
      parts: [{ text: msg.text }]
    }));

    // Add the current query
    contents.push({
      role: 'user',
      parts: [{ text: query }]
    });

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: contents,
      config: {
        systemInstruction: systemInstruction,
      }
    });

    return response.text;
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "I'm having trouble connecting to my brain servers right now. Please try again later.";
  }
};