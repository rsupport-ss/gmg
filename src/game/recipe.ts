// The cheesecake recipe a player asked to have on the screen at all times. Words only: render.ts draws it.

export const RECIPE = {
  title: "치즈 케이크 레시피",
  size: "지름 15cm 틀 1개",
  ingredients: [
    ["크림치즈", "300g"],
    ["설탕", "80g"],
    ["달걀", "2개"],
    ["생크림", "150ml"],
    ["박력분", "2큰술"],
    ["레몬즙", "1큰술"],
    ["통밀 비스킷", "100g"],
    ["녹인 버터", "50g"],
  ],
  steps: [
    "비스킷 부숴 버터와 섞고 틀에 깔기",
    "실온 크림치즈에 설탕 넣고 풀기",
    "달걀을 하나씩 넣으며 섞기",
    "생크림·레몬즙·박력분 섞어 붓기",
    "170℃로 예열한 오븐에 45분 굽기",
    "식힌 뒤 냉장고에서 4시간 굳히기",
  ],
} as const;
