"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";

export type FormState = { error?: string; message?: string };

export async function updateName(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, userId } = await requireUser();
  const name = z.string().trim().min(1, "Enter your name.").max(80).safeParse(formData.get("full_name"));
  if (!name.success) return { error: name.error.issues[0].message };
  const { error } = await supabase.from("profiles").update({ full_name: name.data }).eq("id", userId);
  if (error) return { error: "Could not save your name." };
  revalidatePath("/", "layout");
  return { message: "Name saved." };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters." };
  if (password !== confirm) return { error: "The two passwords don't match." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  return { message: "Password changed." };
}
