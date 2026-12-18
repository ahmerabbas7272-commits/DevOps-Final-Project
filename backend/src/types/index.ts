import type { Role } from '@prisma/client';

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  studentId: number | null;
  teacherId: number | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}
