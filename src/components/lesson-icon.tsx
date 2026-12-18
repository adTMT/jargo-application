import { AlertTriangle, BookOpen, Box, ClipboardList, Factory, HardHat, Heart, Shield, Sparkles, Truck, Users, Utensils, Wrench } from "lucide-react";
import type { LessonIcon as IconName } from "@/lib/constants";

export const LESSON_ICON_MAP: Record<IconName, typeof BookOpen> = {
  book: BookOpen,
  shield: Shield,
  truck: Truck,
  wrench: Wrench,
  users: Users,
  box: Box,
  broom: Sparkles,
  clipboard: ClipboardList,
  alert: AlertTriangle,
  heart: Heart,
  utensils: Utensils,
  hardhat: HardHat,
  factory: Factory,
};

export function LessonIcon({ name, className }: { name: string; className?: string }) {
  const Icon = LESSON_ICON_MAP[name as IconName] ?? BookOpen;
  return <Icon className={className} />;
}
