export interface PublicHostProfile {
  hostId: string;
  fullName: string;
  username: string;
  profileImage: string | null;
  bio: string | null;
  timeZone: string;
  bufferMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
}

export interface UpdateProfileInput {
  fullName: string;
  username: string;
  profileImage?: string | null;
  bio?: string | null;
  timeZone: string;
}
