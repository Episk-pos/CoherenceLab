/**
 * Cryptographic utilities for password hashing and token generation
 */

import bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';

const SALT_ROUNDS = 12;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * Generate a secure random device token
 * Format: 32 bytes of randomness encoded as hex (64 characters)
 */
export function generateDeviceToken(): string {
  return randomBytes(32).toString('hex');
}

/**
 * Generate a secure API key
 */
export function generateApiKey(): string {
  return randomBytes(32).toString('base64url');
}
