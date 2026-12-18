import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

interface CachedTokenEntry {
  user: AuthenticatedUser;
  expiresAt: number;
}

const tokenCache = new Map<string, CachedTokenEntry>();

function getFirebaseWebApiKey(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return parsed.apiKey || null;
  } catch {
    return null;
  }
}

export async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in with Google.' });
    return;
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 4096) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  const cached = tokenCache.get(idToken);
  if (cached && cached.expiresAt > Date.now()) {
    req.user = cached.user;
    next();
    return;
  }

  const apiKey = getFirebaseWebApiKey();
  if (!apiKey) {
    res.status(503).json({ error: 'Firebase configuration is missing on the server.' });
    return;
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );

    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Invalid or expired Firebase session. Please sign in again.' });
      return;
    }

    const data = (await verifyRes.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
      }>;
    };

    const userRecord = data.users?.[0];
    if (!userRecord?.localId) {
      res.status(401).json({ error: 'Unable to verify Firebase account.' });
      return;
    }

    const authenticatedUser: AuthenticatedUser = {
      uid: userRecord.localId,
      email: userRecord.email || '',
      emailVerified: Boolean(userRecord.emailVerified),
    };

    tokenCache.set(idToken, {
      user: authenticatedUser,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });

    if (tokenCache.size > 200) {
      const oldestKey = tokenCache.keys().next().value;
      if (oldestKey) tokenCache.delete(oldestKey);
    }

    req.user = authenticatedUser;
    next();
  } catch (err) {
    console.error('Firebase token verification error:', err);
    res.status(500).json({ error: 'Authentication verification failed.' });
  }
}
