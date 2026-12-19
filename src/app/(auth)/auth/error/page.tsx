import { redirect } from "next/navigation";

// O NextAuth envia erros de login para cá; mostramos na tela de login.
export default async function AuthErrorPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  redirect(`/auth/login${error ? `?error=${encodeURIComponent(error)}` : ""}`);
}
