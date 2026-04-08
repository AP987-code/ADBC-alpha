export type UserRole = 'client' | 'partner' | 'developer' | 'ops';

export type PartnerRole = 'owner' | 'admin' | 'agent' | 'analyst';

export type KycStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export type AccountStatus = 'active' | 'suspended' | 'deleted';

export interface User {
  id: string;
  tenant_id: string;
  email: string | null;
  phone: string | null;
  name: string;
  avatar_url: string | null;
  role: UserRole;
  status: AccountStatus;
  email_verified: boolean;
  phone_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  plan: 'free' | 'starter' | 'growth' | 'enterprise';
  kyc_status: KycStatus;
  status: AccountStatus;
  created_at: string;
  updated_at: string;
}

export interface PartnerMember {
  id: string;
  tenant_id: string;
  user_id: string;
  role: PartnerRole;
  invited_by: string;
  joined_at: string;
}

export interface DeviceSession {
  id: string;
  user_id: string;
  device_id: string;
  device_name: string | null;
  platform: 'ios' | 'android' | 'web';
  last_seen: string;
  created_at: string;
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}
