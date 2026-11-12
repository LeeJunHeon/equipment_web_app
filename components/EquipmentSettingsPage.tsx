"use client";

import { useState, useEffect } from "react";
import { Plus, Pencil, Trash2, Check, X, Wind, Sparkles, MessageSquare } from "lucide-react";
import type { Equipment } from "@/lib/types";

/** 목록 표시용: 켜진 알림 종류를 "수리·진행" 처럼 짧게 잇는다. */
function chatKindsLabel(eq: Equipment): string {
  const kinds = [
    eq.chatNotifyRepair && "수리",
    eq.chatNotifyVent && "Vent",
    eq.chatNotifyCleaning && "클리닝",
    eq.chatNotifyProgress && "진행",
  ].filter(Boolean);
  return kinds.length > 0 ? kinds.join("·") : "종류 없음";
}

/** 알림은 켜져 있는데 장비별 웹훅 주소가 없어 서버 기본 주소(.env)로 나가는 장비인가. */
function usesDefaultWebhook(eq: Equipment): boolean {
  return !!eq.chatNotify && eq.hasChatWebhookUrl === false;
}

type ChatTestState = { status: "idle" | "sending" | "ok" | "fail"; message: string };
const CHAT_TEST_IDLE: ChatTestState = { status: "idle", message: "" };

interface EquipmentSettingsPageProps {
  isAdmin?: boolean;
}

