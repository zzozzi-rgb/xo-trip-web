// 웹·앱이 함께 쓰는 AI 패치 테스트 예제 — 같은 입력, 같은 기대값. 원본은 여기 하나뿐이다.
// 아래 BEGIN/END 사이는 순수 JSON 이어야 한다(웹 테스트와 앱 테스트가 그대로 읽는다).
globalThis.XO_TEST_CASES = /*BEGIN*/{
  "trip": {
    "place": "도쿄",
    "startDate": "2026-12-08",
    "endDate": "2026-12-10",
    "currencyUnit": "엔",
    "days": [
      {"index": 1, "date": "2026-12-08", "weekday": "화"},
      {"index": 2, "date": "2026-12-09", "weekday": "수"},
      {"index": 3, "date": "2026-12-10", "weekday": "목"}
    ],
    "categories": [
      {"key": "MEAL", "label": "식사"},
      {"key": "SHOP", "label": "쇼핑"},
      {"key": "ETC", "label": "기타"}
    ]
  },
  "items": [
    {"id": "a", "day": 1, "time": "09:00", "cat": "MEAL", "title": "아침"},
    {"id": "b", "day": 1, "time": "14:00", "cat": "SHOP", "title": "쇼핑"},
    {"id": "c", "day": 1, "time": "23:00", "cat": "ETC", "title": "야식"},
    {"id": "d", "day": 2, "time": "10:00", "cat": "MEAL", "title": "점심"}
  ],
  "cases": [
    {
      "name": "add 한 건이 시간 순서 자리에 들어감",
      "answer": "{\"xo\":\"patch/1\",\"add\":[{\"day\":1,\"time\":\"12:00\",\"cat\":\"MEAL\",\"title\":\"새 점심\"}]}",
      "expect": {
        "changes": 1,
        "order": {"1": ["a", "ai_1000_1", "b", "c"]},
        "titles": {"ai_1000_1": "새 점심"}
      }
    },
    {
      "name": "새벽 01:00 add 가 그날 맨 아래(23:00 뒤)",
      "answer": "{\"xo\":\"patch/1\",\"add\":[{\"day\":1,\"time\":\"01:00\",\"cat\":\"ETC\",\"title\":\"새벽 산책\"}]}",
      "expect": {
        "changes": 1,
        "order": {"1": ["a", "b", "c", "ai_1000_1"]},
        "titles": {"ai_1000_1": "새벽 산책"}
      }
    },
    {
      "name": "update 로 시간·메모만 바뀌고 나머지 유지",
      "answer": "{\"xo\":\"patch/1\",\"update\":[{\"id\":\"b\",\"time\":\"15:00\",\"memo\":\"새 메모\"}]}",
      "expect": {
        "changes": 1,
        "order": {"1": ["a", "b", "c"]},
        "titles": {"b": "쇼핑"}
      }
    },
    {
      "name": "remove 는 일정을 지운다",
      "answer": "{\"xo\":\"patch/1\",\"remove\":[\"b\"]}",
      "expect": {
        "changes": 1,
        "order": {"1": ["a", "c"]},
        "missing": ["b"]
      }
    },
    {
      "name": "코드펜스·앞뒤 설명이 붙은 답",
      "answer": "좋습니다.\n```json\n{\"xo\":\"patch/1\",\"update\":[{\"id\":\"a\",\"title\":\"아침 식사\"}]}\n```\n필요하면 더 말해 주세요.",
      "expect": {
        "changes": 1,
        "order": {"1": ["a", "b", "c"]},
        "titles": {"a": "아침 식사"}
      }
    },
    {
      "name": "문자열 안에 둥근 따옴표가 든 정상 JSON",
      "answer": "{\"xo\":\"patch/1\",\"update\":[{\"id\":\"a\",\"memo\":\"카페 “라떼” 추천\"}]}",
      "expect": {
        "changes": 1,
        "order": {"1": ["a", "b", "c"]},
        "titles": {"a": "아침"}
      }
    },
    {
      "name": "없는 id update 는 무시",
      "answer": "{\"xo\":\"patch/1\",\"update\":[{\"id\":\"zzz\",\"title\":\"없는 일정\"}]}",
      "expect": {
        "changes": 0,
        "order": {"1": ["a", "b", "c"]},
        "titles": {"a": "아침"}
      }
    },
    {
      "name": "잘못된 JSON → null",
      "answer": "이건 JSON 이 아닙니다.",
      "expect": {"null": true}
    }
  ]
}/*END*/;
