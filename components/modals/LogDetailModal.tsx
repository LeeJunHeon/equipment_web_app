"use client";

import { useState } from "react";
import { X, Trash2 as TrashIcon, ChevronLeft, ChevronRight } from "lucide-react";
import type { EventType, EquipmentLog, StatusType } from "@/lib/types";
import { repairStatusBadgeClass, repairStatusLabel, REPAIR_STATUS } from "@/lib/repairStatus";
import { assetPath } from "@/lib/asset-path";

interface LogDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave?: () => void;
  logId: number | null;
  logs: EquipmentLog[];
  isAdmin?: boolean;
}

const eventBadge: Record<EventType, { label: string; cls: string }> = {
  repair: { label: "수리", cls: "bg-[var(--ui-red-100)] text-[var(--ui-text-red-600)]" },
  vent: { label: "Vent", cls: "bg-[var(--ui-blue-100)] text-[var(--ui-text-blue-700)]" },
  cleaning: { label: "클리닝", cls: "bg-[var(--ui-emerald-100)] text-[var(--ui-text-emerald-700)]" },
};

function formatDate(dateStr: string | null | undefined) {
  if (!dateStr) return "-";
  // occurred_at, completed_at 모두 KST 벽시계(타임존 없음)이므로 문자열을 직접 분해해 표시.
  const m = dateStr.match(/(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (!m) return dateStr;
  const [, y, mo, d, h, mi] = m;
  return `${y}-${mo}-${d} ${h}:${mi}`;
}

export default function LogDetailModal({ isOpen, onClose, onSave, logId, logs, isAdmin = false }: LogDetailModalProps) {
  const [actionLoading, setActionLoading] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [deletedPhotoIds, setDeletedPhotoIds] = useState<Set<number>>(new Set());

  if (!isOpen || logId === null) return null;

  const log = logs.find((l) => l.id === logId);
  if (!log) return null;

  const badge = eventBadge[log.eventType];
  const relatedLogs = logs
    .filter(
      (l) =>
        l.equipmentId === log.equipmentId &&
        l.id !== log.id &&
        l.occurredAt.localeCompare(log.occurredAt) < 0
    )
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, 5);

  const visiblePhotos = (log.photos || []).filter((p) => !deletedPhotoIds.has(p.id));

  async function handleStatusChange(next: StatusType) {
    setActionLoading(true);
    try {
      await fetch("/api/logs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: log!.id, status: next }),
      });
      onSave?.();
      onClose();
    } catch (error) {
      console.error("Status change error:", error);
    } finally {
      setActionLoading(false);
    }
  }

  async function handleDelete() {
    if (!confirm("이 수리 이력을 삭제합니다.\n정지 이력과 사진도 함께 사라지며 되돌릴 수 없습니다.")) return;
    setActionLoading(true);
    try {
      await fetch("/api/logs", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: log!.id }),
      });
      onSave?.();
      onClose();
    } catch (error) {
      console.error("Delete error:", error);
    } finally {
      setActionLoading(false);
    }
  }

  async function handleDeletePhoto(photoId: number) {
    if (!confirm("사진을 삭제하시겠습니까?")) return;
    try {
      await fetch(`/api/photos/${photoId}`, { method: "DELETE" });
      setDeletedPhotoIds((prev) => new Set(prev).add(photoId));
      if (lightboxIndex !== null) setLightboxIndex(null);
    } catch (error) {
      console.error("Delete photo error:", error);
    }
  }

  function openLightbox(idx: number) { setLightboxIndex(idx); }
  function closeLightbox() { setLightboxIndex(null); }
  function prevPhoto() {
    if (lightboxIndex === null) return;
    setLightboxIndex(lightboxIndex > 0 ? lightboxIndex - 1 : visiblePhotos.length - 1);
  }
  function nextPhoto() {
    if (lightboxIndex === null) return;
    setLightboxIndex(lightboxIndex < visiblePhotos.length - 1 ? lightboxIndex + 1 : 0);
  }

  return (
    <>
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40" onClick={onClose}>
        <div className="mx-4 w-full max-w-lg rounded-[14px] bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
            <h2 className="text-[15px] font-bold text-gray-900">이력 상세</h2>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
          </div>

          <div className="max-h-[70vh] overflow-y-auto px-5 py-4 space-y-4">
            <div>
              <div className="mb-1 flex items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${badge.cls}`}>{badge.label}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${repairStatusBadgeClass(log.status)}`}>{repairStatusLabel(log.status)}</span>
              </div>
              <p className="text-[14px] font-bold text-gray-900">{log.equipmentName} {log.symptom ? `— ${log.symptom}` : ""}</p>
              <p className="text-[11px] text-gray-500">{log.operator} · {formatDate(log.occurredAt)}</p>
            </div>

            <div className="rounded-lg border border-gray-100 text-[12px]">
              <div className="grid grid-cols-[100px_1fr] border-b border-gray-50"><span className="bg-gray-50 px-3 py-2 font-medium text-gray-500">장비</span><span className="px-3 py-2 text-gray-800">{log.equipmentName}</span></div>
              <div className="grid grid-cols-[100px_1fr] border-b border-gray-50"><span className="bg-gray-50 px-3 py-2 font-medium text-gray-500">담당자</span><span className="px-3 py-2 text-gray-800">{log.operator}</span></div>
              <div className="grid grid-cols-[100px_1fr] border-b border-gray-50"><span className="bg-gray-50 px-3 py-2 font-medium text-gray-500">발생 일시</span><span className="px-3 py-2 text-gray-800">{formatDate(log.occurredAt)}</span></div>

              {log.eventType === "repair" && (
                <>
                  <div className="grid grid-cols-[100px_1fr] border-b border-gray-50"><span className="bg-gray-50 px-3 py-2 font-medium text-gray-500">증상</span><span className="px-3 py-2 text-gray-800">{log.symptom || "-"}</span></div>
                  <div className="grid grid-cols-[100px_1fr] border-b border-gray-50"><span className="bg-gray-50 px-3 py-2 font-medium text-gray-500">교체 부품</span><span className="px-3 py-2 text-gray-800">
                    {log.replacedParts
                      ? (() => {
                          try {
                            const parts = JSON.parse(log.replacedParts) as { name: string; qty: number }[];
                            return parts.map((p) => `${p.name} x${p.qty}개`).join(", ");
                          } catch {
                            return log.replacedParts;
                          }
                        })()
                      : "-"}
                  </span></div>
                  {log.isExternal && (<div className="grid grid-cols-[100px_1fr] border-b border-gray-50"><span className="bg-gray-50 px-3 py-2 font-medium text-gray-500">외부 업체</span><span className="px-3 py-2 text-gray-800">{log.vendorName || "-"}</span></div>)}
                  {(log.downtimes?.length ?? 0) > 0 && (
                    <div className="grid grid-cols-[100px_1fr] border-b border-gray-50">
                      <span className="bg-gray-50 px-3 py-2 font-medium text-gray-500">정지 이력</span>
                      <span className="px-3 py-2 text-gray-800">
                        {log.downtimes!.map((d) => (
                          <span key={d.id} className="block">
                            {formatDate(d.startedAt)} ~ {d.endedAt ? formatDate(d.endedAt) : "정지 중"}
                          </span>
                        ))}
                      </span>
                    </div>
                  )}
                  {log.status === REPAIR_STATUS.DONE && (
                    <div className="grid grid-cols-[100px_1fr] border-b border-gray-50">
                      <span className="bg-gray-50 px-3 py-2 font-medium text-gray-500">완료 일시</span>
                      <span className="px-3 py-2 text-gray-800">{formatDate(log.completedAt)}</span>
                    </div>
                  )}
                </>
              )}
              {log.eventType === "vent" && (
                <>
                  <div className="grid grid-cols-[100px_1fr] border-b border-gray-50"><span className="bg-gray-50 px-3 py-2 font-medium text-gray-500">Vent 사유</span><span className="px-3 py-2 text-gray-800">{log.ventReason || "-"}</span></div>
                </>
              )}
              {log.eventType === "cleaning" && (
                <>
                  <div className="grid grid-cols-[100px_1fr] border-b border-gray-50"><span className="bg-gray-50 px-3 py-2 font-medium text-gray-500">클리닝 유형</span><span className="px-3 py-2 text-gray-800">{log.cleaningType || "-"}</span></div>
                  <div className="grid grid-cols-[100px_1fr] border-b border-gray-50"><span className="bg-gray-50 px-3 py-2 font-medium text-gray-500">다음 예정</span><span className="px-3 py-2 text-gray-800">{log.nextScheduledAt ? new Date(log.nextScheduledAt).toLocaleDateString("ko-KR") : "-"}</span></div>
                </>
              )}
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-gray-500">상세 내용</p>
              <div className="rounded-lg bg-gray-50 px-3 py-2.5 text-[12px] leading-relaxed text-gray-700">{log.description || "-"}</div>
            </div>

            {visiblePhotos.length > 0 && (
              <div>
                <p className="mb-1.5 text-[11px] font-semibold text-gray-500">첨부 사진 ({visiblePhotos.length})</p>
                <div className="grid grid-cols-4 gap-2">
                  {visiblePhotos.map((photo, idx) => (
                    <div key={photo.id} className="group relative aspect-square rounded-lg overflow-hidden bg-gray-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={assetPath(`/api/photos/${photo.id}`)}
                        alt={photo.fileName}
                        className="h-full w-full object-cover cursor-pointer"
                        onClick={() => openLightbox(idx)}
                      />
                      {isAdmin && (
                        <button
                          onClick={(e) => { e.stopPropagation(); handleDeletePhoto(photo.id); }}
                          className="absolute right-1 top-1 hidden h-5 w-5 items-center justify-center rounded-full bg-red-500 text-white shadow group-hover:flex"
                        >
                          <TrashIcon size={10} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="mb-2 text-[11px] font-semibold text-gray-500">과거 이력 ({log.equipmentName})</p>
              <div className="space-y-0">
                {relatedLogs.length === 0 && (
                  <p className="text-[11px] text-gray-400">이전 이력이 없습니다.</p>
                )}
                {relatedLogs.map((rl) => {
                  const rlBadge = eventBadge[rl.eventType];
                  return (
                    <div key={rl.id} className="flex items-start gap-2 border-l-2 border-gray-200 py-1.5 pl-3">
                      <div className="mt-0.5 h-2 w-2 -ml-[17px] rounded-full bg-gray-300" />
                      <div className="flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className={`rounded px-1.5 py-0.5 text-[9px] font-medium ${rlBadge.cls}`}>{rlBadge.label}</span>
                          <span className="text-[11px] text-gray-700 line-clamp-1">
                            {rl.eventType === "repair"
                              ? [rl.symptom, rl.description].filter(Boolean).join(" / ") || "—"
                              : rl.eventType === "vent"
                              ? [rl.ventReason, rl.description].filter(Boolean).join(" / ") || "—"
                              : [rl.cleaningType, rl.description].filter(Boolean).join(" / ") || "—"}
                          </span>
                        </div>
                        <p className="text-[10px] text-gray-400">{formatDate(rl.occurredAt)} · {rl.operator}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-5 py-3">
            {/* 좌측: 이 건을 바꾸지 않는 동작. 상태 변경 버튼과 떨어뜨려 오클릭을 막는다. */}
            <div className="flex gap-2">
              <button onClick={onClose} className="rounded-lg border border-gray-200 px-4 py-2 text-[12px] font-medium text-gray-600 hover:bg-gray-50">닫기</button>
              {isAdmin && (
                <button onClick={handleDelete} disabled={actionLoading} className="rounded-lg border border-red-200 px-4 py-2 text-[12px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-50">삭제</button>
              )}
            </div>

            {/* 우측: 상태 변경. 장비 관점을 주어로, 수리 관점을 괄호로 병기한다. */}
            <div className="flex flex-wrap justify-end gap-2">
              {log.status === REPAIR_STATUS.RUNNING && (
                <button onClick={() => handleStatusChange(REPAIR_STATUS.STOPPED)} disabled={actionLoading} className="rounded-lg border border-red-200 px-4 py-2 text-[12px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-50">
                  {(log.downtimes?.length ?? 0) > 0 ? "수리 재시작 (장비 정지)" : "수리 시작 (장비 정지)"}
                </button>
              )}
              {log.status === REPAIR_STATUS.STOPPED && (
                <button
                  onClick={() => {
                    if (!confirm("장비를 다시 가동합니다. 수리는 계속 진행 중인 상태로 남습니다.\n지금까지의 정지 구간은 여기서 종료되어 기록에 남습니다.")) return;
                    handleStatusChange(REPAIR_STATUS.RUNNING);
                  }}
                  disabled={actionLoading}
                  className="rounded-lg border border-amber-200 px-4 py-2 text-[12px] font-medium text-amber-700 hover:bg-amber-50 disabled:opacity-50"
                >
                  가동 재개 (수리 계속)
                </button>
              )}
              {log.status !== REPAIR_STATUS.DONE && (
                <button onClick={() => handleStatusChange(REPAIR_STATUS.DONE)} disabled={actionLoading} className="rounded-lg bg-blue-600 px-4 py-2 text-[12px] font-medium text-white hover:bg-blue-700 disabled:opacity-50">수리 완료</button>
              )}
            </div>
          </div>
        </div>
      </div>

      {lightboxIndex !== null && visiblePhotos[lightboxIndex] && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90" onClick={closeLightbox}>
          <button onClick={closeLightbox} className="absolute right-4 top-4 z-10 rounded-full bg-black/50 p-2 text-white hover:bg-black/70">
            <X size={20} />
          </button>

          {visiblePhotos.length > 1 && (
            <>
              <button
                onClick={(e) => { e.stopPropagation(); prevPhoto(); }}
                className="absolute left-3 z-10 rounded-full bg-black/50 p-2 text-white hover:bg-black/70"
              >
                <ChevronLeft size={24} />
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); nextPhoto(); }}
                className="absolute right-3 z-10 rounded-full bg-black/50 p-2 text-white hover:bg-black/70"
              >
                <ChevronRight size={24} />
              </button>
            </>
          )}

          <div onClick={(e) => e.stopPropagation()} className="relative max-h-[90vh] max-w-[90vw]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={assetPath(`/api/photos/${visiblePhotos[lightboxIndex].id}`)}
              alt={visiblePhotos[lightboxIndex].fileName}
              className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain"
            />
            <div className="absolute bottom-0 inset-x-0 flex items-center justify-between rounded-b-lg bg-black/60 px-3 py-2">
              <span className="text-[11px] text-white">{visiblePhotos[lightboxIndex].fileName}</span>
              <span className="text-[11px] text-gray-300">{lightboxIndex + 1} / {visiblePhotos.length}</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