export default function EquipmentSettingsPage({ isAdmin = false }: EquipmentSettingsPageProps) {
  const [equipments, setEquipments] = useState<Equipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  // 폼 state
  const [formName, setFormName] = useState("");
  const [formCategory, setFormCategory] = useState("");
  const [formIsVent, setFormIsVent] = useState(false);
  const [formIsCleaning, setFormIsCleaning] = useState(true);
  const [formVentInterval, setFormVentInterval] = useState(30);
  const [formCleaningInterval, setFormCleaningInterval] = useState(14);
  const [formChatNotify, setFormChatNotify] = useState(false);
  const [formChatWebhookUrl, setFormChatWebhookUrl] = useState("");
  const [formNotifyRepair, setFormNotifyRepair] = useState(true);
  const [formNotifyVent, setFormNotifyVent] = useState(false);
  const [formNotifyCleaning, setFormNotifyCleaning] = useState(false);
  const [formNotifyProgress, setFormNotifyProgress] = useState(false);
  const [formError, setFormError] = useState("");
  const [chatTest, setChatTest] = useState<ChatTestState>(CHAT_TEST_IDLE);

  const [ventOptions, setVentOptions] = useState<{ id: number; label: string }[]>([]);
  const [cleaningOptions, setCleaningOptions] = useState<{ id: number; label: string }[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [newVentLabel, setNewVentLabel] = useState("");
  const [newCleaningLabel, setNewCleaningLabel] = useState("");
  const [savingVent, setSavingVent] = useState(false);
  const [savingCleaning, setSavingCleaning] = useState(false);

  useEffect(() => {
    fetchEquipments();
    fetchOptions();
  }, []);

  async function fetchEquipments() {
    setLoading(true);
    try {
      const res = await fetch("/api/equipment");
      if (res.ok) setEquipments(await res.json());
    } catch {
      setEquipments([]);
    } finally {
      setLoading(false);
    }
  }

  async function fetchOptions() {
    setOptionsLoading(true);
    try {
      const res = await fetch("/api/log-options");
      if (res.ok) {
        const data = await res.json();
        setVentOptions(data.ventReasons);
        setCleaningOptions(data.cleaningTypes);
      }
    } catch {
      setVentOptions([]);
      setCleaningOptions([]);
    } finally {
      setOptionsLoading(false);
    }
  }

  async function addVentOption() {
    if (!newVentLabel.trim() || savingVent) return;
    setSavingVent(true);
    try {
      const res = await fetch("/api/log-options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "vent", label: newVentLabel.trim() }),
      });
      if (res.ok) {
        const newOpt = await res.json();
        setVentOptions((prev) => [...prev, newOpt]);
        setNewVentLabel("");
      }
    } finally {
      setSavingVent(false);
    }
  }

  async function deleteVentOption(id: number) {
    if (!confirm("이 사유를 삭제하시겠습니까?")) return;
    try {
      await fetch("/api/log-options", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "vent", id }),
      });
      setVentOptions((prev) => prev.filter((o) => o.id !== id));
    } catch {}
  }

  async function addCleaningOption() {
    if (!newCleaningLabel.trim() || savingCleaning) return;
    setSavingCleaning(true);
    try {
      const res = await fetch("/api/log-options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "cleaning", label: newCleaningLabel.trim() }),
      });
      if (res.ok) {
        const newOpt = await res.json();
        setCleaningOptions((prev) => [...prev, newOpt]);
        setNewCleaningLabel("");
      }
    } finally {
      setSavingCleaning(false);
    }
  }

  async function deleteCleaningOption(id: number) {
    if (!confirm("이 유형을 삭제하시겠습니까?")) return;
    try {
      await fetch("/api/log-options", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "cleaning", id }),
      });
      setCleaningOptions((prev) => prev.filter((o) => o.id !== id));
    } catch {}
  }

  // 구글챗 설정 입력값을 새 장비 기본값으로 되돌린다: 수리 등록만 켜짐, 주소 빈 값.
  function resetChatForm() {
    setFormChatWebhookUrl("");
    setFormNotifyRepair(true);
    setFormNotifyVent(false);
    setFormNotifyCleaning(false);
    setFormNotifyProgress(false);
    setFormError("");
    setChatTest(CHAT_TEST_IDLE);
  }

  function startAdd() {
    setIsAdding(true);
    setEditingId(null);
    setFormName("");
    setFormCategory("");
    setFormIsVent(false);
    setFormIsCleaning(true);
    setFormVentInterval(30);
    setFormCleaningInterval(14);
    setFormChatNotify(false);
    resetChatForm();
  }

  function startEdit(eq: Equipment) {
    setEditingId(eq.id);
    setIsAdding(false);
    setFormName(eq.name);
    setFormCategory(eq.category || "");
    setFormIsVent(eq.isVentTarget);
    setFormIsCleaning(eq.isCleaningTarget ?? true);
    setFormVentInterval(eq.ventIntervalDays ?? 30);
    setFormCleaningInterval(eq.cleaningIntervalDays ?? 14);
    setFormChatNotify(eq.chatNotify ?? false);
    setFormChatWebhookUrl(eq.chatWebhookUrl ?? "");
    setFormNotifyRepair(eq.chatNotifyRepair ?? true);
    setFormNotifyVent(eq.chatNotifyVent ?? false);
    setFormNotifyCleaning(eq.chatNotifyCleaning ?? false);
    setFormNotifyProgress(eq.chatNotifyProgress ?? false);
    setFormError("");
    setChatTest(CHAT_TEST_IDLE);
  }

  function cancelEdit() {
    setEditingId(null);
    setIsAdding(false);
    setFormName("");
    setFormCategory("");
    setFormIsVent(false);
    setFormIsCleaning(true);
    setFormVentInterval(30);
    setFormCleaningInterval(14);
    setFormChatNotify(false);
    resetChatForm();
  }

  async function saveEdit() {
    if (!formName.trim()) return;
    const body = {
      name: formName,
      category: formCategory,
      isVentTarget: formIsVent,
      isCleaningTarget: formIsCleaning,
      ventIntervalDays: formVentInterval,
      cleaningIntervalDays: formCleaningInterval,
      chatNotify: formChatNotify,
      // 알림을 꺼도 주소·종류 설정은 그대로 저장해 다시 켰을 때 되살아나게 한다.
      chatWebhookUrl: formChatWebhookUrl.trim(),
      chatNotifyRepair: formNotifyRepair,
      chatNotifyVent: formNotifyVent,
      chatNotifyCleaning: formNotifyCleaning,
      chatNotifyProgress: formNotifyProgress,
    };
    setFormError("");
    try {
      let res: Response | null = null;
      if (isAdding) {
        res = await fetch("/api/equipment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      } else if (editingId !== null) {
        res = await fetch("/api/equipment", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editingId, ...body }),
        });
      }
      if (res && !res.ok) {
        // 웹훅 주소 형식 오류(400) 등 서버가 준 사유를 폼 안에 그대로 보여 준다.
        const data = await res.json().catch(() => null);
        setFormError(typeof data?.error === "string" ? data.error : "저장에 실패했습니다.");
        return;
      }
      cancelEdit();
      await fetchEquipments();
    } catch {
      setFormError("저장에 실패했습니다. 네트워크 상태를 확인해 주세요.");
    }
  }

  // 지금 입력란에 있는 주소로 테스트 메시지를 보낸다(저장 전에도 확인할 수 있게).
  async function sendChatTest() {
    const webhookUrl = formChatWebhookUrl.trim();
    if (!webhookUrl || chatTest.status === "sending") return;
    setChatTest({ status: "sending", message: "보내는 중…" });
    try {
      const res = await fetch("/api/equipment/chat-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ webhookUrl, equipmentName: formName.trim() }),
      });
      if (res.ok) {
        setChatTest({ status: "ok", message: "발송 성공 — 구글챗을 확인하세요." });
      } else {
        const data = await res.json().catch(() => null);
        setChatTest({
          status: "fail",
          message: typeof data?.error === "string" ? data.error : "테스트 발송 실패",
        });
      }
    } catch {
      setChatTest({ status: "fail", message: "테스트 발송 실패 (네트워크 오류)" });
    }
  }

  async function deleteEquipment(id: number) {
    if (!confirm("정말 비활성화하시겠습니까?")) return;
    try {
      await fetch("/api/equipment", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      await fetchEquipments();
    } catch {
      /* noop */
    }
  }

  // 컴포넌트가 아니라 렌더 함수로 둔다. 이 안에서 컴포넌트를 새로 정의하면 렌더마다
  // 다른 컴포넌트로 취급돼 폼이 통째로 다시 마운트되고, 입력 중 포커스가 풀린다.
  const renderFormRow = (compact = false) => (
    <div className={`space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4 ${compact ? "" : "mb-4"}`}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-gray-500">장비명 *</label>
          <input
            type="text"
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            placeholder="장비명을 입력하세요"
            className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-[13px] outline-none focus:border-blue-400"
            autoFocus
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-gray-500">카테고리</label>
          <input
            type="text"
            value={formCategory}
            onChange={(e) => setFormCategory(e.target.value)}
            placeholder="예: CVD, PVD"
            className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-[13px] outline-none focus:border-blue-400"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2 text-[13px] text-gray-700 cursor-pointer">
          <input
            type="checkbox"
            checked={formIsVent}
            onChange={(e) => setFormIsVent(e.target.checked)}
            className="rounded"
          />
          <Wind size={13} className="text-blue-500" />
          Vent 기록 대상
        </label>
        <label className="flex items-center gap-2 text-[13px] text-gray-700 cursor-pointer">
          <input
            type="checkbox"
            checked={formIsCleaning}
            onChange={(e) => setFormIsCleaning(e.target.checked)}
            className="rounded"
          />
          <Sparkles size={13} className="text-green-500" />
          클리닝 기록 대상
        </label>
        <label
          className="flex items-center gap-2 text-[13px] text-gray-700 cursor-pointer"
          title="켜면 아래 설정에 따라 구글챗 스페이스로 알림을 보냅니다"
        >
          <input
            type="checkbox"
            checked={formChatNotify}
            onChange={(e) => setFormChatNotify(e.target.checked)}
            className="rounded"
          />
          <MessageSquare size={13} className="text-indigo-500" />
          구글챗 알림
        </label>
      </div>

      {formChatNotify && (
        <div className="space-y-3 rounded-lg border border-indigo-100 bg-white p-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-gray-500">구글챗 웹훅 주소</label>
            <input
              type="text"
              value={formChatWebhookUrl}
              onChange={(e) => {
                setFormChatWebhookUrl(e.target.value);
                setChatTest(CHAT_TEST_IDLE);
              }}
              placeholder="https://chat.googleapis.com/v1/spaces/..."
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-[13px] outline-none focus:border-blue-400"
            />
            <p className="mt-1 text-[11px] text-gray-400">
              구글챗 스페이스 → 앱 및 통합 → 웹훅에서 복사한 주소. 비워 두면 서버 기본 주소(.env)를 사용합니다.
            </p>
          </div>

          <div>
            <p className="mb-1 text-[11px] font-semibold text-gray-500">알림 종류</p>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              <label className="flex items-center gap-2 text-[13px] text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formNotifyRepair}
                  onChange={(e) => setFormNotifyRepair(e.target.checked)}
                  className="rounded"
                />
                수리 등록
              </label>
              <label className="flex items-center gap-2 text-[13px] text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formNotifyVent}
                  onChange={(e) => setFormNotifyVent(e.target.checked)}
                  className="rounded"
                />
                Vent 등록
              </label>
              <label className="flex items-center gap-2 text-[13px] text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formNotifyCleaning}
                  onChange={(e) => setFormNotifyCleaning(e.target.checked)}
                  className="rounded"
                />
                클리닝 등록
              </label>
              <label className="flex items-center gap-2 text-[13px] text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formNotifyProgress}
                  onChange={(e) => setFormNotifyProgress(e.target.checked)}
                  className="rounded"
                />
                수리 진행 (경과 추가·상태 변경)
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={sendChatTest}
              disabled={!formChatWebhookUrl.trim() || chatTest.status === "sending"}
              className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[12px] font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50"
            >
              <MessageSquare size={13} /> 테스트 메시지 보내기
            </button>
            {chatTest.message && (
              <span
                className={`text-[11px] ${
                  chatTest.status === "ok"
                    ? "text-green-600"
                    : chatTest.status === "fail"
                    ? "text-red-500"
                    : "text-gray-400"
                }`}
              >
                {chatTest.message}
              </span>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-gray-500">
            <Wind size={10} className="inline mr-1 text-blue-400" />
            Vent 주기 (일)
          </label>
          <input
            type="number"
            min={0}
            value={formVentInterval}
            onChange={(e) => setFormVentInterval(Math.max(0, Number(e.target.value)))}
            className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-[13px] outline-none focus:border-blue-400"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-gray-500">
            <Sparkles size={10} className="inline mr-1 text-green-400" />
            클리닝 주기 (일)
          </label>
          <input
            type="number"
            min={0}
            value={formCleaningInterval}
            onChange={(e) => setFormCleaningInterval(Math.max(0, Number(e.target.value)))}
            className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-[13px] outline-none focus:border-blue-400"
          />
        </div>
      </div>

      {formError && <p className="text-[12px] text-red-500">{formError}</p>}

      <div className="flex justify-end gap-2 pt-1">
        <button
          onClick={cancelEdit}
          className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[12px] font-medium text-gray-600 hover:bg-gray-50"
        >
          <X size={13} /> 취소
        </button>
        <button
          onClick={saveEdit}
          disabled={!formName.trim()}
          className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-[12px] font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          <Check size={13} /> 저장
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* 헤더 */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[15px] font-bold text-gray-900">장비 설정</h2>
          <p className="text-[12px] text-gray-400 mt-0.5">장비 목록과 PM 주기를 관리합니다.</p>
        </div>
        {isAdmin && (
          <button onClick={startAdd} className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-[13px] font-semibold text-white hover:bg-blue-700 transition-colors">
            <Plus size={15} /> 장비 추가
          </button>
        )}
      </div>

      {/* 장비 추가 폼 */}
      {isAdding && renderFormRow()}

      {/* 로딩 */}
      {loading && (
        <div className="space-y-2">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-16 bg-gray-100 rounded-xl animate-pulse" />
          ))}
        </div>
      )}

      {/* 장비 없음 */}
      {!loading && equipments.length === 0 && !isAdding && (
        <div className="py-16 text-center text-gray-400 text-[13px]">
          등록된 장비가 없습니다. 장비를 추가해주세요.
        </div>
      )}

      {/* 데스크탑: 테이블 */}
      {!loading && equipments.length > 0 && (
        <>
          {/* 테이블 — sm 이상에서만 표시 */}
          <div className="hidden sm:block bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50 text-left">
                  <th className="px-4 py-3 font-semibold text-gray-500">장비명</th>
                  <th className="px-4 py-3 font-semibold text-gray-500">카테고리</th>
                  <th className="px-4 py-3 font-semibold text-gray-500 text-center">Vent</th>
                  <th className="px-4 py-3 font-semibold text-gray-500 text-center">클리닝</th>
                  <th className="px-4 py-3 font-semibold text-gray-500 text-center">Vent 주기</th>
                  <th className="px-4 py-3 font-semibold text-gray-500 text-center">클리닝 주기</th>
                  <th className="px-4 py-3 font-semibold text-gray-500 text-center">구글챗</th>
                  <th className="px-4 py-3 font-semibold text-gray-500 text-right">액션</th>
                </tr>
              </thead>
              <tbody>
                {equipments.map((eq) => (
                  <>
                    <tr key={eq.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 font-semibold text-gray-900">{eq.name}</td>
                      <td className="px-4 py-3 text-gray-500">{eq.category ?? "—"}</td>
                      <td className="px-4 py-3 text-center">
                        {eq.isVentTarget
                          ? <span className="inline-block rounded-full bg-blue-100 text-blue-700 text-[10px] font-medium px-2 py-0.5">대상</span>
                          : <span className="text-gray-300">—</span>}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {eq.isCleaningTarget !== false
                          ? <span className="inline-block rounded-full bg-green-100 text-green-700 text-[10px] font-medium px-2 py-0.5">대상</span>
                          : <span className="inline-block rounded-full bg-gray-100 text-gray-500 text-[10px] font-medium px-2 py-0.5">제외</span>}
                      </td>
                      <td className="px-4 py-3 text-center text-gray-600">
                        {eq.ventIntervalDays === 0 ? "없음" : `${eq.ventIntervalDays ?? 30}일`}
                      </td>
                      <td className="px-4 py-3 text-center text-gray-600">
                        {eq.cleaningIntervalDays === 0 ? "없음" : `${eq.cleaningIntervalDays ?? 14}일`}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {eq.chatNotify ? (
                          <div
                            className="inline-flex flex-col items-center gap-0.5 whitespace-nowrap"
                            title={`알림 종류: ${chatKindsLabel(eq)}${usesDefaultWebhook(eq) ? " / 주소 없음(기본 주소 사용)" : ""}`}
                          >
                            <span className="inline-flex items-center gap-1">
                              <span className="inline-block rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-medium px-2 py-0.5">켜짐</span>
                              <span className="text-[10px] text-gray-500">{chatKindsLabel(eq)}</span>
                            </span>
                            {usesDefaultWebhook(eq) && (
                              <span className="text-[10px] text-amber-600">주소 없음(기본 주소 사용)</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {isAdmin && (
                            <>
                              <button onClick={() => editingId === eq.id ? cancelEdit() : startEdit(eq)} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"><Pencil size={13} /></button>
                              <button onClick={() => deleteEquipment(eq.id)} className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-500 transition-colors"><Trash2 size={13} /></button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                    {editingId === eq.id && (
                      <tr key={`edit-${eq.id}`}>
                        <td colSpan={8} className="px-4 py-3 bg-blue-50/50">
                          {renderFormRow(true)}
                        </td>
                      </tr>
                    )}
                  </>
                ))}
              </tbody>
            </table>
          </div>

          {/* 모바일: 카드 */}
          <div className="sm:hidden space-y-3">
            {equipments.map((eq) => (
              <div key={eq.id}>
                <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <p className="text-[14px] font-bold text-gray-900">{eq.name}</p>
                      <p className="text-[11px] text-gray-400">{eq.category ?? "미분류"}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      {isAdmin && (
                        <>
                          <button onClick={() => editingId === eq.id ? cancelEdit() : startEdit(eq)} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"><Pencil size={14} /></button>
                          <button onClick={() => deleteEquipment(eq.id)} className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-500"><Trash2 size={14} /></button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    {eq.isVentTarget && (
                      <span className="flex items-center gap-1 rounded-full bg-blue-100 text-blue-700 px-2 py-0.5 font-medium">
                        <Wind size={10} /> Vent 대상{(eq.ventIntervalDays ?? 30) > 0 ? ` · ${eq.ventIntervalDays ?? 30}일 주기` : " · 주기 없음"}
                      </span>
                    )}
                    {eq.isCleaningTarget !== false ? (
                      <span className="flex items-center gap-1 rounded-full bg-green-100 text-green-700 px-2 py-0.5 font-medium">
                        <Sparkles size={10} /> 클리닝 대상{(eq.cleaningIntervalDays ?? 14) > 0 ? ` · ${eq.cleaningIntervalDays ?? 14}일 주기` : " · 주기 없음"}
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 rounded-full bg-gray-100 text-gray-500 px-2 py-0.5 font-medium">
                        <Sparkles size={10} /> 클리닝 제외
                      </span>
                    )}
                    {eq.chatNotify && (
                      <span className="flex items-center gap-1 whitespace-nowrap rounded-full bg-indigo-100 text-indigo-700 px-2 py-0.5 font-medium">
                        <MessageSquare size={10} /> 구글챗 · {chatKindsLabel(eq)}
                      </span>
                    )}
                    {usesDefaultWebhook(eq) && (
                      <span className="whitespace-nowrap rounded-full bg-amber-100 text-amber-700 px-2 py-0.5 font-medium">
                        주소 없음(기본 주소 사용)
                      </span>
                    )}
                  </div>
                </div>
                {editingId === eq.id && <div className="mt-2">{renderFormRow(true)}</div>}
              </div>
            ))}
          </div>
        </>
      )}
      {/* ── Vent 사유 / 클리닝 유형 관리 ── */}
      <div className="border-t border-gray-100 pt-5 space-y-5">

        {/* Vent 사유 */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Wind size={15} className="text-blue-500" />
            <div>
              <h2 className="text-[15px] font-bold text-gray-900">Vent 사유 관리</h2>
              <p className="text-[12px] text-gray-400 mt-0.5">이력 등록 시 표시될 Vent 사유 목록</p>
            </div>
          </div>
          {optionsLoading ? (
            <div className="h-10 bg-gray-100 rounded-xl animate-pulse" />
          ) : (
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
              {ventOptions.map((opt, idx) => (
                <div
                  key={opt.id}
                  className={`flex items-center justify-between px-4 py-2.5 text-[13px] ${
                    idx !== ventOptions.length - 1 ? "border-b border-gray-50" : ""
                  }`}
                >
                  <span className="text-gray-800">{opt.label}</span>
                  {isAdmin && (
                    <button
                      onClick={() => deleteVentOption(opt.id)}
                      className="rounded-lg p-1.5 text-gray-300 hover:bg-red-50 hover:text-red-500 transition-colors"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              ))}
              {ventOptions.length === 0 && (
                <div className="py-6 text-center text-[12px] text-gray-400">등록된 사유가 없습니다.</div>
              )}
            </div>
          )}
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              value={newVentLabel}
              onChange={(e) => setNewVentLabel(e.target.value)}
              placeholder="새 사유 이름 입력"
              className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-[12px] outline-none focus:border-blue-400"
              onKeyDown={(e) => { if (e.key === "Enter") addVentOption(); }}
            />
            <button
              onClick={addVentOption}
              disabled={!newVentLabel.trim() || savingVent}
              className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-[12px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Plus size={13} /> 추가
            </button>
          </div>
        </div>

        {/* 클리닝 유형 */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Sparkles size={15} className="text-green-500" />
            <div>
              <h2 className="text-[15px] font-bold text-gray-900">클리닝 유형 관리</h2>
              <p className="text-[12px] text-gray-400 mt-0.5">이력 등록 시 표시될 클리닝 유형 목록</p>
            </div>
          </div>
          {optionsLoading ? (
            <div className="h-10 bg-gray-100 rounded-xl animate-pulse" />
          ) : (
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
              {cleaningOptions.map((opt, idx) => (
                <div
                  key={opt.id}
                  className={`flex items-center justify-between px-4 py-2.5 text-[13px] ${
                    idx !== cleaningOptions.length - 1 ? "border-b border-gray-50" : ""
                  }`}
                >
                  <span className="text-gray-800">{opt.label}</span>
                  {isAdmin && (
                    <button
                      onClick={() => deleteCleaningOption(opt.id)}
                      className="rounded-lg p-1.5 text-gray-300 hover:bg-red-50 hover:text-red-500 transition-colors"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              ))}
              {cleaningOptions.length === 0 && (
                <div className="py-6 text-center text-[12px] text-gray-400">등록된 유형이 없습니다.</div>
              )}
            </div>
          )}
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              value={newCleaningLabel}
              onChange={(e) => setNewCleaningLabel(e.target.value)}
              placeholder="새 유형 이름 입력"
              className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-[12px] outline-none focus:border-blue-400"
              onKeyDown={(e) => { if (e.key === "Enter") addCleaningOption(); }}
            />
            <button
              onClick={addCleaningOption}
              disabled={!newCleaningLabel.trim() || savingCleaning}
              className="flex items-center gap-1 rounded-lg bg-green-600 px-3 py-2 text-[12px] font-semibold text-white hover:bg-green-700 disabled:opacity-50"
            >
              <Plus size={13} /> 추가
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
