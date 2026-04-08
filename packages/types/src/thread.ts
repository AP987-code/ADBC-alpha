export type ThreadType = 'inquiry' | 'order' | 'booking' | 'support' | 'consultation';

export type ThreadStatus =
  // inquiry
  | 'open'
  | 'responded'
  // order
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'dispatched'
  | 'delivered'
  // booking
  | 'requested'
  | 'reminder_sent'
  // consultation
  | 'scheduled'
  | 'in_session'
  // support
  | 'in_progress'
  | 'escalated'
  // shared terminal states
  | 'completed'
  | 'cancelled'
  | 'closed'
  | 'resolved';

export type MessageType = 'text' | 'card' | 'form' | 'payment_request' | 'file' | 'status_update';

export type DeliveryStatus = 'sent' | 'delivered' | 'read' | 'failed';

export interface Thread {
  id: string;
  tenant_id: string;
  type: ThreadType;
  status: ThreadStatus;
  client_id: string;
  partner_id: string;
  service_id: string | null;
  title: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  last_message_at: string | null;
}

export interface Message {
  id: string;
  thread_id: string;
  tenant_id: string;
  sender_id: string;
  sender_role: 'client' | 'partner' | 'system';
  type: MessageType;
  content: Record<string, unknown>;
  delivery_status: DeliveryStatus;
  created_at: string;
  edited_at: string | null;
}

export interface TextMessageContent {
  text: string;
}

export interface StatusUpdateContent {
  old_status: ThreadStatus;
  new_status: ThreadStatus;
  reason?: string;
}

// WebSocket events
export interface WsMessagePayload {
  thread_id: string;
  type: MessageType;
  content: Record<string, unknown>;
}

export interface WsDeliveryAck {
  message_id: string;
  status: DeliveryStatus;
}
