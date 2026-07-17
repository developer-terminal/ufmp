import {
  LayoutDashboard, User, Receipt, History, Bell, Settings, Users, UserPlus,
  Building2, Calendar, BarChart3, TrendingUp, Shield, FileBarChart, Wrench, FileCheck, type LucideIcon,
} from 'lucide-react'

const iconMap: Record<string, LucideIcon> = {
  LayoutDashboard, User, Receipt, History, Bell, Settings, Users, UserPlus,
  Building2, Calendar, BarChart3, TrendingUp, Shield, FileBarChart, Wrench, FileCheck,
}

export function getNavIcon(name: string): LucideIcon {
  return iconMap[name] ?? LayoutDashboard
}
