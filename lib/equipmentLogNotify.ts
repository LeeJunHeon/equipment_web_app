// lib/equipmentLogNotify.ts
// 장비 이력 관련 구글챗 알림 대상인지 판정하고 발송한다.
// - 새 이력 등록            → notifyNewEquipmentLog
// - 수리 경과 기록 추가     → notifyRepairEntry
// - 수리 상태 변경          → notifyRepairStatusChange
// 모두 API 응답이 나간 뒤(after) 호출되므로, 여기서의 실패·지연이
// 저장 결과에 영향을 주면 안 된다 → 절대 throw 하지 않는다.

import { prisma } from "@/lib/prisma";
import { sendGoogleChatText } from "@/lib/googleChat";
import {
  buildEquipmentLogMessage,
  buildRepairEntryMessage,
  buildRepairStatusMessage,
} from "@/lib/equipmentLogMessage";

/** 알림 판정에 필요한 장비 필드 (Prisma select 로 그대로 쓴다) */
const EQUIPMENT_NOTIFY_SELECT = {
  id: true,
  name: true,
  chatNotify: true,
  chatWebhookUrl: true,
  chatNotifyRepair: true,
  chatNotifyVent: true,
  chatNotifyCleaning: true,
  chatNotifyProgress: true,
} as const;

interface NotifyEquipment {
  id: number;
  name: string;
  chatNotify: boolean;
  chatWebhookUrl: string | null;
  chatNotifyRepair: boolean;
  chatNotifyVent: boolean;
  chatNotifyCleaning: boolean;
  chatNotifyProgress: boolean;
}

// 웹훅 미설정 경고는 알림마다 찍히면 로그가 오염되므로 장비 id 당 프로세스에서 1회만.
const warnedMissingWebhook = new Set<number>();

/**
 * 장비의 알림을 보낼 웹훅 주소를 정한다.
 * 장비별 주소 → 없으면 서버 기본 주소(EQUIP_CHAT_WEBHOOK_URL) → 둘 다 없으면 null(발송 안 함).
 * 기본 주소는 장비별 주소를 아직 넣지 않은 기존 장비가 끊기지 않게 하는 용도다.
 */
function resolveWebhookUrl(equipment: Pick<NotifyEquipment, "id" | "chatWebhookUrl">): string | null {
  const own = equipment.chatWebhookUrl?.trim();
  if (own) return own;
  const fallback = process.env.EQUIP_CHAT_WEBHOOK_URL?.trim();
  if (fallback) return fallback;

  if (!warnedMissingWebhook.has(equipment.id)) {
    warnedMissingWebhook.add(equipment.id);
    console.warn(
      `[chatNotify] 웹훅 주소 미설정 equipment=${equipment.id} — 장비 설정에 주소가 없고 EQUIP_CHAT_WEBHOOK_URL 도 비어 있어 알림을 보내지 않습니다.`,
    );
  }
  return null;
}

/** 새 이력 "등록" 알림을 이 종류에 대해 보낼지. 알 수 없는 종류는 보내지 않는다. */
function isRegisterNotifyOn(equipment: NotifyEquipment, eventType: string): boolean {
  if (!equipment.chatNotify) return false;
  switch (eventType) {
    case "repair":
      return equipment.chatNotifyRepair;
    case "vent":
      return equipment.chatNotifyVent;
    case "cleaning":
      return equipment.chatNotifyCleaning;
    default:
      return false;
  }
}

/** 수리 진행(경과 추가·상태 변경) 알림을 보낼지. */
function isProgressNotifyOn(equipment: NotifyEquipment, eventType: string): boolean {
  return eventType === "repair" && equipment.chatNotify && equipment.chatNotifyProgress;
}

/** 발송 실패 로그. 웹훅 URL·담당자 이름은 남기지 않는다. */
function logFailure(what: string, error: unknown): void {
  console.error(
    `[chatNotify] ${what} 알림 발송 실패 (저장은 정상):`,
    error instanceof Error ? error.message : String(error),
  );
}

