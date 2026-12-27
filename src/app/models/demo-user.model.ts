import { UserType } from '@services/auth/auth-role';

/** An account in /assets/data/users.json. */
export interface DemoUser {
  user_id: string;
  password: string;
  role: UserType;
  name: string;
  branch?: string;
  /** Lets a manager or admin approve refunds in the POS. */
  pin?: string;
}

/** Contents of /assets/data/users.json. */
export interface DemoUserFile {
  users: DemoUser[];
}
