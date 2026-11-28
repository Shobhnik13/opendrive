declare global {
  namespace Express {
    interface Request {
      _user?: {id: number; email: string};
    }
  }
}

export {};
