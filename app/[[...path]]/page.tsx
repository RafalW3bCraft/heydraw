import { notFound } from "next/navigation";
import Studio from "@/app/components/Studio";
import { policies } from "@/lib/model";
export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const page = (await params).path?.join("/") || "explore";
  if (
    ![
      "explore",
      "try",
      "guide",
      "claims",
      "entries",
      "saved",
      "results",
      "profile",
      "login",
      "register",
      "recover",
      "admin",
      "setup",
      ...policies,
    ].includes(page) &&
    !/^draw\/[0-9a-f-]{36}$/.test(page)
  )
    notFound();
  return <Studio page={page} />;
}
