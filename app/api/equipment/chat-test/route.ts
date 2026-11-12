import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth-utils";
import { GoogleChatHttpError, isGoogleChatWebhookUrl, sendGoogleChatText } from "@/lib/googleChat";

// POST /api/equipment/chat-test
// 장비 설정 화면의 "테스트 메시지 보내기". 입력란에 있는 웹훅 주소로 확인용 메시지를 1건 보낸다.
// 웹훅 주소는 비밀값이므로 응답·로그 어디에도 넣지 않는다.
export async function POST(request: NextRequest) {
  try {
    if (!(await isAdmin())) {
      return NextResponse.json({ error: "권한이 없습니다." }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const webhookUrl = typeof body?.webhookUrl === "string" ? body.webhookUrl.trim() : "";
    if (!isGoogleChatWebhookUrl(webhookUrl)) {
      return NextResponse.json(
        { error: "구글챗 웹훅 주소 형식이 올바르지 않습니다." },
        { status: 400 },
      );
    }

    const rawName = typeof body?.equipmentName === "string" ? body.equipmentName.trim() : "";
    const equipmentName = rawName ? rawName.slice(0, 100) : "장비";

    try {
      await sendGoogleChatText(webhookUrl, `✅ *${equipmentName}* 구글챗 알림 테스트 메시지입니다.`);
    } catch (error) {
      // 구글 응답 본문·네트워크 오류 문구에는 주소 일부가 섞일 수 있어 HTTP 상태만 알려 준다.
      const detail =
        error instanceof GoogleChatHttpError ? `HTTP ${error.status}` : "응답 없음 또는 네트워크 오류";
      console.error(`[chatNotify] 테스트 발송 실패 (${detail})`);
      return NextResponse.json({ error: `테스트 발송 실패 (${detail})` }, { status: 502 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(
      "POST /api/equipment/chat-test error:",
      error instanceof Error ? error.name : "unknown",
    );
    return NextResponse.json({ error: "테스트 발송 실패 (서버 오류)" }, { status: 502 });
  }
}
