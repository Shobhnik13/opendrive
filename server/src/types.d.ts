declare global {
  namespace Express {
    interface Request {
      _user?: {id: number; email: string; scope?: 'read' | 'full'; keyId?: number};
    }
  }
}

export {};
