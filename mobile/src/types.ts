export type ChildStatus = {
  id: string;
  name: string;
  carNumber?: string | null;
  grade?: string | null;
  status: "not_checked_in" | "waiting_for_release" | "released";
  checkInEvent?: {
    id: string;
    status: string;
    checkedInAt: string;
    dismissedAt?: string | null;
  } | null;
};

export type ParentSession = {
  id: string;
  name: string;
  email: string;
  sessionId: string;
};

export type AuthorizedPickupSession = {
  id: string;
  name: string;
  parentId: string;
  parentName: string;
  sessionId: string;
};

export type ApiError = {
  error: string;
};
