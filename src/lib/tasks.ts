export interface GramTask {
  id: string;
  title: string;
  handle: string;
  url: string;
  kind: "channel" | "app" | "x";
}

export const TASKS: GramTask[] = [
  { id: "join-nors-community", title: "Join nors community", handle: "@norsiio", url: "https://t.me/norsiio", kind: "channel" },
  { id: "play-micasa", title: "Play Micasa", handle: "@Mixsaabot", url: "https://t.me/Mixsaabot?startapp", kind: "app" },
  { id: "play-grame", title: "Play grame", handle: "@Spooibot", url: "https://t.me/Spooibot?startapp=r6657246146", kind: "app" },
  { id: "follow-ceyo-x", title: "Follow Ceyo on X and repost last post", handle: "@ceyosi", url: "https://x.com/ceyosi/status/2125408394001494388", kind: "x" },
];
