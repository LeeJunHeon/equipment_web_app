import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdmin } from "@/lib/auth-utils";
import { REPAIR_STATUS } from "@/lib/repairStatus";
import { isGoogleChatWebhookUrl } from "@/lib/googleChat";

const CHAT_FLAG_KEYS = [
  "chatNotifyRepair",
  "chatNotifyVent",
  "chatNotifyCleaning",
  "chatNotifyProgress",
] as const;

type ChatSettingsData = {
  chatWebhookUrl?: string | null;
} & Partial<Record<(typeof CHAT_FLAG_KEYS)[number], boolean>>;

/**
 * 요청 body 에서 구글챗 설정 필드를 읽는다. 보내지 않은 필드는 결과에 넣지 않아
 * PATCH 에서 기존 값이 지워지지 않는다(EquipmentModal 은 이 필드들 없이 PATCH 한다).
 * - 플래그: boolean 일 때만 반영 (잘못된 타입은 무시)
 * - chatWebhookUrl: trim 후 빈 문자열·null 이면 null, 값이 있으면 구글챗 웹훅 주소여야 한다
 * @returns 주소 형식이 틀리면 null
 */
function readChatSettings(body: Record<string, unknown>): ChatSettingsData | null {
  const data: ChatSettingsData = {};
  for (const key of CHAT_FLAG_KEYS) {
    const v = body[key];
    if (typeof v === "boolean") data[key] = v;
  }

  const raw = body.chatWebhookUrl;
  if (raw === null) {
    data.chatWebhookUrl = null;
  } else if (raw !== undefined) {
    if (typeof raw !== "string") return null;
    const url = raw.trim();
    if (url === "") data.chatWebhookUrl = null;
    else if (isGoogleChatWebhookUrl(url)) data.chatWebhookUrl = url;
    else return null;
  }
  return data;
}

const INVALID_WEBHOOK_RESPONSE = { error: "구글챗 웹훅 주소 형식이 올바르지 않습니다." };

export async function GET() {
  try {
    // 웹훅 주소는 비밀값이라 관리자에게만 내려준다. (이 GET 은 모든 로그인 사용자가 호출한다)
    const admin = await isAdmin();

    const equipments = await prisma.equipment.findMany({
      where: { isActive: true },
      orderBy: { id: "asc" },
      include: {
        logs: {
          where: {
            eventType: "repair",
            status: { in: [REPAIR_STATUS.RUNNING, REPAIR_STATUS.STOPPED] },
          },
          select: { id: true, status: true },
        },
      },
    });

    const result = equipments.map((eq) => ({
      id: eq.id,
      name: eq.name,
      category: eq.category,
      isVentTarget: eq.isVentTarget,
      isCleaningTarget: eq.isCleaningTarget,
      description: eq.description,
      isActive: eq.isActive,
      createdAt: eq.createdAt,
      unresolvedRepairCount: eq.logs.length,
      inProgressRepairCount: eq.logs.filter((l) => l.status === REPAIR_STATUS.STOPPED).length,
      needsRepairCount: eq.logs.filter((l) => l.status === REPAIR_STATUS.RUNNING).length,
      ventIntervalDays: eq.ventIntervalDays,
      cleaningIntervalDays: eq.cleaningIntervalDays,
      chatNotify: eq.chatNotify,
      chatNotifyRepair: eq.chatNotifyRepair,
      chatNotifyVent: eq.chatNotifyVent,
      chatNotifyCleaning: eq.chatNotifyCleaning,
      chatNotifyProgress: eq.chatNotifyProgress,
      // 주소 자체는 숨기되, 목록에서 "주소 없음(기본 주소 사용)" 을 표시할 수 있게 유무만 알려 준다.
      hasChatWebhookUrl: !!eq.chatWebhookUrl?.trim(),
      ...(admin && { chatWebhookUrl: eq.chatWebhookUrl }),
    }));

    return NextResponse.json(result);
  } catch (error) {
    console.error("GET /api/equipment error:", error);
    return NextResponse.json({ error: "장비 목록 조회 실패" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    if (!(await isAdmin())) {
      return NextResponse.json({ error: "권한이 없습니다." }, { status: 403 });
    }
    const { name, category, isVentTarget, description } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: "장비명은 필수입니다." }, { status: 400 });
    }

    const chatSettings = readChatSettings(body);
    if (!chatSettings) {
      return NextResponse.json(INVALID_WEBHOOK_RESPONSE, { status: 400 });
    }

    const equipment = await prisma.equipment.create({
      data: {
        name: name.trim(),
        category: category || null,
        isVentTarget: isVentTarget ?? false,
        isCleaningTarget: body.isCleaningTarget ?? true,
        description: description || null,
        ventIntervalDays: body.ventIntervalDays ?? 30,
        cleaningIntervalDays: body.cleaningIntervalDays ?? 14,
        // 알림은 명시적으로 켠 경우에만. 잘못된 타입이 와도 켜지지 않게 boolean 만 인정한다.
        chatNotify: typeof body.chatNotify === "boolean" ? body.chatNotify : false,
        // 주소·종류별 플래그. 안 보낸 플래그는 DB 기본값(수리 등록만 켜짐)을 따른다.
        ...chatSettings,
      },
    });

    return NextResponse.json(equipment, { status: 201 });
  } catch (error) {
    console.error("POST /api/equipment error:", error);
    return NextResponse.json({ error: "장비 추가 실패" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();

    if (!(await isAdmin())) {
      return NextResponse.json({ error: "권한이 없습니다." }, { status: 403 });
    }

    const { id, name, category, isVentTarget, description } = body;

    if (!id) {
      return NextResponse.json({ error: "장비 ID는 필수입니다." }, { status: 400 });
    }

    const chatSettings = readChatSettings(body);
    if (!chatSettings) {
      return NextResponse.json(INVALID_WEBHOOK_RESPONSE, { status: 400 });
    }

    const equipment = await prisma.equipment.update({
      where: { id },
      data: {
        ...(name !== undefined && { name: name.trim() }),
        ...(category !== undefined && { category }),
        ...(isVentTarget !== undefined && { isVentTarget }),
        ...(body.isCleaningTarget !== undefined && { isCleaningTarget: body.isCleaningTarget }),
        ...(description !== undefined && { description }),
        ...(body.ventIntervalDays !== undefined && { ventIntervalDays: body.ventIntervalDays }),
        ...(body.cleaningIntervalDays !== undefined && { cleaningIntervalDays: body.cleaningIntervalDays }),
        ...(typeof body.chatNotify === "boolean" && { chatNotify: body.chatNotify }),
        ...chatSettings,
      },
    });

    return NextResponse.json(equipment);
  } catch (error) {
    console.error("PATCH /api/equipment error:", error);
    return NextResponse.json({ error: "장비 수정 실패" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json();

    if (!(await isAdmin())) {
      return NextResponse.json({ error: "권한이 없습니다." }, { status: 403 });
    }

    const { id } = body;

    if (!id) {
      return NextResponse.json({ error: "장비 ID는 필수입니다." }, { status: 400 });
    }

    const equipment = await prisma.equipment.update({
      where: { id },
      data: { isActive: false },
    });

    return NextResponse.json(equipment);
  } catch (error) {
    console.error("DELETE /api/equipment error:", error);
    return NextResponse.json({ error: "장비 비활성화 실패" }, { status: 500 });
  }
}
