export type Sex = "male" | "female";
export type Activity = "sedentary" | "light" | "moderate" | "active" | "very_active";
export type Goal = "gain" | "maintain" | "lose";

export interface Profile {
  name: string;
  age: number;
  sex: Sex;
  heightCm: number;
  weightKg: number;
  activity: Activity;
  goal: Goal;
  /** kg per week; ignored when goal is "maintain" */
  paceKgPerWeek: number;
}

export interface Targets {
  bmr: number;
  tdee: number;
  /** daily kcal added (gain) or removed (lose) on top of TDEE */
  adjustment: number;
  /** correction learned from your real weight trend (Progress → Target check) */
  calibration?: number;
  kcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
}

export interface UserSettings {
  accent?: string;
}

/** Where the current plan started, for the expected-weight line. */
export interface Plan {
  startDate: string;
  startWeightKg: number;
}

/** Shape of the Firestore document at users/{uid} */
export interface UserDoc {
  profile?: Profile;
  targets?: Targets;
  settings?: UserSettings;
  plan?: Plan;
  /** kcal added to the formula target, learned from weight trend */
  calibrationKcal?: number;
  /** YYYY-MM-DD of the last target adjustment */
  lastCalibratedOn?: string;
  /** evening reminder: devices registered with Firebase Cloud Messaging */
  push?: PushSettings;
}

export interface PushSettings {
  enabled: boolean;
  /** Firebase installation IDs, one per browser/phone */
  fids?: string[];
  /** IANA zone used to work out "today" on the server, e.g. Asia/Karachi */
  timeZone?: string;
}
