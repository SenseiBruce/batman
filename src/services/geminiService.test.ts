import { describe, expect, it, vi } from 'vitest';

const generateContent = vi.fn();

vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn().mockImplementation(() => ({
    models: { generateContent },
  })),
}));

import { queryJarvis } from './geminiService';

describe('queryJarvis', () => {
  it('throws when the API key is missing', async () => {
    await expect(queryJarvis('hi', [], '')).rejects.toThrow('API Key is missing');
  });

  it('returns model text for a spending question', async () => {
    generateContent.mockResolvedValue({ text: 'You spent ₹500 on food.' });
    const result = await queryJarvis('How much on food?', [], 'test-key');
    expect(result).toBe('You spent ₹500 on food.');
  });

  it('tells the model which transactions are not spending or income, in the chosen currency', async () => {
    generateContent.mockResolvedValue({ text: 'ok' });
    await queryJarvis(
      'How much did I spend?',
      [
        { id: '1', amount: 300, type: 'debit', category: 'Food', merchant: 'Cafe', date: '2026-12-10', isManual: true },
        {
          id: '2',
          amount: 40000,
          type: 'debit',
          category: 'Bills',
          merchant: 'Card bill',
          date: '2026-12-11',
          isManual: true,
          isTransfer: true,
        },
      ],
      'test-key',
      [],
      'USD'
    );

    const { config } = generateContent.mock.calls.at(-1)![0];
    const instruction: string = config.systemInstruction;
    expect(instruction).toContain('"merchant":"Card bill","amount":40000,"category":"Bills","kind":"not counted"');
    expect(instruction).toContain('"merchant":"Cafe","amount":300,"category":"Food","kind":"spending"');
    expect(instruction).toContain('"month":"2026-12","spending":300,"income":0');
    expect(instruction).toContain('Format amounts in US Dollar ($)');
    expect(instruction).not.toContain('INR');
  });

  it('returns a fallback string when the client fails', async () => {
    generateContent.mockRejectedValue(new Error('offline'));
    const result = await queryJarvis('How much on food?', [], 'test-key');
    expect(result).toMatch(/trouble connecting/i);
  });
});
