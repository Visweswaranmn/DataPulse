export type AuditActorType = 'user' | 'super_admin' | 'system';

export interface AuditActor {
  _id?:      string;
  fullName?: string;
  email?:    string;
}

export interface AuditLogEntry {
  _id:        string;
  tenantId:   string;
  actorId:    AuditActor | null;
  actorType:  AuditActorType;
  action:     string;
  targetType?: string | null;
  targetId?:   string | null;
  metadata?:   Record<string, unknown>;
  createdAt:  string;
}

export interface AuditActorOption {
  id:       string;
  fullName: string;
  email:    string;
}

export interface AuditFilters {
  action?:   string;
  actorId?:  string;
  fromDate?: string;
  toDate?:   string;
}
