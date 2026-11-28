import type { LucideIcon } from "lucide-react";
import ArrowLeft from "lucide-react/icons/arrow-left";
import ArrowRightLeft from "lucide-react/icons/arrow-right-left";
import Banknote from "lucide-react/icons/banknote";
import Bell from "lucide-react/icons/bell";
import BellOff from "lucide-react/icons/bell-off";
import CalendarSync from "lucide-react/icons/calendar-sync";
import Camera from "lucide-react/icons/camera";
import Check from "lucide-react/icons/check";
import ChevronDown from "lucide-react/icons/chevron-down";
import ChevronRight from "lucide-react/icons/chevron-right";
import CircleCheck from "lucide-react/icons/circle-check";
import CircleExclamationPoint from "lucide-react/icons/circle-exclamation-point";
import CircleUserRound from "lucide-react/icons/circle-user-round";
import Copy from "lucide-react/icons/copy";
import Download from "lucide-react/icons/download";
import EllipsisVertical from "lucide-react/icons/ellipsis-vertical";
import FileText from "lucide-react/icons/file-text";
import HandCoins from "lucide-react/icons/hand-coins";
import House from "lucide-react/icons/house";
import Image from "lucide-react/icons/image";
import Inbox from "lucide-react/icons/inbox";
import KeyRound from "lucide-react/icons/key-round";
import Link from "lucide-react/icons/link";
import ListOrdered from "lucide-react/icons/list-ordered";
import LogOut from "lucide-react/icons/log-out";
import Mail from "lucide-react/icons/mail";
import MonitorDown from "lucide-react/icons/monitor-down";
import Paperclip from "lucide-react/icons/paperclip";
import Pause from "lucide-react/icons/pause";
import Pencil from "lucide-react/icons/pencil";
import Play from "lucide-react/icons/play";
import Plus from "lucide-react/icons/plus";
import RefreshCw from "lucide-react/icons/refresh-cw";
import Repeat from "lucide-react/icons/repeat";
import RotateCcwClock from "lucide-react/icons/rotate-ccw-clock";
import Scale from "lucide-react/icons/scale";
import ScanLine from "lucide-react/icons/scan-line";
import Search from "lucide-react/icons/search";
import Send from "lucide-react/icons/send";
import Settings from "lucide-react/icons/settings";
import SkipForward from "lucide-react/icons/skip-forward";
import Trash from "lucide-react/icons/trash";
import Undo2 from "lucide-react/icons/undo-2";
import UserPlus from "lucide-react/icons/user-plus";
import UserRoundPen from "lucide-react/icons/user-round-pen";
import Users from "lucide-react/icons/users";
import UsersRound from "lucide-react/icons/users-round";
import WifiOff from "lucide-react/icons/wifi-off";
import X from "lucide-react/icons/x";
import type { IconName } from "./iconNames.ts";

/**
 * Each icon name's Lucide icon. Icon.astro maps the same names to the same
 * icons for Astro pages; keep the two in step (tests/components/icons.test.ts
 * checks they are).
 */
export const ICONS = {
  home: House,
  groups: Users,
  activity: RotateCcwClock,
  profile: CircleUserRound,
  back: ArrowLeft,
  forward: ChevronRight,
  expand: ChevronDown,
  more: EllipsisVertical,
  search: Search,
  settings: Settings,
  addExpense: Plus,
  addItem: Plus,
  scanReceipt: ScanLine,
  camera: Camera,
  attach: Paperclip,
  file: FileText,
  image: Image,
  download: Download,
  itemize: ListOrdered,
  recurring: Repeat,
  billNow: CalendarSync,
  pause: Pause,
  resume: Play,
  skip: SkipForward,
  settle: HandCoins,
  payment: Banknote,
  venmo: Send,
  balances: Scale,
  simplify: ArrowRightLeft,
  settled: CircleCheck,
  addPerson: UserPlus,
  renamePerson: UserRoundPen,
  switchPerson: UsersRound,
  email: Mail,
  link: Link,
  edit: Pencil,
  delete: Trash,
  remove: X,
  undo: Undo2,
  copy: Copy,
  check: Check,
  empty: Inbox,
  error: CircleExclamationPoint,
  offline: WifiOff,
  install: MonitorDown,
  notifications: Bell,
  notificationsOff: BellOff,
  update: RefreshCw,
  token: KeyRound,
  signOut: LogOut,
} as const satisfies Record<IconName, LucideIcon>;

interface IconProps {
  name: IconName;
  /** Width and height in px: 20 beside text, 24 alone. */
  size?: number;
  className?: string;
}

/**
 * A decorative Lucide icon (aria-hidden, its label beside it carries the
 * meaning), 2px stroke in the text color. An icon only button needs an
 * aria-label of its own.
 */
export function Icon({ name, size = 20, className = "" }: IconProps) {
  const Lucide = ICONS[name];
  return (
    <Lucide
      aria-hidden="true"
      focusable="false"
      size={size}
      strokeWidth={2}
      className={`shrink-0 ${className}`.trim()}
    />
  );
}
