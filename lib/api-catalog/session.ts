// API 사용법 안내의 세션 확인 — 앱마다 다른 유일한 파일(장비 관리).
import { NextResponse } from "next/server";
import { getSessionOperator } from "@/lib/auth-utils";

/** 로그인한 등록·활성 사용자가 아니면 거절 응답(401/403), 맞으면 null. */
export async function checkCatalogSession(): Promise<NextResponse | null> {
  const who = await getSessionOperator();
  if (!who.ok) return NextResponse.json({ error: who.error }, { status: who.status });
  return null;
}
