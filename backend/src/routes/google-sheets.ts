import crypto from 'crypto';
import { Router } from 'express';
import { asc, desc, eq } from 'drizzle-orm';
import { getDb, schema } from '../db';
import { requireAdmin } from '../lib/auth';
import { asyncHandler, HttpError } from '../lib/db-errors';

const router = Router();

function base64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getGoogleAccessToken(email: string, privateKey: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64Url(
    JSON.stringify({
      iss: email,
      scope: 'https://www.googleapis.com/auth/spreadsheets',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  const signature = base64Url(signer.sign(privateKey.replace(/\\n/g, '\n')));
  const assertion = `${header}.${claim}.${signature}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new HttpError(502, `Google OAuth token error: ${errText.slice(0, 200)}`);
  }

  const data = (await tokenRes.json()) as { access_token: string };
  return data.access_token;
}

router.post(
  '/sync',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const db = getDb();
    const [settingsRow] = await db
      .select()
      .from(schema.agencySettings)
      .where(eq(schema.agencySettings.id, 1))
      .limit(1);

    const sheetId = settingsRow?.googleSheetId?.trim() || process.env.GOOGLE_SHEET_ID?.trim() || '';
    const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() || '';
    const privateKey = process.env.GOOGLE_PRIVATE_KEY?.trim() || '';

    const [hawkers, bills] = await Promise.all([
      db.select().from(schema.hawkers).orderBy(asc(schema.hawkers.id)),
      db.select().from(schema.dailyBills).orderBy(desc(schema.dailyBills.date)),
    ]);

    if (!sheetId || !clientEmail || !privateKey) {
      const missing: string[] = [];
      if (!sheetId) missing.push('Google Sheet ID (Settings → Integrations)');
      if (!clientEmail) missing.push('GOOGLE_SERVICE_ACCOUNT_EMAIL in backend/.env');
      if (!privateKey) missing.push('GOOGLE_PRIVATE_KEY in backend/.env');

      res.status(400).json({
        synced: false,
        configured: false,
        error: `Google Sheets sync is not configured yet. Missing: ${missing.join(', ')}.`,
        missing,
        readyRecordCounts: {
          hawkers: hawkers.length,
          bills: bills.length,
        },
      });
      return;
    }

    const token = await getGoogleAccessToken(clientEmail, privateKey);

    const hawkerValues = [
      ['ID', 'Name', 'Contact', 'Area', 'Payment Type', 'Status', 'Join Date'],
      ...hawkers.map((h) => [
        h.id,
        h.name,
        h.contact,
        h.area,
        h.paymentType,
        h.status,
        h.joinDate,
      ]),
    ];

    const billValues = [
      ['Bill ID', 'Date', 'Hawker ID', 'Hawker Name', 'Total Bill', 'Payment Type', 'Payment Status', 'WhatsApp Sent'],
      ...bills.map((b) => [
        b.id,
        b.date,
        b.hawkerId,
        b.hawkerName,
        Number(b.totalBill),
        b.paymentType,
        b.paymentStatus,
        b.whatsappSent ? 'Yes' : 'No',
      ]),
    ];

    const updateRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: [
            { range: 'Hawkers!A1', values: hawkerValues },
            { range: 'Bills!A1', values: billValues },
          ],
        }),
      }
    );

    if (!updateRes.ok) {
      const errText = await updateRes.text();
      throw new HttpError(502, `Google Sheets API error: ${errText.slice(0, 200)}`);
    }

    res.json({
      synced: true,
      configured: true,
      sheetId,
      updatedCounts: {
        hawkers: hawkers.length,
        bills: bills.length,
      },
      syncedAt: new Date().toISOString(),
    });
  })
);

export default router;