/**
 * 새로 생성된 이력 1건에 대해 구글챗 알림을 보낸다.
 * 이력 없음·장비 알림 꺼짐·해당 종류 꺼짐·웹훅 미설정이면 조용히 종료한다.
 * 실패는 console.error 로만 남기고 절대 throw 하지 않는다.
 * @param logId 방금 생성된 equipment_logs.id
 */
export async function notifyNewEquipmentLog(logId: number): Promise<void> {
  try {
    const log = await prisma.equipmentLog.findUnique({
      where: { id: logId },
      include: { equipment: { select: EQUIPMENT_NOTIFY_SELECT } },
    });
    if (!log || !isRegisterNotifyOn(log.equipment, log.eventType)) return;

    const webhookUrl = resolveWebhookUrl(log.equipment);
    if (!webhookUrl) return;

    const text = buildEquipmentLogMessage({ ...log, equipmentName: log.equipment.name });
    await sendGoogleChatText(webhookUrl, text);

    console.log(`[chatNotify] 발송 완료 log=${log.id} equipment=${log.equipmentId}`);
  } catch (error) {
    logFailure("이력 등록", error);
  }
}

/**
 * 수리 경과 기록 1건에 대해 구글챗 알림을 보낸다.
 * 수리 이력이 아니거나 장비의 "수리 진행" 알림이 꺼져 있으면 조용히 종료한다.
 * 실패는 console.error 로만 남기고 절대 throw 하지 않는다.
 * @param entryId 방금 생성된 equipment_log_entries.id
 */
export async function notifyRepairEntry(entryId: number): Promise<void> {
  try {
    const entry = await prisma.equipmentLogEntry.findUnique({
      where: { id: entryId },
      include: { log: { include: { equipment: { select: EQUIPMENT_NOTIFY_SELECT } } } },
    });
    if (!entry || !isProgressNotifyOn(entry.log.equipment, entry.log.eventType)) return;

    const webhookUrl = resolveWebhookUrl(entry.log.equipment);
    if (!webhookUrl) return;

    const text = buildRepairEntryMessage({
      equipmentName: entry.log.equipment.name,
      status: entry.log.status,
      symptom: entry.log.symptom,
      entryOccurredAt: entry.occurredAt,
      memo: entry.memo,
    });
    await sendGoogleChatText(webhookUrl, text);

    console.log(
      `[chatNotify] 발송 완료 entry=${entry.id} log=${entry.logId} equipment=${entry.log.equipmentId}`,
    );
  } catch (error) {
    logFailure("수리 경과", error);
  }
}

/**
 * 수리 상태가 바뀐 이력 1건에 대해 구글챗 알림을 보낸다.
 * 상태가 실제로 바뀌지 않았거나, 수리 이력이 아니거나, "수리 진행" 알림이 꺼져 있으면 조용히 종료한다.
 * 실패는 console.error 로만 남기고 절대 throw 하지 않는다.
 * @param logId 상태를 바꾼 equipment_logs.id
 * @param prevStatus 바꾸기 전 상태
 */
export async function notifyRepairStatusChange(logId: number, prevStatus: string): Promise<void> {
  try {
    const log = await prisma.equipmentLog.findUnique({
      where: { id: logId },
      include: { equipment: { select: EQUIPMENT_NOTIFY_SELECT } },
    });
    if (!log || log.status === prevStatus) return;
    if (!isProgressNotifyOn(log.equipment, log.eventType)) return;

    const webhookUrl = resolveWebhookUrl(log.equipment);
    if (!webhookUrl) return;

    const text = buildRepairStatusMessage({
      equipmentName: log.equipment.name,
      prevStatus,
      status: log.status,
      occurredAt: log.occurredAt,
      completedAt: log.completedAt,
      operator: log.operator,
      symptom: log.symptom,
    });
    await sendGoogleChatText(webhookUrl, text);

    console.log(`[chatNotify] 발송 완료 status log=${log.id} equipment=${log.equipmentId}`);
  } catch (error) {
    logFailure("수리 상태 변경", error);
  }
}
