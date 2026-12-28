import { redirect } from "next/navigation";
import { sharedImport } from "@/lib/sharedImport";

interface Props {
  searchParams: Promise<{ url?: string | string[]; text?: string | string[] }>;
}

// The Web Share Target receives whatever the browser sends: a URL or selected recipe text.
export default async function SharePage({ searchParams }: Props) {
  const incoming = sharedImport(await searchParams);
  if (!incoming) redirect("/");
  if (!incoming.text) redirect(`/?share_url=${encodeURIComponent(incoming.url)}`);

  const params = new URLSearchParams({ url: incoming.url, text: incoming.text });
  redirect(`/#capture?${params}`);
}
