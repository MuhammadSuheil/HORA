import { BookOpen, Briefcase, CircleCheck, Coffee, Droplet, Dumbbell, Heart, Moon, Music, Star, Sun, Wallet, type LucideIcon } from 'lucide-react';
import type { TrackerIcon } from '../lib/model';

const ICONS: Record<TrackerIcon, LucideIcon> = {
  check: CircleCheck, moon: Moon, sun: Sun, briefcase: Briefcase, book: BookOpen, dumbbell: Dumbbell,
  droplet: Droplet, heart: Heart, star: Star, coffee: Coffee, music: Music, wallet: Wallet,
};
/** A tracker's icon: a plain glyph, colored by the caller, with no tile behind it. */
export function Glyph({ icon, size = 18, strokeWidth = 2 }: { icon: TrackerIcon; size?: number; strokeWidth?: number }) {
  const Icon = ICONS[icon] || CircleCheck; return <Icon size={size} strokeWidth={strokeWidth}/>;
}
