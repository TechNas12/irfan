export const AVATAR_PRESETS = [
  { id: "ComedySpark", label: "Comedy", params: "hair=spiky&hairColor=d6b370&eyes=happy&eyebrows=happy&mouth=laugh&clothes=tShirt&clothesColor=f97316&skinColor=f1c3a5" },
  { id: "DramaVeil", label: "Drama", params: "hair=sideComed&hairColor=2c1b18&eyes=humble&eyebrows=sad&mouth=sad&clothes=turtleNeck&clothesColor=151613&skinColor=b98e6a" },
  { id: "ActionBlast", label: "Action", params: "hair=undercut&hairColor=724133&beard=chin&eyes=wide&eyebrows=angry&mouth=angry&clothes=openJacket&clothesColor=b11f1f&skinColor=a36b4f" },
  { id: "MysteryShadow", label: "Mystery", params: "hair=undercut&rearHair=longStraight&hairColor=2c1b18&beard=moustacheTwirl&eyes=wink&eyebrows=raised&mouth=agape&clothes=shirt&clothesColor=0b3286&skinColor=c68e7a" },
  { id: "RomanceBloom", label: "Romance", params: "hair=bun&rearHair=longWavy&hairColor=a55728&eyes=happy&eyebrows=raised&mouth=smile&clothes=dress&clothesColor=ec4899&skinColor=f1c3a5" },
  { id: "SciFiNova", label: "Sci-Fi", params: "hair=spiky&hairColor=b58143&eyes=bow&eyebrows=neutral&mouth=laugh&clothes=shirt&clothesColor=eab308&skinColor=5c3829" },
];

export function getAvatarUrl(styleId: string, accentColor: string): string {
  const preset = AVATAR_PRESETS.find((p) => p.id === styleId) || AVATAR_PRESETS[0];
  const colorHex = accentColor.replace("#", "");
  return `https://api.dicebear.com/10.x/toon-head/svg?seed=${preset.id}&${preset.params}&backgroundColor=${colorHex}`;
}
