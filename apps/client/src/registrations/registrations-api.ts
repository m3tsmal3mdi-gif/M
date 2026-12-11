import type { Requester } from "../users/users-api";

/** One pending student registration as GET /v1/registration/students describes it (D-028). */
export interface Registration {
  userId: string;
  email: string;
  method: "google" | "password";
  fullName: string;
  /** YYYY-MM-DD. */
  birthDate: string;
  gender: "male" | "female";
  nationality: string;
  /** International form, e.g. +966512345678. */
  phone: string;
  status: "pending" | "accepted" | "rejected";
  /** ISO date the student registered. */
  createdAt: string;
}

export interface RegistrationPage {
  items: Registration[];
  page: number;
  pageSize: number;
  total: number;
}

export const REGISTRATIONS_PAGE_SIZE = 20;

/** The registrations waiting for the owner's decision, oldest first. */
export function fetchPendingRegistrations(
  page: number,
  request: Requester,
): Promise<RegistrationPage> {
  const params = new URLSearchParams({
    status: "pending",
    page: String(page),
    pageSize: String(REGISTRATIONS_PAGE_SIZE),
  });
  return request<RegistrationPage>(`/v1/registration/students?${params.toString()}`);
}

/** Accepts or rejects one registration. The server refuses one already decided (409). */
export function decideRegistration(
  userId: string,
  accept: boolean,
  request: Requester,
): Promise<unknown> {
  const action = accept ? "accept" : "reject";
  return request(`/v1/registration/students/${encodeURIComponent(userId)}/${action}`, {
    method: "POST",
  });
}
