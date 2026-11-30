import { AppUser, UserRole } from "@/types";
import { demoMode, supabase } from "./supabase";

export type AccountDetails = {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  pendingEmail: string;
  role: UserRole;
  active: boolean;
  employmentLevel: string;
};

const previewAccounts = new Map<string, AccountDetails>();
export function previewAccount(user: AppUser): AccountDetails {
  let account = previewAccounts.get(user.id);
  if (!account) {
    account = {id: user.id, fullName: user.fullName, phone: user.phone || "", email: user.email,
      pendingEmail: "", role: user.role, active: user.active, employmentLevel: "operaio_1"};
    previewAccounts.set(user.id, account);
  }
  return account;
}
function account(row: any): AccountDetails {
  return {id: row.id, fullName: row.full_name, phone: row.phone || "", email: row.email || "",
    pendingEmail: row.pending_email || "", role: row.role, active: row.active,
    employmentLevel: row.employment_level || "operaio_1"};
}
export function normalizeAccountInput(fullName: string, phone: string, email: string) {
  fullName = fullName.trim(); phone = phone.trim(); email = email.trim().toLowerCase();
  if (!fullName) throw new Error("Enter a full name.");
  if (fullName.length > 120 || /[\u0000-\u001f\u007f]/.test(fullName)) throw new Error("The name is too long or contains invalid characters.");
  if (phone.length > 40 || /[\u0000-\u001f\u007f]/.test(phone)) throw new Error("Enter a valid phone number (up to 40 characters).");
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
  return {fullName, phone, email};
}
export async function fetchAccountDetails(id: string, currentUser: AppUser): Promise<AccountDetails> {
  if (demoMode) {
    previewAccount(currentUser);
    const row = previewAccounts.get(id);
    if (!row) throw new Error("Account not found.");
    return {...row};
  }
  const {data, error} = await supabase.rpc("get_account_details", {p_user_id: id});
  if (error) throw error;
  return account(data);
}
export async function fetchCompanyAccounts(currentUser: AppUser): Promise<AccountDetails[]> {
  if (demoMode) {
    previewAccount(currentUser);
    if (!previewAccounts.has("demo-worker")) previewAccounts.set("demo-worker", {
      id: "demo-worker", fullName: "Luca Bianchi", phone: "+39 333 1234567", email: "luca@ottoimpianti.demo",
      pendingEmail: "", role: "worker", active: true, employmentLevel: "operaio_1",
    });
    return [...previewAccounts.values()].map(row => ({...row}));
  }
  const {data, error} = await supabase.rpc("list_company_accounts");
  if (error) throw error;
  return (data || []).map(account);
}
export async function saveAccountDetails(input: {id: string; fullName: string; phone: string; employmentLevel?: string}) {
  if (demoMode) {
    const row = previewAccounts.get(input.id);
    if (!row) throw new Error("Account not found.");
    previewAccounts.set(input.id, {...row, fullName: input.fullName, phone: input.phone,
      ...(input.employmentLevel ? {employmentLevel: input.employmentLevel} : {})});
    return;
  }
  const {error} = await supabase.rpc("update_account_details", {
    p_user_id: input.id, p_full_name: input.fullName, p_phone: input.phone,
    p_employment_level: input.employmentLevel || null,
  });
  if (error) throw error;
}
export async function changeOtherAccountEmail(userId: string, email: string) {
  if (demoMode) {
    const row = previewAccounts.get(userId);
    if (!row) throw new Error("Account not found.");
    previewAccounts.set(userId, {...row, email});
    return;
  }
  const {data, error} = await supabase.functions.invoke("update-account-email", {body: {userId, email}});
  if (error) {
    let message = error.message;
    try {message = (await error.context?.json())?.error || message;} catch {}
    throw new Error(message);
  }
  if (!data?.updated) throw new Error(data?.error || "The email change could not be confirmed.");
}
