/** The domain types shared by the Worker, the browser code and the tests. */

export const STATUSES = ['available', 'reserved', 'sold'] as const;
export type LotStatus = (typeof STATUSES)[number];

export const ROLES = ['agent', 'manager'] as const;
export type Role = (typeof ROLES)[number];

export const LANGS = ['en', 'es'] as const;
export type Lang = (typeof LANGS)[number];

/** What a visitor may know about a lot. A sold lot's price is not published. */
export interface PublicLot {
  id: string;
  block: string;
  number: number;
  areaM2: number;
  priceUsd: number | null;
  status: LotStatus;
}

/** What the sales desk sees: the price always, the note, and the version used for optimistic locking. */
export interface AdminLot extends PublicLot {
  priceUsd: number;
  note: string;
  version: number;
  updatedAt: string;
  updatedBy: string | null;
}

export interface PublicState {
  /** Grows by one with every audited change; it is also the ETag. */
  version: number;
  lots: PublicLot[];
}

export type AuditAction = 'status' | 'price' | 'reset';

export interface AuditEntry {
  id: number;
  at: string;
  userName: string;
  lotId: string;
  action: AuditAction;
  from: string;
  to: string;
  note: string;
}

export interface Enquiry {
  id: number;
  at: string;
  lotId: string | null;
  name: string;
  contact: string;
  message: string;
}

export interface SessionUser {
  id: number;
  username: string;
  name: string;
  role: Role;
}

export interface AdminState {
  version: number;
  user: SessionUser;
  lots: AdminLot[];
  audit: AuditEntry[];
  enquiries: Enquiry[];
}

export interface ApiError {
  error: string;
  /** Sent with a 409 so the client can show what the lot is now. */
  current?: AdminLot;
}

export function isStatus(value: unknown): value is LotStatus {
  return typeof value === 'string' && (STATUSES as readonly string[]).includes(value);
}

export function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && (LANGS as readonly string[]).includes(value);
}
