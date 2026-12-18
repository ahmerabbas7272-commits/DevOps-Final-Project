import type { Request } from 'express';
import { currentUser } from '../utils/http';

/** Who is making the request, for the audit log. */
export const actorOf = (req: Request) => ({ id: currentUser(req).id, ip: req.ip });
