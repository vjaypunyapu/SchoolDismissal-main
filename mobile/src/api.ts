import { API_BASE_URL } from "./config";
import type { AuthorizedPickupSession, ChildStatus, ParentSession } from "./types";

async function parseJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  if (!text) {
    return {} as T;
  }

  try {
    return JSON.parse(text) as T;
  } catch (error) {
    console.warn("Failed to parse response JSON", error);
    throw new Error("Unexpected response from server");
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    },
    ...init
  });

  const body = await parseJson<T | { error?: string }>(response);

  if (!response.ok) {
    const message = typeof body === "object" && body !== null && "error" in body && body.error
      ? body.error
      : `${response.status} ${response.statusText}`;
    throw new Error(message);
  }

  return body as T;
}

export async function loginParent(email: string, name: string): Promise<ParentSession> {
  const parent = await request<{ id: string; name: string; email: string; sessionId: string }>(
    "/api/parents/login",
    {
      method: "POST",
      body: JSON.stringify({ email, name })
    }
  );

  return {
    id: parent.id,
    name: parent.name,
    email: parent.email,
    sessionId: parent.sessionId
  };
}

export async function fetchChildrenWithStatus(parentId: string): Promise<ChildStatus[]> {
  const children = await request<Array<ChildStatus & { checkInEvent?: ChildStatus["checkInEvent"] }>>(
    `/api/children/parent/${parentId}/with-status`
  );

  return children.map((child) => ({
    ...child,
    status: child.status ?? "not_checked_in",
    checkInEvent: child.checkInEvent ?? null
  }));
}

export async function verifyAuthorizedPickup(
  parentEmail: string,
  verificationCode: string
): Promise<AuthorizedPickupSession> {
  const person = await request<{
    id: string;
    name: string;
    sessionId: string;
    parent: { id: string; name: string };
  }>("/api/authorized-pickup/verify", {
    method: "POST",
    body: JSON.stringify({ parentEmail, verificationCode })
  });

  return {
    id: person.id,
    name: person.name,
    sessionId: person.sessionId,
    parentId: person.parent.id,
    parentName: person.parent.name
  };
}

export async function checkInChild(
  childId: string,
  session: Pick<AuthorizedPickupSession, "parentId" | "sessionId">
) {
  await request(`/api/checkins`, {
    method: "POST",
    body: JSON.stringify({ childId, parentId: session.parentId, sessionId: session.sessionId })
  });
}

export async function checkInChildren(
  childIds: string[],
  session: Pick<AuthorizedPickupSession, "parentId" | "sessionId">
) {
  if (childIds.length === 0) {
    return;
  }

  await request(`/api/checkins/bulk`, {
    method: "POST",
    body: JSON.stringify({ childIds, parentId: session.parentId, sessionId: session.sessionId })
  });
}
