import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function getSessionUserRole(): Promise<string | null> {
  try {
    const session = await auth();
    if (!session?.user?.email) return null;

    const user = await prisma.inventoryUser.findUnique({
      where: { email: session.user.email },
      select: { role: true, isActive: true },
    });

    if (!user || user.isActive !== "Y") return null;
    return user.role ?? null;
  } catch {
    return null;
  }
}

export async function isAdmin(): Promise<boolean> {
  const role = await getSessionUserRole();
  return role === "admin";
}

/** 세션 작업자 정보 */
export interface SessionOperator {
  email: string;
  displayName: string;
  role: string;
}

/** 세션 작업자 조회 결과. 실패 시 응답에 쓸 상태 코드와 오류 문구를 함께 돌려준다. */
export type SessionOperatorResult =
  | { ok: true; operator: SessionOperator }
  | { ok: false; status: 401 | 403; error: string };

/**
 * 로그인 세션에서 작업자 정보(이메일·표시명·역할)를 정한다.
 * - 세션(이메일)이 없으면 401
 * - 등록되지 않았거나 비활성 사용자면 403 (판정은 getSessionUserRole 과 동일)
 * - 표시명은 세션 이름(trim), 없으면 이메일 @ 앞부분
 */
export async function getSessionOperator(): Promise<SessionOperatorResult> {
  const session = await auth();
  const email = session?.user?.email?.trim();
  if (!email) {
    return { ok: false, status: 401, error: "로그인이 필요합니다." };
  }

  const role = await getSessionUserRole();
  if (role === null) {
    return { ok: false, status: 403, error: "등록되지 않았거나 비활성 사용자입니다." };
  }

  const displayName = session?.user?.name?.trim() || email.split("@")[0];
  return { ok: true, operator: { email, displayName, role } };
}
