export interface AuthSessionPayload {
  userId: string;
  email: string;
  username: string;
}

export interface RegisterHostInput {
  fullName: string;
  email: string;
  username: string;
  password: string;
  timeZone: string;
}

export interface LoginHostInput {
  email: string;
  password: string;
}

export interface AuthResult {
  user: {
    id: string;
    email: string;
    fullName: string;
    username: string;
    timeZone: string;
  };
}
