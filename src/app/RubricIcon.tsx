import {
  Anchor,
  Beef,
  Bird,
  Rabbit,
  ClipboardCheck,
  FileWarning,
  Award,
  Users,
  CookingPot,
  Utensils,
  ShieldAlert,
  Factory,
  Fish,
  FolderOpen,
  Globe,
  PackageOpen,
  RotateCcw,
  Truck,
  Import,
  Upload,
  ListChecks,
  FlaskConical,
  Stamp,
  Files,
} from 'lucide-react';
import type { RubricId } from '@/lib/canevas';

const icons: Record<string, typeof ClipboardCheck> = {
  'I.A.1': Beef,
  'I.A.2': Stamp,
  'I.A.3': Bird,
  'I.A.4': Rabbit,
  'I.A.5': ClipboardCheck,
  'I.A.6': FileWarning,
  'I.A.7': Award,
  'I.B.1': Users,
  'I.B.2': Files,
  'I.C.1': CookingPot,
  'I.C.2': Utensils,
  'I.D': ShieldAlert,
  'II.A': Factory,
  'II.B': FolderOpen,
  'II.C': PackageOpen,
  III: Truck,
  IV: Import,
  V: Upload,
  'VI.A': ListChecks,
  'VI.B': FlaskConical,
  'DPPA.I': Anchor,
  'DPPA.II': Utensils,
  'DPPA.III': RotateCcw,
  'DPPA.IV.A': Factory,
  'DPPA.IV.B': Fish,
  'DPPA.V': Import,
  'DPPA.VI': Globe,
  'DPPA.VII': ClipboardCheck,
  'DPPA.VIII': FlaskConical,
  'DPPA.IX': Award,
  'DPPA.X': FileWarning,
};

export default function RubricIcon({
  id,
  size = 19,
  colored = false,
}: {
  id: string;
  size?: number;
  colored?: boolean;
}) {
  const Icon = icons[id as RubricId] ?? icons[id] ?? ClipboardCheck;
  const icon = <Icon size={size} aria-hidden="true" className="shrink-0" />;
  if (!colored) return icon;
  const tone =
    id.startsWith('VI.') || id === 'DPPA.VIII'
      ? 'violet'
      : id === 'I.D' || id === 'II.C' || id === 'DPPA.III' || id === 'DPPA.X'
        ? 'rose'
        : id.startsWith('I.A') || id === 'DPPA.IV.B' || id === 'DPPA.IX'
          ? 'green'
          : id.startsWith('I.B') || id === 'DPPA.V' || id === 'DPPA.VI'
            ? 'amber'
            : 'blue';
  return (
    <span aria-hidden="true" className={`vetra-rubric-icon vetra-kpi-${tone}`}>
      {icon}
    </span>
  );
}
