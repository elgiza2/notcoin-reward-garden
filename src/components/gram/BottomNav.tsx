import { Link } from "@tanstack/react-router";
import { ClipboardCheck, Cpu, Users, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { GramMark } from "./GramMark";

const items: { to: "/" | "/tasks" | "/refer" | "/wallet" | "/servers"; label: string; icon: ReactNode; dot?: boolean }[] = [
  { to: "/", label: "Mine", icon: <GramMark className="h-5 w-5" /> },
  { to: "/tasks", label: "Missions", icon: <ClipboardCheck className="h-5 w-5" />, dot: true },
  { to: "/refer", label: "Friends", icon: <Users className="h-5 w-5" /> },
  { to: "/servers", label: "Servers", icon: <Cpu className="h-5 w-5" /> },
  { to: "/wallet", label: "Wallet", icon: <Wallet className="h-5 w-5" />, dot: true },
];

export function BottomNav() {
  return <nav aria-label="Main navigation" className="bottom-nav"><ul>{items.map(item => <li key={item.to}><Link to={item.to} preload="render" activeOptions={{ exact: true }} className="nav-item"><span>{item.icon}</span>{item.label}</Link></li>)}</ul></nav>;
}
