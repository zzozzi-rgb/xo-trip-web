"use strict";

// ---- 회화 문장 팩 (ui/LanguagePacks.kt · ui/JapanesePhrases.kt) -----------
// 여행의 languageCode 로 팩을 고른다. 팩이 없으면 번역 시트로 간다.
// ShowCard = { title, japanese, korean, reading } — trip-model.js 의 showCards 와 같은 모양.

globalThis.XO_PHRASES = (() => {
  const RESERVATION_TITLE = "예약자";

  // 시트가 상황을 늘어놓는 순서. 긴급은 맨 뒤.
  const SITUATION_ORDER = ["restaurant", "shop", "camera", "stay", "move", "basic", "emergency"];

  const SITUATION_LABELS = {
    restaurant: "식당 · 이자카야 · 카페",
    shop: "쇼핑 · 빈티지",
    camera: "카메라 · 필름",
    stay: "호텔 · 짐",
    move: "택시 · 이동",
    basic: "어디서나",
    emergency: "긴급 · 도움",
  };

  // 일본 밖의 여행에 쓰는 상황 이름.
  const GENERIC_LABELS = {
    restaurant: "식당 · 카페 · 계산",
    shop: "쇼핑 · 상점",
    stay: "숙소 · 짐 · 체크인",
    move: "택시 · 길찾기",
    basic: "어디서나",
    emergency: "긴급 · 도움",
  };

  function card(title, japanese, reading, korean) {
    return { title, japanese, korean, reading };
  }

  // ---- 일본어 (JapanesePhrases.kt 의 59문장) -------------------------------

  const jaRestaurant = [
    card("예약자", "予約しています。", "요야쿠 시테이마스", "예약했어요"),
    card("자리 있나요", "入れますか？", "하이레마스카", "자리 있나요?"),
    card("예약 없이", "予約していません。席は空いていますか？", "요야쿠 시테이마센. 세키와 아이테이마스카", "예약은 안 했는데 빈자리가 있나요?"),
    card("영어 메뉴", "英語のメニューはありますか？", "에-고노 메뉴-와 아리마스카", "영어 메뉴 있나요?"),
    card("오늘 추천", "今日のおすすめは何ですか？", "쿄-노 오스스메와 난데스카", "오늘 추천 메뉴가 뭔가요?"),
    card("물 더", "お水をもう一杯ください。", "오미즈오 모- 잇파이 쿠다사이", "물 한 잔 더 주세요"),
    card("따로 계산", "別々に会計できますか？", "베쓰베쓰니 카이케- 데키마스카", "따로 계산되나요?"),
    card("카드", "カードは使えますか？", "카-도와 쓰카에마스카", "카드(트래블월렛) 되나요?"),
    card("영수증", "領収書をお願いします。", "료-슈-쇼오 오네가이시마스", "영수증 부탁합니다"),
    card("알레르기", "卵アレルギーがあります。\nこの料理に卵は入っていますか？", "타마고 아레루기-가 아리마스. 코노 료-리니 타마고와 하잇테이마스카", "알레르기가 있어요. 이 요리에 달걀이 들어 있나요?"),
    card("계산", "お会計をお願いします。", "오카이케-오 오네가이시마스", "계산해 주세요"),
    card("이거 주세요", "これをください。", "코레오 쿠다사이", "이거 주세요 (메뉴를 가리키며)"),
    card("예약 시간", "予約している者です。", "요야쿠 시테이루 모노데스", "예약한 사람이에요"),
    card("맛있다", "とても美味しいです。", "토테모 오이시-데스", "아주 맛있어요"),
  ];

  const jaCamera = [
    card("쇼케이스", "ショーケースの中の物を見せてもらえますか？", "쇼-케-스노 나카노 모노오 미세테 모라에마스카", "쇼케이스 안 실물 좀 볼 수 있을까요?"),
    card("작동 테스트", "動作とシャッターを試してもいいですか？", "도-사토 샷타-오 타메시테모 이-데스카", "작동과 셔터 테스트해 봐도 되나요?"),
    card("노출계", "露出計が動くか確認してもらえますか？", "로슈츠케-가 우고쿠카 카쿠닌시테 모라에마스카", "노출계 작동하는지 확인해 줄 수 있나요?"),
    card("곰팡이·흠집", "レンズにカビや傷はありませんか？", "렌즈니 카비야 키즈와 아리마센카", "렌즈에 곰팡이나 흠집은 없나요?"),
    card("필름 확인", "フィルムを入れて確認できますか？", "휘루무오 이레테 카쿠닌 데키마스카", "필름을 넣어서 확인할 수 있나요?"),
  ];

  const jaShop = [
    card("면세", "免税できますか？", "멘제- 데키마스카", "면세(Tax-Free) 되나요?"),
    card("면세 카운터", "免税カウンターはどこですか？", "멘제- 카운타-와 도코데스카", "면세 카운터가 어디예요?"),
    card("입어보기", "試着してもいいですか？", "시챠쿠 시테모 이-데스카", "입어봐도 될까요?"),
    card("다른 사이즈", "他のサイズはありますか？", "호카노 사이즈와 아리마스카", "다른 사이즈 있나요?"),
    card("가격", "これはいくらですか？", "코레와 이쿠라데스카", "이거 얼마예요?"),
    card("쿠폰", "このクーポンは使えますか？", "코노 쿠-폰와 쓰카에마스카", "이 쿠폰 쓸 수 있나요?"),
    card("재고", "在庫はありますか？", "자이코와 아리마스카", "재고 있나요?"),
    card("봉투", "袋をお願いします。", "후쿠로오 오네가이시마스", "봉투 주세요"),
  ];

  const jaStay = [
    card("체크인", "チェックインをお願いします。", "쳇쿠인오 오네가이시마스", "체크인 부탁합니다"),
    card("체크인 전 짐", "チェックイン前に荷物を預かってもらえますか？", "쳇쿠인 마에니 니모쓰오 아즈캇테 모라에마스카", "체크인 전에 짐 맡길 수 있나요?"),
    card("체크아웃 후 짐", "チェックアウト後、荷物を預かってもらえますか？", "쳇쿠아우토 고, 니모쓰오 아즈캇테 모라에마스카", "체크아웃 후 짐 맡길 수 있나요?"),
    card("냉장 보관", "冷蔵庫で保管してもらえますか？", "레-조-코데 호칸시테 모라에마스카", "냉장 보관해 주실 수 있나요?"),
    card("택배 수령", "荷物を受け取りに来ました。", "니모쓰오 우케토리니 키마시타", "짐을 받으러 왔어요"),
    card("맡긴 짐 찾기", "預けた荷物を受け取りに来ました。", "아즈케타 니모츠오 우케토리니 키마시타", "맡긴 짐 찾으러 왔어요"),
    card("여권", "パスポートはこちらです。", "파스포-토와 코치라데스", "여권 여기 있습니다"),
    card("예약 번호", "予約番号はこちらです。", "요야쿠 방고-와 코치라데스", "예약 번호는 이거예요 (화면을 함께 보여 주세요)"),
    card("조식 시간", "朝食は何時からですか？", "쵸-쇼쿠와 난지카라데스카", "조식은 몇 시부터인가요?"),
    card("와이파이", "客室のWi-Fiパスワードを教えてください。", "캬쿠시쓰노 와이파이 파스와-도오 오시에테 쿠다사이", "객실 와이파이 비밀번호 알려 주세요"),
  ];

  const jaMove = [
    card("이 주소로", "この住所までお願いします。", "코노 주-쇼마데 오네가이시마스", "이 주소까지 가 주세요"),
    card("이 지도로", "この地図の場所までお願いします。", "코노 지즈노 바쇼마데 오네가이시마스", "이 지도에 나온 곳까지 가 주세요"),
    card("공항까지", "空港までお願いします。", "쿠-코-마데 오네가이시마스", "공항까지 가 주세요"),
    card("여기서 내려주세요", "ここで降ろしてください。", "코코데 오로시테 쿠다사이", "여기서 내려 주세요"),
    card("카드 결제", "カードで払えますか？", "카-도데 하라에마스카", "카드로 결제되나요?"),
    card("몇 분?", "この住所まで何分くらいですか？", "코노 주-쇼마데 난푼 쿠라이데스카", "이 주소까지 몇 분쯤 걸리나요?"),
    card("가까운 역", "一番近い駅はどこですか？", "이치방 치카이 에키와 도코데스카", "가장 가까운 역이 어디예요?"),
  ];

  const jaBasic = [
    card("일본어 못해요", "日本語ができません。\n英語でお願いします。", "니혼고가 데키마센. 에-고데 오네가이시마스", "일본어를 못해요. 영어로 부탁합니다"),
    card("화장실", "トイレはどこですか？", "토이레와 도코데스카", "화장실이 어디예요?"),
    card("사진", "写真を撮ってもいいですか？", "샤신오 톳테모 이-데스카", "사진 찍어도 될까요?"),
    card("감사", "ありがとうございます。", "아리가토- 고자이마스", "고맙습니다"),
    card("실례", "すみません。", "스미마센", "실례합니다 · 죄송합니다"),
    card("ATM", "近くにATMはありますか？", "치카쿠니 에-티-엠와 아리마스카", "근처에 ATM 있나요?"),
    card("무료 와이파이", "無料のWi-Fiはありますか？", "무료-노 와이파이와 아리마스카", "무료 와이파이 있나요?"),
    card("이게 뭐예요", "これは何ですか？", "코레와 난데스카", "이게 뭐예요?"),
  ];

  const jaEmergency = [
    card("병원", "病院に行きたいです。", "뵤-인니 이키타이데스", "병원에 가고 싶어요"),
    card("아이가 열이 나요", "子どもが熱を出しました。", "코도모가 네쓰오 다시마시타", "아이가 열이 나요"),
    card("약국", "薬局はどこですか？", "얏쿄쿠와 도코데스카", "약국이 어디예요?"),
    card("여권 분실", "パスポートをなくしました。", "파스포-토오 나쿠시마시타", "여권을 잃어버렸어요"),
    card("아이를 잃어버렸어요", "子どもが迷子になりました。", "코도모가 마이고니 나리마시타", "아이를 잃어버렸어요"),
    card("경찰 불러 주세요", "警察を呼んでください。", "케-사쓰오 욘데 쿠다사이", "경찰을 불러 주세요"),
    card("구급차", "救急車を呼んでください。", "큐-큐-샤오 욘데 쿠다사이", "구급차를 불러 주세요"),
  ];

  const packs = {
    ja: {
      code: "ja",
      label: "일본어",
      native: "日本語",
      locale: "ja-JP",
      reservation: name => name + " で予約しています。",
      labels: {},
      groups: {
        restaurant: jaRestaurant,
        shop: jaShop,
        camera: jaCamera,
        stay: jaStay,
        move: jaMove,
        basic: jaBasic,
        emergency: jaEmergency,
      },
    },

    en: {
      code: "en",
      label: "영어",
      native: "English",
      locale: "en-US",
      reservation: name => "I have a reservation under the name " + name + ".",
      labels: GENERIC_LABELS,
      groups: {
        restaurant: [
          card("예약자", "I have a reservation.", "아이 해브 어 레저베이션", "예약했어요"),
          card("자리 있나요", "Do you have a table?", "두 유 해브 어 테이블", "자리 있나요?"),
          card("예약 없이", "I don't have a reservation. Do you have a table available?", "아이 돈트 해브 어 레저베이션. 두 유 해브 어 테이블 어베일러블", "예약은 안 했는데 빈자리가 있나요?"),
          card("메뉴", "Could we see the menu, please?", "쿠드 위 씨 더 메뉴, 플리즈", "메뉴판 좀 볼 수 있을까요?"),
          card("오늘 추천", "What do you recommend today?", "왓 두 유 레커멘드 투데이", "오늘 뭐가 맛있나요?"),
          card("알레르기", "I'm allergic to eggs.\nDoes this dish contain eggs?", "아임 얼러직 투 에그즈. 더즈 디스 디시 컨테인 에그즈", "달걀 알레르기가 있어요. 이 요리에 달걀이 들어 있나요?"),
          card("계산", "Could we have the bill, please?", "쿠드 위 해브 더 빌, 플리즈", "계산해 주세요"),
          card("카드", "Do you take cards?", "두 유 테이크 카즈", "카드(트래블월렛) 되나요?"),
        ],
        shop: [
          card("가격", "How much is this?", "하우 머치 이즈 디스", "이거 얼마예요?"),
          card("입어보기", "May I try this on?", "메이 아이 트라이 디스 온", "입어봐도 될까요?"),
          card("다른 사이즈", "Do you have this in another size?", "두 유 해브 디스 인 어나더 사이즈", "다른 사이즈 있나요?"),
          card("면세", "Can I get a tax refund?", "캔 아이 겟 어 택스 리펀드", "택스리펀 되나요?"),
          card("봉투", "Could I have a bag, please?", "쿠드 아이 해브 어 백, 플리즈", "봉투 주세요"),
        ],
        stay: [
          card("체크인", "I'd like to check in, please.", "아이드 라이크 투 체크 인, 플리즈", "체크인할게요"),
          card("체크인 전 짐", "Could you keep my luggage until check-in?", "쿠드 유 키프 마이 러기지 언틸 체크인", "체크인 전에 짐 맡길 수 있나요?"),
          card("맡긴 짐 찾기", "I'm here to pick up my luggage.", "아임 히어 투 픽 업 마이 러기지", "맡긴 짐 찾으러 왔어요"),
          card("와이파이", "What's the Wi-Fi password?", "왓츠 더 와이파이 패스워드", "와이파이 비밀번호가 뭔가요?"),
        ],
        move: [
          card("이 주소로", "Could you take me to this address, please?", "쿠드 유 테이크 미 투 디스 어드레스, 플리즈", "이 주소까지 가 주세요"),
          card("이 지도로", "Please take me to this place on the map.", "플리즈 테이크 미 투 디스 플레이스 온 더 맵", "지도에 나온 이곳으로 가 주세요"),
          card("공항", "To the airport, please.", "투 디 에어포트, 플리즈", "공항으로 가 주세요"),
          card("몇 분?", "How long does it take to get there?", "하우 롱 더즈 잇 테이크 투 겟 데어", "거기까지 얼마나 걸리나요?"),
          card("여기서 내려주세요", "Please let me off here.", "플리즈 렛 미 오프 히어", "여기서 내려 주세요"),
          card("역", "Where is the nearest station?", "웨어 이즈 더 니어리스트 스테이션", "가장 가까운 역이 어디예요?"),
        ],
        basic: [
          card("영어가 서툴러요", "Sorry, my English isn't good.\nCould you speak slowly?", "쏘리, 마이 잉글리시 이즌트 굿. 쿠드 유 스픽 슬로울리", "영어가 서툴러요. 천천히 말해 주시겠어요?"),
          card("화장실", "Where is the restroom?", "웨어 이즈 더 레스트룸", "화장실이 어디예요?"),
          card("감사", "Thank you very much.", "땡큐 베리 머치", "정말 고맙습니다"),
        ],
        emergency: [
          card("도움", "Help me, please!", "헬프 미, 플리즈", "도와주세요!"),
          card("병원·구급차", "I need a hospital.\nPlease call an ambulance.", "아이 니드 어 하스피틀. 플리즈 콜 언 앰뷸런스", "병원에 가야 해요. 구급차를 불러 주세요"),
          card("약국", "Where is the nearest pharmacy?", "웨어 이즈 더 니어리스트 파마시", "가장 가까운 약국이 어디예요?"),
          card("여권 분실", "I lost my passport.", "아이 로스트 마이 패스포트", "여권을 잃어버렸어요"),
          card("아이 열", "My child has a fever.", "마이 차일드 해즈 어 피버", "아이가 열이 나요"),
          card("아이 미아", "My child is missing.", "마이 차일드 이즈 미싱", "아이를 잃어버렸어요"),
        ],
      },
    },

    th: {
      code: "th",
      label: "태국어",
      native: "ไทย · 문장 끝의 크랍(ครับ)은 남성이 써요. 여성은 평서문에 카(ค่ะ), 질문에는 카(คะ)를 써요.",
      locale: "th-TH",
      reservation: name => "ผมจองไว้ในชื่อ " + name + " ครับ",
      labels: GENERIC_LABELS,
      groups: {
        restaurant: [
          card("예약자", "ผมจองโต๊ะไว้ครับ", "폼 종 또 와이 크랍", "예약했어요"),
          card("자리 있나요", "มีโต๊ะว่างไหมครับ", "미 또 왕 마이 크랍", "자리 있나요?"),
          card("예약 없이", "ไม่ได้จองไว้ มีโต๊ะว่างไหมครับ", "마이 다이 종 와이, 미 또 왕 마이 크랍", "예약은 안 했는데 빈자리가 있나요?"),
          card("메뉴", "ขอเมนูหน่อยครับ", "커 메누 노이 크랍", "메뉴판 주세요"),
          card("오늘 추천", "วันนี้มีอะไรแนะนำครับ", "완니 미 아라이 냄남 크랍", "오늘 뭐가 맛있나요?"),
          card("알레르기", "ผมแพ้ไข่ อาหารนี้ใส่ไข่ไหมครับ", "폼 패 카이. 아한 니 싸이 카이 마이 크랍", "달걀 알레르기가 있어요. 이 요리에 달걀이 들어 있나요?"),
          card("계산", "เช็คบิลหน่อยครับ", "첵빌 노이 크랍", "계산해 주세요"),
          card("카드", "จ่ายด้วยบัตรได้ไหมครับ", "짜이 두아이 밧 다이 마이 크랍", "카드(트래블월렛) 되나요?"),
        ],
        shop: [
          card("가격", "อันนี้เท่าไหร่ครับ", "안 니 타오라이 크랍", "이거 얼마예요?"),
          card("입어보기", "ลองได้ไหมครับ", "롱 다이 마이 크랍", "입어봐도 될까요?"),
          card("다른 사이즈", "มีไซส์อื่นไหมครับ", "미 싸이 윈 마이 크랍", "다른 사이즈 있나요?"),
          card("면세", "ขอคืนภาษีได้ไหมครับ", "커 큰 파시 다이 마이 크랍", "택스리펀 되나요?"),
          card("봉투", "ขอถุงหน่อยครับ", "커 퉁 노이 크랍", "봉투 주세요"),
        ],
        stay: [
          card("체크인", "เช็คอินครับ", "첵인 크랍", "체크인할게요"),
          card("체크인 전 짐", "ฝากกระเป๋าไว้ก่อนเช็คอินได้ไหมครับ", "팍 끄라빠오 와이 껀 첵인 다이 마이 크랍", "체크인 전에 짐 맡길 수 있나요?"),
          card("맡긴 짐 찾기", "มารับกระเป๋าที่ฝากไว้ครับ", "마 랍 끄라빠오 티 팍 와이 크랍", "맡긴 짐 찾으러 왔어요"),
          card("와이파이", "รหัสไวไฟคืออะไรครับ", "라핫 와이파이 크으 아라이 크랍", "와이파이 비밀번호가 뭔가요?"),
        ],
        move: [
          card("이 주소로", "ช่วยไปตามที่อยู่นี้ครับ", "추아이 빠이 땀 티 유 니 크랍", "이 주소까지 가 주세요"),
          card("이 지도로", "ไปที่จุดนี้ในแผนที่ครับ", "빠이 티 쭛 니 나이 팬 티 크랍", "지도에 나온 이곳으로 가 주세요"),
          card("공항", "ไปสนามบินครับ", "빠이 사남빈 크랍", "공항으로 가 주세요"),
          card("몇 분?", "ไปถึงใช้เวลานานเท่าไหร่ครับ", "빠이 특 차이 웨라 난 타오라이 크랍", "거기까지 얼마나 걸리나요?"),
          card("여기서 내려주세요", "จอดตรงนี้ครับ", "쩟 뜨롱 니 크랍", "여기서 내려 주세요"),
          card("역", "สถานีรถไฟฟ้าที่ใกล้ที่สุดอยู่ที่ไหนครับ", "싸타니 롯파이파 티 끌라이 티쑷 유 티나이 크랍", "가장 가까운 전철역이 어디예요?"),
        ],
        basic: [
          card("태국어가 서툴러요", "ผมพูดภาษาไทยไม่เก่ง ช่วยพูดช้าหน่อยครับ", "폼 풋 파사 타이 마이 껭, 추아이 풋 차 노이 크랍", "태국어가 서툴러요. 천천히 말해 주시겠어요?"),
          card("화장실", "ห้องน้ำอยู่ที่ไหนครับ", "헝남 유 티나이 크랍", "화장실이 어디예요?"),
          card("감사", "ขอบคุณมากครับ", "콥쿤 막 크랍", "정말 고맙습니다"),
        ],
        emergency: [
          card("도움", "ช่วยด้วยครับ", "추아이 두아이 크랍", "도와주세요!"),
          card("병원·구급차", "ผมต้องไปโรงพยาบาล ช่วยเรียกรถพยาบาลด้วยครับ", "폼 똥 빠이 롱파야반, 추아이 리악 롯파야반 두아이 크랍", "병원에 가야 해요. 구급차를 불러 주세요"),
          card("약국", "ร้านขายยาที่ใกล้ที่สุดอยู่ที่ไหนครับ", "란 카이야 티 글라이 티쑤 유 티나이 크랍", "가장 가까운 약국이 어디예요?"),
          card("여권 분실", "พาสปอร์ตหายครับ", "파삿뽀 하이 크랍", "여권을 잃어버렸어요"),
          card("아이 열", "ลูกของผมมีไข้ครับ", "룩 콩 폼 미 카이 크랍", "아이가 열이 나요"),
          card("아이 미아", "ลูกของผมพลัดหลงครับ", "룩 콩 폼 플랏롱 크랍", "아이를 잃어버렸어요"),
        ],
      },
    },

    fr: {
      code: "fr",
      label: "프랑스어",
      native: "Français",
      locale: "fr-FR",
      reservation: name => "J'ai une réservation au nom de " + name + ".",
      labels: GENERIC_LABELS,
      groups: {
        restaurant: [
          card("예약자", "J'ai une réservation.", "제 윈 레제르바시옹", "예약했어요"),
          card("자리 있나요", "Vous avez une table, s'il vous plaît ?", "부 자베 윈 타블, 실부플레", "자리 있나요?"),
          card("예약 없이", "Je n'ai pas réservé. Avez-vous une table de libre ?", "즈 네 파 레제르베. 아베부 윈 따블 드 리브르", "예약은 안 했는데 빈자리가 있나요?"),
          card("메뉴", "La carte, s'il vous plaît.", "라 카르트, 실부플레", "메뉴판 주세요"),
          card("오늘 추천", "Qu'est-ce que vous recommandez aujourd'hui ?", "케스크 부 르코망데 오주르뒤이", "오늘 뭐가 맛있나요?"),
          card("알레르기", "Je suis allergique aux œufs.\nCe plat contient-il des œufs ?", "즈 쒸 자레르지크 오 죄. 스 플라 콩티엥틸 데 죄", "달걀 알레르기가 있어요. 이 요리에 달걀이 들어 있나요?"),
          card("계산", "L'addition, s'il vous plaît.", "라디시옹, 실부플레", "계산서 주세요"),
          card("카드", "Vous acceptez les cartes ?", "부 자크셉테 레 카르트", "카드(트래블월렛) 되나요?"),
        ],
        shop: [
          card("가격", "Combien ça coûte ?", "콩비앙 싸 쿠트", "이거 얼마예요?"),
          card("입어보기", "Je peux l'essayer ?", "즈 뿌 레세예", "입어봐도 될까요?"),
          card("다른 사이즈", "Avez-vous une autre taille ?", "아베부 윈 오트르 타유", "다른 사이즈 있나요?"),
          card("면세", "La détaxe, c'est possible ?", "라 데탁스, 세 포시블", "택스리펀 되나요?"),
          card("봉투", "Un sac, s'il vous plaît.", "앙 사크, 실부플레", "봉투 주세요"),
        ],
        stay: [
          card("체크인", "Je voudrais m'enregistrer, s'il vous plaît.", "즈 부드레 망르지스트레, 실부플레", "체크인할게요"),
          card("체크인 전 짐", "Pouvez-vous garder mes bagages avant l'enregistrement ?", "부베부 가르데 메 바가주 아방 랑르지스트르망", "체크인 전에 짐 맡길 수 있나요?"),
          card("맡긴 짐 찾기", "Je viens récupérer mes bagages.", "즈 비앵 레퀴페레 메 바가주", "맡긴 짐 찾으러 왔어요"),
          card("와이파이", "Quel est le mot de passe du Wi-Fi ?", "켈 에 르 모 드 파스 뒤 위피", "와이파이 비밀번호가 뭔가요?"),
        ],
        move: [
          card("이 주소로", "À cette adresse, s'il vous plaît.", "아 세트 아드레스, 실부플레", "이 주소까지 가 주세요"),
          card("이 지도로", "Emmenez-moi à cet endroit sur la carte, s'il vous plaît.", "앙므네 무아 아 세 탕드루아 쉬르 라 카르트, 실부플레", "지도에 나온 이곳으로 가 주세요"),
          card("공항", "À l'aéroport, s'il vous plaît.", "아 레로포르, 실부플레", "공항으로 가 주세요"),
          card("몇 분?", "Combien de temps pour y aller ?", "콩비앙 드 탕 푸르 이 알레", "거기까지 얼마나 걸리나요?"),
          card("여기서 내려주세요", "Arrêtez-vous ici, s'il vous plaît.", "아레테 부 이시, 실부플레", "여기서 세워 주세요"),
          card("역", "Où est la station de métro la plus proche ?", "우 에 라 스타시옹 드 메트로 라 플뤼 프로슈", "가장 가까운 지하철역이 어디예요?"),
        ],
        basic: [
          card("프랑스어가 서툴러요", "Je ne parle pas très bien français.\nVous pouvez parler lentement ?", "즈 느 팔르 파 트레 비앙 프랑세. 부 부베 팔레 랑트망", "프랑스어가 서툴러요. 천천히 말해 주시겠어요?"),
          card("화장실", "Où sont les toilettes ?", "우 송 레 투알레트", "화장실이 어디예요?"),
          card("감사", "Merci beaucoup.", "메르시 보쿠", "정말 고맙습니다"),
        ],
        emergency: [
          card("도움", "Aidez-moi, s'il vous plaît !", "에데 무아, 실부플레", "도와주세요!"),
          card("병원·구급차", "J'ai besoin d'un médecin.\nAppelez une ambulance, s'il vous plaît.", "제 브장 됭 메드쌩. 아플레 윈 앙뷜랑스, 실부플레", "의사가 필요해요. 구급차를 불러 주세요"),
          card("약국", "Où est la pharmacie la plus proche ?", "우 에 라 파르마시 라 플뤼 프로슈", "가장 가까운 약국이 어디예요?"),
          card("여권 분실", "J'ai perdu mon passeport.", "제 페르뒤 몽 파스포르", "여권을 잃어버렸어요"),
          card("아이 열", "Mon enfant a de la fièvre.", "몽낭팡 아 드 라 피에브르", "아이가 열이 나요"),
          card("아이 미아", "Mon enfant a disparu.", "몽낭팡 아 디스파뤼", "아이를 잃어버렸어요"),
        ],
      },
    },
  };

  // ---- 상황 → 문장 그룹 매핑 (JapanesePhrases.kt situationsFor) ------------

  const STAY_WORDS = ["체크인", "체크아웃", "짐", "벨데스크", "숙소"];
  const STAY_HOTEL_PARTNERS = ["체크인", "체크아웃", "벨데스크", "짐"];
  const SHOP_WORDS = ["쇼핑", "돈키호테", "빈티지", "카메라", "마트", "드럭", "상점가", "쿠폰"];
  const MOVE_WORDS = ["택시", "공항", "이동", "출발", "복귀"];
  const EMERGENCY_WORDS = ["병원", "약국", "응급", "구급", "진료", "의원", "아프", "분실"];
  // '아침'·'점심'·'저녁'은 제목이 이 말로 시작할 때만 식당으로 본다.
  const MEAL_PREFIX_WORDS = ["아침", "점심", "저녁"];
  const MEAL_WORDS = ["카페", "이자카야", "라멘", "초밥", "스시", "덮밥", "장어", "돈카츠", "소바", "텐푸라", "커피"];
  const RESTAURANT_CATS = ["MEAL", "DRINK", "COFFEE", "JAZZ", "CAFE"];
  const SHOP_CATS = ["SHOP", "MARKET", "CLOTHES"];
  const FLIGHT_RE = /[A-Z]{2}\d{2,4}/;
  const AIRPORT_WORDS = ["출국", "공항", "T1", "T2", "T3"];

  // 항공편 번호(예: OZ1085)나 '출국'이 있으면 이동(택시) 묶음을 넣지 않는다.
  function hasFlightOrDeparture(text) {
    return FLIGHT_RE.test(text) || text.includes("출국");
  }

  // 출국·공항·터미널·항공편 일정은 숙소 묶음을 넣지 않는다.
  function hasAirportOrFlight(text) {
    return FLIGHT_RE.test(text) || AIRPORT_WORDS.some(w => text.includes(w));
  }

  function hasStayWord(text) {
    if (hasAirportOrFlight(text)) return false;
    if (text.includes("호텔") && STAY_HOTEL_PARTNERS.some(w => text.includes(w))) return true;
    if (text.includes("수령") && (text.includes("야마토") || text.includes("택배"))) return true;
    return STAY_WORDS.some(w => text.includes(w));
  }

  function situationsFor(item) {
    if (!item) return [];
    const text = item.title || "";
    const found = [];
    if (RESTAURANT_CATS.includes(item.cat)) found.push("restaurant");
    if (SHOP_CATS.includes(item.cat)) found.push("shop");
    if (CAMERA_CATS.includes(item.cat) || CAMERA_WORDS.some(w => text.includes(w))) found.push("camera");
    if (item.cat === "MOVE" && !hasFlightOrDeparture(text)) found.push("move");
    if (hasStayWord(text)) found.push("stay");
    if (SHOP_WORDS.some(w => text.includes(w))) found.push("shop");
    if (MOVE_WORDS.some(w => text.includes(w)) && !hasFlightOrDeparture(text)) found.push("move");
    if (MEAL_PREFIX_WORDS.some(w => text.startsWith(w)) || MEAL_WORDS.some(w => text.includes(w))) found.push("restaurant");
    if (EMERGENCY_WORDS.some(w => text.includes(w))) found.push("emergency");
    // 제목이 숙소 키워드에 걸리면 숙소 묶음을 맨 앞에 둔다.
    const ordered = found.includes("stay")
      ? ["stay"].concat(found.filter(s => s !== "stay"))
      : found;
    return ordered.filter((s, i) => ordered.indexOf(s) === i);
  }

  // ---- 만든 팩 (서버 mode "phrases") ---------------------------------------
  // 저장: localStorage "xo-trip-phrase-pack-<code>" = 서버 답 JSON 원문. 같은 언어면 여행이
  // 달라도 다시 쓴다(zh-tw·zh-hk·pt-br 은 code 가 달라 따로 저장된다). 규격 4장 검사를 통과하지 못한 답은 저장하지 않는다.
  const MADE_PACK_PREFIX = "xo-trip-phrase-pack-";
  const MADE_GROUP_KEYS = ["restaurant", "shop", "stay", "move", "basic", "emergency"];
  const MADE_GROUPS_MIN = 3;
  const MADE_CARDS_MIN = 15;
  const MADE_CARDS_PER_GROUP_MAX = 10;

  const packKey = code => String(code || "").trim().toLowerCase();
  const primary = code => packKey(code).split(/[-_]/)[0];
  const cleanText = value => (typeof value === "string" ? value.trim() : "");

  // 서버 답(JSON 문자열 또는 객체)을 내장 팩과 같은 모양으로 바꾼다.
  // 통과하지 못하면 null — languageCode 가 다르거나, 카드가 있는 묶음 3개·전체 15장에 못 미치면.
  function parseMadePack(raw, code, fallbackLabel) {
    const key = packKey(code);
    if (!key) return null;
    let value = raw;
    if (typeof value === "string") {
      const textValue = value.trim();
      const first = textValue.indexOf("{");
      const last = textValue.lastIndexOf("}");
      if (first < 0 || last <= first) return null;
      const json = textValue.slice(first, last + 1);
      try { value = JSON.parse(json); } catch (error) { return null; }
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    // 말(앞 토막)만 견준다 — zh 를 청했는데 zh-TW 로 답해도 받는다.
    if (primary(value.languageCode) !== primary(key)) return null;

    const source = value.groups && typeof value.groups === "object" ? value.groups : {};
    const groups = {};
    let cardCount = 0;
    MADE_GROUP_KEYS.forEach(situation => {
      const list = Array.isArray(source[situation]) ? source[situation] : [];
      const cards = [];
      for (const entry of list) {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
        const line = cleanText(entry.line);
        const korean = cleanText(entry.korean);
        if (!line || !korean) continue;
        cards.push({
          title: cleanText(entry.title),
          japanese: line,
          korean,
          reading: cleanText(entry.reading),
        });
        if (cards.length >= MADE_CARDS_PER_GROUP_MAX) break;
      }
      if (cards.length) {
        groups[situation] = cards;
        cardCount += cards.length;
      }
    });

    if (Object.keys(groups).length < MADE_GROUPS_MIN || cardCount < MADE_CARDS_MIN) return null;
    // 장소 카드 문장(go·checkin·booked) — 내장 언어와 같은 기준. 셋 중 하나라도 없으면 place = null:
    // 예전에 장소 문장 없이 저장된 팩도 인터넷 없이 계속 쓴다(장소 카드만 안 나온다).
    const placeSource = value.place && typeof value.place === "object" ? value.place : {};
    let place = {};
    for (const kind of ["go", "checkin", "booked"]) {
      const entry = placeSource[kind];
      const textLine = entry && typeof entry === "object" ? cleanText(entry.text) : "";
      if (!textLine) { place = null; break; }
      place[kind] = { text: textLine, read: cleanText(entry.read) };
    }
    const label = cleanText(value.label) || cleanText(fallbackLabel) || key;
    return {
      code: key,
      label,
      native: cleanText(value.native) || label,
      locale: cleanText(value.locale) || key,
      reservation: null,
      labels: GENERIC_LABELS,
      groups,
      place,
    };
  }

  function madePack(code) {
    const key = packKey(code);
    if (!key) return null;
    let raw = null;
    try { raw = localStorage.getItem(MADE_PACK_PREFIX + key); } catch (error) { return null; }
    return raw ? parseMadePack(raw, key) : null;
  }

  // 검사를 통과하면 원문 그대로 저장하고 팩을 돌려준다. 실패하면 null.
  function saveMadePack(raw, code, fallbackLabel) {
    const key = packKey(code);
    if (!key) return null;
    const pack = parseMadePack(raw, key, fallbackLabel);
    // 새로 만든 팩은 장소 문장까지 있어야 저장한다(저장돼 있던 옛 팩만 없이도 읽는다).
    if (!pack || !pack.place) return null;
    const text = typeof raw === "string" ? raw : JSON.stringify(raw);
    try {
      localStorage.setItem(MADE_PACK_PREFIX + key, text);
    } catch (error) {
      return null;
    }
    return pack;
  }

  // 이 실패를 하루 쉬는 실패로 적을지. 서버가 거절했거나 답이 규격에 안 맞을 때만 —
  // 연결 실패(network)·멈춤(cancelled)·로그인 풀림(login/401)은 다시 연결·로그인하면 바로 만들 수 있어야 한다.
  function failureBlocksRetry(error) {
    const code = error && error.code;
    return !(code === "network" || code === "cancelled" || code === "login" || (error && error.status === 401));
  }

  // 내장 팩이 먼저, 없으면 저장해 둔 만든 팩.
  function of(code) {
    const key = packKey(code);
    return packs[key] || madePack(key) || null;
  }

  function has(code) {
    return of(code) != null;
  }

  // 회화 카드를 어디서 가져오는지 — 화면·앱·테스트가 같은 판단을 쓴다.
  //  · "" (언어 모름) → "translate" (번역 창)
  //  · "ko" (한국어)  → "none"      (카드 필요 없음, 상단 버튼 숨김)
  //  · 내장 팩 있음   → "builtin"
  //  · 그 밖의 언어   → "generated" (AI가 만드는 카드)
  function source(code) {
    const key = packKey(code);
    if (!key) return "translate";
    if (key === "ko") return "none";
    if (packs[key]) return "builtin";
    return "generated";
  }

  function labelOf(pack, situation) {
    return (pack.labels && pack.labels[situation]) || SITUATION_LABELS[situation] || situation;
  }

  function cards(pack, situation, name) {
    const base = pack.groups[situation] || [];
    const n = String(name || "").trim();
    if (!n || !pack.reservation) return base;
    return base.map(c => (c.title === RESERVATION_TITLE
      ? { title: c.title, japanese: pack.reservation(n), korean: n + " 이름으로 예약했어요", reading: c.reading }
      : c));
  }

  // 지금 상황에 맞는 문장들 — 상황에 맞는 것부터, 마지막에 '어디서나'.
  function focused(code, situations, name, noReservation) {
    const pack = of(code) || packs.ja;
    const picked = (situations || [])
      .filter(s => (pack.groups[s] || []).length)
      .filter((s, i, a) => a.indexOf(s) === i);
    if (!picked.length) return [];
    const out = [];
    const seen = new Set();
    picked.forEach(s => cards(pack, s, name).forEach(c => {
      if (!seen.has(c.japanese)) { seen.add(c.japanese); out.push(c); }
    }));
    const result = picked.includes("basic") ? out : out.concat(cards(pack, "basic", name));
    // '예약 없이' 계열 일정: 예약자·예약 시간 카드를 빼고 '예약 없이' 카드를 맨 앞에 둔다.
    if (!noReservation) return result;
    const without = result.filter(c => c.title !== RESERVATION_TITLE && c.title !== "예약 시간");
    const walkIn = without.find(c => c.title === "예약 없이");
    return walkIn ? [walkIn].concat(without.filter(c => c !== walkIn)) : without;
  }

  // ---- 이 여행 장소 카드 (일정에서 자동으로, 저장하지 않음) -------------------
  // 현지어 이름(nameLocal)·주소가 있는 일정만 카드로 만든다. 한글 이름은 현지 기사·점원이
  // 읽을 수 없으므로 지도 검색어는 한글이 없을 때만, 그것도 없으면 카드를 건너뛴다.
  // 큰 글씨는 현지어 이름을 첫 줄에 두고, 그 아래에 문장을 쓴다.
  const PLACE_TEMPLATES = {
    ja: { go: { text: "ここまでお願いします。", read: "코코마데 오네가이시마스" },
          checkin: { text: "チェックインをお願いします。", read: "쳇쿠인오 오네가이시마스" },
          booked: { text: "予約しています。", read: "요야쿠 시테이마스" } },
    en: { go: { text: "Please take me here.", read: "플리즈 테이크 미 히어" },
          checkin: { text: "I'd like to check in.", read: "아이드 라이크 투 체크인" },
          booked: { text: "I have a reservation.", read: "아이 해브 어 레저베이션" } },
    th: { go: { text: "ไปที่นี่ครับ", read: "빠이 티 니 크랍" },
          checkin: { text: "ขอเช็คอินครับ", read: "커 첵인 크랍" },
          booked: { text: "จองไว้แล้วครับ", read: "쩡 와이 래우 크랍" } },
    fr: { go: { text: "Emmenez-moi ici, s'il vous plaît.", read: "앙므네 무아 이시, 실부플레" },
          checkin: { text: "Je voudrais m'enregistrer, s'il vous plaît.", read: "즈 부드레 망르지스트레, 실부플레" },
          booked: { text: "J'ai une réservation.", read: "제 윈 레제르바시옹" } },
  };
  const STAY_HINTS = ["호텔", "숙소", "체크인", "료칸", "게스트하우스", "에어비앤비", "리조트", "hotel", "stay"];
  const MEAL_CATS = ["MEAL", "DRINK", "COFFEE", "JAZZ"];
  // 장소 카드의 체크인은 제목에 '체크인'이 있을 때만, 예약은 확정된 예약일 때만 만든다.
  const RESERVED_WORDS = ["예약 확정", "예약 시각", "예약함", "예약 완료"];
  const RESERVED_BLOCK_WORDS = ["예약 없이", "예약 불가", "예약 취소", "예약 안"];

  // '예약 없이' 계열 일정 — 예약자·예약 시간 카드를 빼고 '예약 없이' 카드를 맨 앞에 둔다.
  function hasNoReservation(item) {
    if (!item) return false;
    const text = String(item.title || "") + " " + String(item.status || "");
    return RESERVED_BLOCK_WORDS.some(w => text.includes(w));
  }

  const DEPARTURE_WORDS = ["출국", "공항"];
  const HANGUL = /[가-힣]/;
  const ARROW = /\s*(?:→|->)\s*/;

  // 카메라 문장 묶음은 카메라 일정이 있는 여행에서만 보여 준다.
  const CAMERA_CATS = ["CAMERA"];
  const CAMERA_WORDS = ["카메라", "필름", "렌즈"];

  function hasCameraStop(items) {
    return (items || []).some(item => item && (
      CAMERA_CATS.includes(item.cat) ||
      CAMERA_WORDS.some(w => String(item.title || "").includes(w))));
  }

  function localPlaceName(item) {
    const nameLocal = String(item.nameLocal || "").trim();
    if (nameLocal) return nameLocal;
    const address = String(item.address || "").trim();
    if (address) return address;
    const query = String(item.mapQuery || "").trim();
    return query && !HANGUL.test(query) ? query : "";
  }

  // '호텔 → 공항'처럼 화살표가 있는 이동 일정은 도착지(화살표 뒤)만 쓴다.
  function moveDestination(item) {
    if (item.cat !== "MOVE") return "";
    const parts = String(item.title || "").split(ARROW).map(part => part.trim()).filter(Boolean);
    return parts.length > 1 ? parts[parts.length - 1] : "";
  }

  // 카드의 한국어 뜻에 쓸 장소 이름. '호텔 그레이스리 신주쿠 체크인' → '호텔 그레이스리 신주쿠'.
  function placeNameOf(item, title, noiseWords) {
    let name = String(title || "");
    (noiseWords || []).forEach(w => { name = name.split(w).join(" "); });
    name = name.replace(ARROW, " ").replace(/[·,\-–—/()[\]{}]+/g, " ").replace(/\s+/g, " ").trim();
    if (name) return name;
    const local = String(item.nameLocal || "").trim();
    return local || String(title || "").trim();
  }

  function kickerWith(name, suffix) {
    return name && name !== suffix ? name + " · " + suffix : suffix;
  }

  function withAddress(c, address) {
    if (address) c.address = address;
    return c;
  }

  function tripPlaceCards(items, code) {
    const entries = [];
    for (const item of (items || [])) {
      if (!item) continue;
      const destination = moveDestination(item);
      let q = "";
      if (destination) {
        // 이동은 출발지 카드를 만들지 않는다. 도착지 현지어 이름·주소가 있을 때만.
        q = String(item.nameLocal || "").trim() || String(item.address || "").trim();
        if (!q) continue;
      } else {
        q = localPlaceName(item);
        if (!q) continue;
      }
      const title = destination || String(item.title || "").trim() || q;
      entries.push({ item, q, title, address: String(item.address || "").trim() });
    }
    if (entries.length < 3) return [];
    // 내장 언어는 PLACE_TEMPLATES, AI가 만든 언어는 그 팩의 place 문장 — 같은 기준으로 만든다.
    // 둘 다 없으면 만들지 않는다(다른 언어 문장을 섞지 않는다).
    const t = PLACE_TEMPLATES[String(code || "").toLowerCase()] || madePack(code)?.place;
    if (!t) return [];
    const out = [];
    const seen = new Map(); // q → 그 장소 카드들. 일정에서 열 때 일정 id 로 찾게 itemIds 를 붙인다.
    for (const { item, q, title, address } of entries) {
      if (seen.has(q)) { seen.get(q).itemIds.push(item.id); continue; }
      // 새 장소는 카드가 둘(체크인·예약 + 가 주세요)일 수 있어 19에서 멈춘다 — 20장 자르기에 '가 주세요'가 안 잘리게.
      // 새 카드는 그만 만들되 같은 장소 일정 id 는 계속 잇는다.
      if (out.length >= 19) continue;
      const start = out.length;
      const titleText = String(item.title || "");
      const reservedText = titleText + " " + String(item.status || "");
      const reservedOk = RESERVED_WORDS.some(w => reservedText.includes(w));
      const reservedBlocked = RESERVED_BLOCK_WORDS.some(w => reservedText.includes(w));
      const departure = DEPARTURE_WORDS.some(w => titleText.includes(w));
      if (titleText.includes("체크인") && !departure) {
        const stayName = placeNameOf(item, title, ["체크인", "체크아웃", "숙소"]);
        out.push(withAddress(card(
          kickerWith(stayName, "체크인"),
          q + "\n" + t.checkin.text,
          t.checkin.read,
          "체크인할게요" + (stayName && stayName !== "체크인" ? " · " + stayName : "")
        ), address));
      } else if (MEAL_CATS.includes(item.cat) && reservedOk && !reservedBlocked) {
        const shopName = placeNameOf(item, title, ["예약", "예약자"]);
        out.push(withAddress(card(
          kickerWith(shopName, "예약"),
          q + "\n" + t.booked.text,
          t.booked.read,
          "예약했어요" + (shopName && shopName !== "예약" ? " · " + shopName : "")
        ), address));
      }
      out.push(withAddress(card(title, q + "\n" + t.go.text, t.go.read, title + "까지 가 주세요"), address));
      out.slice(start).forEach(c => { c.itemIds = [item.id]; });
      // 같은 장소의 다른 일정엔 '가 주세요' 카드만 잇는다 — 예약·체크인 카드는 그 일정에만.
      seen.set(q, out[out.length - 1]);
    }
    return out.slice(0, 20);
  }

  // 상황 순서. 일정(items)을 넘기면 카메라 일정이 없는 여행에서 camera 묶음만 뺀다.
  // 쇼핑(SHOP)은 항상 보여 준다.
  function situationOrder(items) {
    if (!items) return SITUATION_ORDER;
    return hasCameraStop(items) ? SITUATION_ORDER : SITUATION_ORDER.filter(s => s !== "camera");
  }

  return {
    tripPlaceCards,
    failureBlocksRetry,
    packs,
    of,
    madePack,
    parseMadePack,
    saveMadePack,
    has,
    source,
    situationOrder,
    situationLabels: SITUATION_LABELS,
    labelOf,
    cards,
    situationsFor,
    focused,
    hasNoReservation,
    RESERVATION_TITLE,
  };
})();
