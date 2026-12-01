"use strict";

// 앱의 app/src/main/assets/samples/tokyo_3n4d.json 을 그대로 옮긴 예시 여행.
// 탐색 화면의 [예시 여행 둘러보기]에서 이 데이터를 여행 목록에 넣는다.
globalThis.XO_SAMPLE_TRIP = {
  "schemaVersion": 1,
  "id": "sample-tokyo-3n4d",
  "title": "예시 · 도쿄 3박4일",
  "place": "도쿄",
  "dateRange": "샘플 · 3박 4일",
  "startDate": "",
  "endDate": "",
  "stay": "신주쿠 비즈니스 호텔 3박 (조식 포함)",
  "currency": "JPY",
  "currencySymbol": "¥",
  "currencyUnit": "엔",
  "krwPerUnit": 9.2,
  "timezone": "Asia/Tokyo",
  "languageCode": "ja",
  "mapNote": "공개 샘플 여행 팩입니다. 실제 개인정보 없이 30초 체험용으로 만들었습니다.",
  "categories": [
    { "key": "MEAL", "label": "식사", "glyph": "食" },
    { "key": "CAFE", "label": "카페", "glyph": "珈" },
    { "key": "SEE", "label": "명소", "glyph": "景" },
    { "key": "SHOP", "label": "쇼핑", "glyph": "買" },
    { "key": "MOVE", "label": "이동", "glyph": "移" }
  ],
  "filters": [
    { "label": "전체", "cats": [] },
    { "label": "명소", "cats": ["SEE"] },
    { "label": "식사·카페", "cats": ["MEAL", "CAFE"] },
    { "label": "쇼핑", "cats": ["SHOP"] }
  ],
  "days": [
    { "index": 1, "date": "", "weekday": "", "headline": "도착 · 신주쿠", "summary": "하네다 도착 → 호텔 체크인 → 신주쿠 산책 → 라멘 저녁" },
    { "index": 2, "date": "", "weekday": "", "headline": "시부야 · 하라주쿠", "summary": "메이지 신궁 → 하라주쿠 → 시부야 스카이 → 이자카야" },
    { "index": 3, "date": "", "weekday": "", "headline": "아사쿠사 · 우에노", "summary": "센소지 → 아사쿠사 점심 → 우에노 공원 → 아키하바라" },
    { "index": 4, "date": "", "weekday": "", "headline": "츠키지 · 귀국", "summary": "츠키지 아침 → 긴자 쇼핑 → 하네다 출국" }
  ],
  "items": [
    { "id": "t1-01", "day": 1, "time": "11:10", "cat": "MOVE", "title": "하네다 공항 도착 · 신주쿠 이동", "route": "모노레일 → 하마마츠초 → JR 약 45분", "cost": 700, "status": "", "statusTone": "none", "memo": "짐은 호텔에 먼저 맡깁니다", "mapQuery": "Haneda Airport", "durationMinutes": 60, "isFixedTime": true },
    { "id": "t1-02", "day": 1, "time": "13:00", "cat": "MOVE", "title": "호텔 체크인 · 짐 맡기기", "route": "신주쿠역 동쪽 출구 도보 6분", "cost": 0, "status": "확정", "statusTone": "positive", "memo": "체크인 15:00 · 짐 보관 무료", "mapQuery": "Shinjuku Station", "durationMinutes": 40, "isFixedTime": true },
    { "id": "t1-03", "day": 1, "time": "14:30", "cat": "SEE", "title": "신주쿠 교엔 산책", "route": "호텔에서 도보 12분", "cost": 500, "status": "", "statusTone": "none", "memo": "입장 마감 16:00", "mapQuery": "Shinjuku Gyoen National Garden", "durationMinutes": 90, "isFixedTime": false, "lat": 35.6852, "lon": 139.7100 },
    { "id": "t1-04", "day": 1, "time": "18:30", "cat": "MEAL", "title": "저녁: 신주쿠 라멘", "route": "도보 8분", "cost": 1200, "status": "", "statusTone": "none", "memo": "현금만 · 줄이 길면 옆집", "mapQuery": "Shinjuku, Tokyo", "durationMinutes": 60, "isFixedTime": false },

    { "id": "t2-01", "day": 2, "time": "09:30", "cat": "SEE", "title": "메이지 신궁", "route": "JR 하라주쿠역 도보 5분", "cost": 0, "status": "", "statusTone": "none", "memo": "숲길이 시원합니다", "mapQuery": "Meiji Jingu", "durationMinutes": 90, "isFixedTime": false, "lat": 35.6764, "lon": 139.6993 },
    { "id": "t2-02", "day": 2, "time": "11:30", "cat": "SHOP", "title": "하라주쿠 · 오모테산도 쇼핑", "route": "도보", "cost": 0, "status": "", "statusTone": "none", "memo": "편집숍 위주로", "mapQuery": "Harajuku, Tokyo", "durationMinutes": 120, "isFixedTime": false },
    { "id": "t2-03", "day": 2, "time": "14:00", "cat": "CAFE", "title": "오모테산도 카페", "route": "도보 5분", "cost": 900, "status": "", "statusTone": "none", "memo": "", "mapQuery": "Omotesando, Tokyo", "durationMinutes": 50, "isFixedTime": false },
    { "id": "t2-04", "day": 2, "time": "17:30", "cat": "SEE", "title": "시부야 스카이 전망대", "route": "시부야역 직결", "cost": 2500, "status": "예약", "statusTone": "positive", "memo": "일몰 30분 전 입장", "mapQuery": "Shibuya Sky", "durationMinutes": 90, "isFixedTime": true, "lat": 35.6580, "lon": 139.7016 },
    { "id": "t2-05", "day": 2, "time": "19:30", "cat": "MEAL", "title": "저녁: 시부야 이자카야", "route": "도보 6분", "cost": 3500, "status": "", "statusTone": "none", "memo": "2시간 무제한 코스", "mapQuery": "Shibuya, Tokyo", "durationMinutes": 120, "isFixedTime": false },

    { "id": "t3-01", "day": 3, "time": "09:00", "cat": "SEE", "title": "센소지 · 나카미세", "route": "지하철 아사쿠사역 도보 5분", "cost": 0, "status": "", "statusTone": "none", "memo": "이른 아침이 한적", "mapQuery": "Senso-ji", "durationMinutes": 120, "isFixedTime": false, "lat": 35.7148, "lon": 139.7967 },
    { "id": "t3-02", "day": 3, "time": "11:30", "cat": "MEAL", "title": "점심: 아사쿠사 덴동", "route": "도보 4분", "cost": 1800, "status": "", "statusTone": "none", "memo": "", "mapQuery": "Asakusa, Tokyo", "durationMinutes": 60, "isFixedTime": false },
    { "id": "t3-03", "day": 3, "time": "13:30", "cat": "SEE", "title": "우에노 공원 · 박물관", "route": "지하철 우에노역", "cost": 1000, "status": "", "statusTone": "none", "memo": "국립박물관은 월요일 휴관", "mapQuery": "Ueno Park", "durationMinutes": 150, "isFixedTime": false, "lat": 35.7148, "lon": 139.7732 },
    { "id": "t3-04", "day": 3, "time": "16:30", "cat": "SHOP", "title": "아키하바라 전자상가", "route": "JR 아키하바라역", "cost": 0, "status": "", "statusTone": "none", "memo": "면세는 여권 지참", "mapQuery": "Akihabara, Tokyo", "durationMinutes": 120, "isFixedTime": false },

    { "id": "t4-01", "day": 4, "time": "07:30", "cat": "MEAL", "title": "츠키지 아침 시장", "route": "지하철 츠키지역 도보 3분", "cost": 2000, "status": "", "statusTone": "none", "memo": "현금·이른 시간", "mapQuery": "Tsukiji Outer Market", "durationMinutes": 90, "isFixedTime": false, "lat": 35.6655, "lon": 139.7707 },
    { "id": "t4-02", "day": 4, "time": "10:00", "cat": "SHOP", "title": "긴자 쇼핑", "route": "지하철 히가시긴자역", "cost": 0, "status": "", "statusTone": "none", "memo": "면세 카운터 확인", "mapQuery": "Ginza, Tokyo", "durationMinutes": 120, "isFixedTime": false },
    { "id": "t4-03", "day": 4, "time": "13:00", "cat": "MOVE", "title": "하네다 공항 출국", "route": "긴자 → 하네다 약 40분 · 2시간 전 도착", "cost": 700, "status": "확정", "statusTone": "positive", "memo": "면세·환급은 출국장 안", "mapQuery": "Haneda Airport", "durationMinutes": 180, "isFixedTime": true }
  ],
  "spots": [
    { "name": "신주쿠 교엔", "cat": "SEE", "day": 1, "whenText": "1일차 14:30", "place": "Shinjuku Gyoen", "route": "신주쿠역 도보 12분", "cost": 500, "memo": "입장 마감 16:00" },
    { "name": "메이지 신궁", "cat": "SEE", "day": 2, "whenText": "2일차 09:30", "place": "Meiji Jingu", "route": "하라주쿠역 도보 5분", "cost": 0, "memo": "숲길 산책" },
    { "name": "시부야 스카이", "cat": "SEE", "day": 2, "whenText": "2일차 17:30", "place": "Shibuya Sky", "route": "시부야역 직결", "cost": 2500, "memo": "일몰 시간대" },
    { "name": "센소지", "cat": "SEE", "day": 3, "whenText": "3일차 09:00", "place": "Senso-ji", "route": "아사쿠사역 도보 5분", "cost": 0, "memo": "이른 아침" },
    { "name": "츠키지 장외시장", "cat": "MEAL", "day": 4, "whenText": "4일차 07:30", "place": "Tsukiji Outer Market", "route": "츠키지역 도보 3분", "cost": 2000, "memo": "현금" }
  ],
  "tickets": [
    { "id": "t-tk-air-in", "type": "flight", "title": "샘플 항공 KE705", "subtitle": "09:00 인천 → 11:10 하네다 · 이코노미", "code": "", "note": "샘플 항공권 · 좌석 미지정", "url": "", "phone": "" },
    { "id": "t-tk-air-out", "type": "flight", "title": "샘플 항공 KE706", "subtitle": "14:00 하네다 → 16:30 인천 · 이코노미", "code": "", "note": "샘플 항공권 · 좌석 미지정", "url": "", "phone": "" },
    { "id": "t-tk-skytree", "type": "booking", "title": "시부야 스카이 시간 지정권", "subtitle": "17:30 입장 · 성인 1매", "code": "", "note": "샘플 예약 · 일몰 30분 전 입장", "url": "https://www.shibuya-scramble-square.com/sky/", "phone": "" }
  ],
  "reservations": [
    { "title": "신주쿠 비즈니스 호텔", "badge": "숙소", "tone": "positive", "code": "", "lines": ["체크인 15:00 · 체크아웃 11:00", "조식 06:30~09:30", "샘플 예약입니다"], "phone": "" }
  ],
  "checklist": [
    { "key": "t-chk-1", "text": "여권 유효기간 6개월 확인", "due": "출발 2주 전" },
    { "key": "t-chk-2", "text": "일본 eSIM 설치", "due": "출발 전날" },
    { "key": "t-chk-3", "text": "시부야 스카이 티켓 저장", "due": "출발 3일 전" }
  ],
  "packing": [
    { "key": "t-pack-1", "text": "110V 돼지코 · 보조배터리", "due": "" },
    { "key": "t-pack-2", "text": "편한 신발 · 얇은 겉옷", "due": "" }
  ],
  "guides": [
    { "title": "인터넷 · eSIM", "kicker": "도착 전", "bullets": ["한국에서 eSIM 미리 설치", "도착 후 데이터 로밍 ON", "안 되면 재부팅 후 다시 켜기"], "action": "", "actionLabel": "", "actionUrl": "" },
    { "title": "전철 · 교통", "kicker": "이동", "bullets": ["Suica/PASMO 또는 휴대폰 교통카드", "JR·지하철 환승은 역 안내판 확인", "택시는 GO 앱 또는 Uber"], "action": "", "actionLabel": "", "actionUrl": "" }
  ],
  "emergency": [
    { "label": "경찰", "number": "110", "note": "긴급" },
    { "label": "구급·화재", "number": "119", "note": "긴급" }
  ],
  "costs": [
    { "label": "항공 (왕복)", "amount": 620000, "unit": "원", "note": "샘플 값" },
    { "label": "숙소 3박", "amount": 54000, "unit": "엔", "note": "조식 포함 · 샘플 값" },
    { "label": "식비·입장료", "amount": 38000, "unit": "엔", "note": "1인 기준 · 샘플 값" }
  ],
  "costHeadline": "1인 약 1,700,000원 (샘플 추정)",
  "costNotes": ["샘플 여행 팩의 예시 금액입니다"],
  "sources": "XO Trip 공개 샘플 여행 팩 · 개인정보 없음"
};
