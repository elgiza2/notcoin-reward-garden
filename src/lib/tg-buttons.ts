// Clean markdown-style Telegram button definitions with colour tags:
//   "[Mine now #g]"  -> green  (style: "success")
//   "[Join #p]"      -> blue   (style: "primary")
//   "[Delete #r]"    -> red    (style: "danger")
//   "[Plain]"        -> no style field (default look)
// Telegram renders `style` on inline buttons where the client supports it;
// callers that need a plain fallback strip style/icon fields (see bot.ts).

export type TgButtonStyle = "primary" | "danger" | "success";
const STYLE_TAGS: Record<string, TgButtonStyle> = { p: "primary", r: "danger", g: "success" };

export type TgButton = {
  text: string;
  style?: TgButtonStyle;
  url?: string;
  web_app?: { url: string };
  icon_custom_emoji_id?: string;
};

/** Parse "[Label #g]" (colour tag optional) into text + style. */
export function parseButtonDef(def: string): { text: string; style?: TgButtonStyle } {
  const m = /^\[(.+?)(?:\s+#([prg]))?\]$/.exec(def.trim());
  if (!m) return { text: def.trim() };
  const style = m[2] ? STYLE_TAGS[m[2]] : undefined;
  return style ? { text: m[1]!.trim(), style } : { text: m[1]!.trim() };
}

/** Build one inline button from a definition + target. */
export function tgButton(
  def: string,
  target: { url: string } | { web_app: { url: string } },
  iconCustomEmojiId?: string,
): TgButton {
  const { text, style } = parseButtonDef(def);
  return {
    text,
    ...(style ? { style } : {}),
    ...target,
    ...(iconCustomEmojiId ? { icon_custom_emoji_id: iconCustomEmojiId } : {}),
  };
}

/** Strip colour/icon fields for clients/bots that refuse fancy buttons. */
export function plainButton(b: TgButton): TgButton {
  return { text: b.text, ...(b.web_app ? { web_app: b.web_app } : { url: b.url }) };
}
