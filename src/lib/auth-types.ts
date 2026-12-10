import type { Role } from "@/lib/types";

export interface PortalIdentity {
  id: string;
  email: string;
  name: string;
  role: Role;
  department: string | null;
  avatarUrl: string | null;
}

