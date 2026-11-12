-- 구글챗 알림을 장비별 웹훅 주소 + 장비별 알림 종류 설정으로 확장한다.
-- chat_webhook_url     : 이 장비의 알림을 보낼 구글챗 스페이스 웹훅 주소.
--                        NULL 이면 서버 기본 주소(.env 의 EQUIP_CHAT_WEBHOOK_URL)를 쓴다.
-- chat_notify_repair   : 수리 이력 등록 시 발송 (기본 켜짐)
-- chat_notify_vent     : Vent 이력 등록 시 발송 (기본 꺼짐)
-- chat_notify_cleaning : 클리닝 이력 등록 시 발송 (기본 꺼짐)
-- chat_notify_progress : 수리 진행(경과 기록 추가·수리 상태 변경) 시 발송 (기본 꺼짐)
-- 전체 스위치는 기존 chat_notify 그대로다. chat_notify 가 꺼진 장비는 아무것도 보내지 않는다.
-- 주의: 이미 알림이 켜진 장비는 적용 후 "수리 등록"만 발송된다.
--       Vent·클리닝 알림을 계속 받으려면 장비 설정 화면에서 해당 종류를 켜야 한다.
-- IF NOT EXISTS 를 써서 재실행해도 안전하다.

ALTER TABLE equipment.equipments
  ADD COLUMN IF NOT EXISTS chat_webhook_url     text,
  ADD COLUMN IF NOT EXISTS chat_notify_repair   boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS chat_notify_vent     boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS chat_notify_cleaning boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS chat_notify_progress boolean NOT NULL DEFAULT false;
