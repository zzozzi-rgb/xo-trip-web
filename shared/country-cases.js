// 나라별 자동 점검 — 여행지마다 통화·시간대·언어·버튼 이름·회화 카드 방식이 맞는지.
// 웹(country.test.html)과 앱(CountryCasesTest.kt)이 이 표 하나를 똑같이 돌린다. 원본은 여기 하나뿐이다.
// 아래 BEGIN/END 사이는 순수 JSON 이어야 한다.
//
// 입력: place·title (+ 선택: currency, languageCode — AI·옛 여행이 넣었거나 비운 경우)
// 기대: currency·timezone = 여행지 표(새 여행을 만들 때 채우는 값, 표에 없으면 "")
//       language = 여행 언어(Trip.language / languageOf), label = 상단 버튼 이름
//       phrase = "builtin"(내장 카드) | "generated"(AI가 만드는 카드) | "none"(한국어 — 카드 필요 없음) | "translate"(언어 모름 — 번역 창)
globalThis.XO_COUNTRY_CASES = /*BEGIN*/{
  "cases": [
    {"name": "도쿄", "place": "도쿄", "title": "도쿄 3박 4일", "expect": {"currency": "JPY", "timezone": "Asia/Tokyo", "language": "ja", "label": "일본어", "phrase": "builtin"}},
    {"name": "오사카", "place": "오사카", "title": "오사카 가족 여행", "expect": {"currency": "JPY", "timezone": "Asia/Tokyo", "language": "ja", "label": "일본어", "phrase": "builtin"}},
    {"name": "교토", "place": "교토", "title": "교토", "expect": {"currency": "JPY", "timezone": "Asia/Tokyo", "language": "ja", "label": "일본어", "phrase": "builtin"}},
    {"name": "후쿠오카", "place": "후쿠오카", "title": "후쿠오카 1박", "expect": {"currency": "JPY", "timezone": "Asia/Tokyo", "language": "ja", "label": "일본어", "phrase": "builtin"}},
    {"name": "삿포로", "place": "삿포로", "title": "겨울 삿포로", "expect": {"currency": "JPY", "timezone": "Asia/Tokyo", "language": "ja", "label": "일본어", "phrase": "builtin"}},
    {"name": "오키나와", "place": "오키나와", "title": "오키나와", "expect": {"currency": "JPY", "timezone": "Asia/Tokyo", "language": "ja", "label": "일본어", "phrase": "builtin"}},
    {"name": "요코하마", "place": "요코하마", "title": "요코하마 15박", "expect": {"currency": "JPY", "timezone": "Asia/Tokyo", "language": "ja", "label": "일본어", "phrase": "builtin"}},
    {"name": "영문 Tokyo", "place": "Tokyo, Japan", "title": "Tokyo", "expect": {"currency": "JPY", "timezone": "Asia/Tokyo", "language": "ja", "label": "일본어", "phrase": "builtin"}},
    {"name": "방콕", "place": "방콕", "title": "방콕", "expect": {"currency": "THB", "timezone": "Asia/Bangkok", "language": "th", "label": "태국어", "phrase": "builtin"}},
    {"name": "치앙마이", "place": "치앙마이", "title": "치앙마이 한 달 살기", "expect": {"currency": "THB", "timezone": "Asia/Bangkok", "language": "th", "label": "태국어", "phrase": "builtin"}},
    {"name": "다낭", "place": "다낭", "title": "다낭 가족", "expect": {"currency": "VND", "timezone": "Asia/Ho_Chi_Minh", "language": "vi", "label": "베트남어", "phrase": "generated"}},
    {"name": "하노이", "place": "하노이", "title": "하노이", "expect": {"currency": "VND", "timezone": "Asia/Ho_Chi_Minh", "language": "vi", "label": "베트남어", "phrase": "generated"}},
    {"name": "타이베이", "place": "타이베이", "title": "타이베이", "expect": {"currency": "TWD", "timezone": "Asia/Taipei", "language": "zh", "label": "중국어", "phrase": "generated"}},
    {"name": "홍콩", "place": "홍콩", "title": "홍콩", "expect": {"currency": "HKD", "timezone": "Asia/Hong_Kong", "language": "zh", "label": "중국어", "phrase": "generated"}},
    {"name": "마카오", "place": "마카오", "title": "마카오", "expect": {"currency": "MOP", "timezone": "Asia/Macau", "language": "zh", "label": "중국어", "phrase": "generated"}},
    {"name": "상하이", "place": "상하이", "title": "상하이", "expect": {"currency": "CNY", "timezone": "Asia/Shanghai", "language": "zh", "label": "중국어", "phrase": "generated"}},
    {"name": "싱가포르", "place": "싱가포르", "title": "싱가포르", "expect": {"currency": "SGD", "timezone": "Asia/Singapore", "language": "en", "label": "영어", "phrase": "builtin"}},
    {"name": "세부", "place": "세부", "title": "세부 리조트", "expect": {"currency": "PHP", "timezone": "Asia/Manila", "language": "en", "label": "영어", "phrase": "builtin"}},
    {"name": "쿠알라룸푸르", "place": "쿠알라룸푸르", "title": "쿠알라룸푸르", "expect": {"currency": "MYR", "timezone": "Asia/Kuala_Lumpur", "language": "ms", "label": "말레이어", "phrase": "generated"}},
    {"name": "발리", "place": "발리", "title": "발리 신혼여행", "expect": {"currency": "IDR", "timezone": "Asia/Makassar", "language": "id", "label": "인도네시아어", "phrase": "generated"}},
    {"name": "파리", "place": "파리", "title": "파리 4월", "expect": {"currency": "EUR", "timezone": "Europe/Paris", "language": "fr", "label": "프랑스어", "phrase": "builtin"}},
    {"name": "니스", "place": "니스", "title": "니스", "expect": {"currency": "EUR", "timezone": "Europe/Paris", "language": "fr", "label": "프랑스어", "phrase": "builtin"}},
    {"name": "로마", "place": "로마", "title": "로마", "expect": {"currency": "EUR", "timezone": "Europe/Rome", "language": "it", "label": "이탈리아어", "phrase": "generated"}},
    {"name": "피렌체", "place": "피렌체", "title": "피렌체 미술관", "expect": {"currency": "EUR", "timezone": "Europe/Rome", "language": "it", "label": "이탈리아어", "phrase": "generated"}},
    {"name": "바르셀로나", "place": "바르셀로나", "title": "바르셀로나 친구와 1박 2일", "expect": {"currency": "EUR", "timezone": "Europe/Madrid", "language": "es", "label": "스페인어", "phrase": "generated"}},
    {"name": "영문 Barcelona", "place": "Barcelona, Spain", "title": "Barcelona", "expect": {"currency": "EUR", "timezone": "Europe/Madrid", "language": "es", "label": "스페인어", "phrase": "generated"}},
    {"name": "마드리드", "place": "마드리드", "title": "마드리드", "expect": {"currency": "EUR", "timezone": "Europe/Madrid", "language": "es", "label": "스페인어", "phrase": "generated"}},
    {"name": "베를린", "place": "베를린", "title": "베를린", "expect": {"currency": "EUR", "timezone": "Europe/Berlin", "language": "de", "label": "독일어", "phrase": "generated"}},
    {"name": "뮌헨", "place": "뮌헨", "title": "뮌헨 맥주 축제", "expect": {"currency": "EUR", "timezone": "Europe/Berlin", "language": "de", "label": "독일어", "phrase": "generated"}},
    {"name": "리스본", "place": "리스본", "title": "리스본", "expect": {"currency": "EUR", "timezone": "Europe/Lisbon", "language": "pt", "label": "포르투갈어", "phrase": "generated"}},
    {"name": "프라하", "place": "프라하", "title": "프라하", "expect": {"currency": "CZK", "timezone": "Europe/Prague", "language": "cs", "label": "체코어", "phrase": "generated"}},
    {"name": "이스탄불", "place": "이스탄불", "title": "이스탄불", "expect": {"currency": "TRY", "timezone": "Europe/Istanbul", "language": "tr", "label": "튀르키예어", "phrase": "generated"}},
    {"name": "암스테르담", "place": "암스테르담", "title": "암스테르담", "expect": {"currency": "EUR", "timezone": "Europe/Amsterdam", "language": "nl", "label": "네덜란드어", "phrase": "generated"}},
    {"name": "오스트리아 빈", "place": "오스트리아 빈", "title": "빈 음악 여행", "expect": {"currency": "EUR", "timezone": "Europe/Vienna", "language": "de", "label": "독일어", "phrase": "generated"}},
    {"name": "런던", "place": "런던", "title": "런던", "expect": {"currency": "GBP", "timezone": "Europe/London", "language": "en", "label": "영어", "phrase": "builtin"}},
    {"name": "취리히", "place": "취리히", "title": "스위스 기차 여행", "expect": {"currency": "CHF", "timezone": "Europe/Zurich", "language": "de", "label": "독일어", "phrase": "generated"}},
    {"name": "하와이", "place": "하와이", "title": "하와이", "expect": {"currency": "USD", "timezone": "Pacific/Honolulu", "language": "en", "label": "영어", "phrase": "builtin"}},
    {"name": "괌", "place": "괌", "title": "괌 가족", "expect": {"currency": "USD", "timezone": "Pacific/Guam", "language": "en", "label": "영어", "phrase": "builtin"}},
    {"name": "뉴욕", "place": "뉴욕", "title": "뉴욕", "expect": {"currency": "USD", "timezone": "America/New_York", "language": "en", "label": "영어", "phrase": "builtin"}},
    {"name": "로스앤젤레스", "place": "로스앤젤레스", "title": "LA 여행", "expect": {"currency": "USD", "timezone": "America/Los_Angeles", "language": "en", "label": "영어", "phrase": "builtin"}},
    {"name": "시드니", "place": "시드니", "title": "시드니", "expect": {"currency": "AUD", "timezone": "Australia/Sydney", "language": "en", "label": "영어", "phrase": "builtin"}},
    {"name": "밴쿠버", "place": "밴쿠버", "title": "밴쿠버", "expect": {"currency": "CAD", "timezone": "America/Vancouver", "language": "en", "label": "영어", "phrase": "builtin"}},
    {"name": "제주(국내)", "place": "제주", "title": "제주 2박", "expect": {"currency": "KRW", "timezone": "Asia/Seoul", "language": "ko", "label": "한국어", "phrase": "none"}},
    {"name": "서울(국내)", "place": "서울", "title": "서울 호캉스", "expect": {"currency": "KRW", "timezone": "Asia/Seoul", "language": "ko", "label": "한국어", "phrase": "none"}},

    {"name": "AI가 언어를 비운 바르셀로나(오늘 아침 문제)", "place": "바르셀로나, 스페인", "title": "바르셀로나 친구와 1박 2일", "currency": "EUR", "languageCode": "", "expect": {"currency": "EUR", "timezone": "Europe/Madrid", "language": "es", "label": "스페인어", "phrase": "generated"}},
    {"name": "AI가 언어를 적은 로마", "place": "Rome", "title": "로마 4월", "currency": "EUR", "languageCode": "it", "expect": {"currency": "EUR", "timezone": "Europe/Rome", "language": "it", "label": "이탈리아어", "phrase": "generated"}},
    {"name": "언어 코드가 대문자", "place": "도쿄", "title": "도쿄", "languageCode": "JA", "expect": {"currency": "JPY", "timezone": "Asia/Tokyo", "language": "ja", "label": "일본어", "phrase": "builtin"}},
    {"name": "모르는 곳 + 유로만(프랑스어로 짐작 금지)", "place": "어느 유럽 소도시", "title": "유럽 소도시", "currency": "EUR", "expect": {"currency": "", "timezone": "", "language": "", "label": "현지어", "phrase": "translate"}},
    {"name": "모르는 곳 + 달러만", "place": "어딘가", "title": "휴가", "currency": "USD", "expect": {"currency": "", "timezone": "", "language": "", "label": "현지어", "phrase": "translate"}},
    {"name": "모르는 곳 + 엔", "place": "어딘가", "title": "휴가", "currency": "JPY", "expect": {"currency": "", "timezone": "", "language": "ja", "label": "일본어", "phrase": "builtin"}},
    {"name": "모르는 곳 + 바트", "place": "어딘가", "title": "휴가", "currency": "THB", "expect": {"currency": "", "timezone": "", "language": "th", "label": "태국어", "phrase": "builtin"}},
    {"name": "'빈티지'는 빈(오스트리아)이 아님", "place": "", "title": "빈티지 숍 투어", "expect": {"currency": "", "timezone": "", "language": "", "label": "현지어", "phrase": "translate"}},
    {"name": "도쿄 빈티지는 일본", "place": "도쿄", "title": "도쿄 빈티지 투어", "expect": {"currency": "JPY", "timezone": "Asia/Tokyo", "language": "ja", "label": "일본어", "phrase": "builtin"}},
    {"name": "Marbella 는 LA 가 아님", "place": "Marbella", "title": "Marbella", "expect": {"currency": "", "timezone": "", "language": "", "label": "현지어", "phrase": "translate"}},
    {"name": "아무것도 없음", "place": "", "title": "", "expect": {"currency": "", "timezone": "", "language": "", "label": "현지어", "phrase": "translate"}}
  ]
}/*END*/;
