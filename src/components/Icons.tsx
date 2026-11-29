import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowsClockwise,
  At,
  Buildings,
  CaretDown,
  CaretRight,
  ChatCircleText,
  ChatTeardropText,
  Check,
  Cloud,
  Copy,
  Desktop,
  DotsThree,
  EnvelopeSimple,
  FileText,
  Folder,
  Globe,
  LockSimple,
  MagnifyingGlass,
  Moon,
  NotePencil,
  PaperPlaneRight,
  Paperclip,
  Plug,
  Plus,
  Shuffle,
  SidebarSimple,
  SlidersHorizontal,
  Stop,
  Sun,
  Table,
  TerminalWindow,
  Trash,
  UploadSimple,
  Users,
  WarningCircle,
  X,
  type IconProps as PhosphorIconProps,
} from '@phosphor-icons/react';
import type { ConnectorGlyph } from '../types';

type IconProps = Omit<PhosphorIconProps, 'weight'> & { size?: number; filled?: boolean };

export function MessageIcon({ size = 18, filled = false, ...props }: IconProps) {
  return (
    <ChatCircleText
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function FileIcon({ size = 18, filled = false, ...props }: IconProps) {
  return (
    <FileText
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function TableIcon({ size = 18, filled = false, ...props }: IconProps) {
  return (
    <Table
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function FolderIcon({ size = 18, filled = false, ...props }: IconProps) {
  return (
    <Folder
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function EnvelopeIcon({ size = 18, filled = false, ...props }: IconProps) {
  return (
    <EnvelopeSimple
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function GlobeIcon({ size = 18, filled = false, ...props }: IconProps) {
  return (
    <Globe
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function PlugIcon({ size = 18, filled = false, ...props }: IconProps) {
  return (
    <Plug
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function SlidersIcon({ size = 18, filled = false, ...props }: IconProps) {
  return (
    <SlidersHorizontal
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function TerminalIcon({ size = 18, filled = false, ...props }: IconProps) {
  return (
    <TerminalWindow
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function UsersIcon({ size = 18, filled = false, ...props }: IconProps) {
  return (
    <Users
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function MenuDotsIcon({ size = 18, ...props }: IconProps) {
  return <DotsThree size={size} weight="bold" aria-hidden="true" {...props} />;
}

export function CloseIcon({ size = 18, ...props }: IconProps) {
  return <X size={size} weight="light" aria-hidden="true" {...props} />;
}

export function LockIcon({ size = 18, filled = false, ...props }: IconProps) {
  return (
    <LockSimple
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function CopyIcon({ size = 18, filled = false, ...props }: IconProps) {
  return (
    <Copy
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function CheckIcon({ size = 18, ...props }: IconProps) {
  return <Check size={size} weight="bold" aria-hidden="true" {...props} />;
}

export function UploadIcon({ size = 18, filled = false, ...props }: IconProps) {
  return (
    <UploadSimple
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function RefreshIcon({ size = 18, ...props }: IconProps) {
  return <ArrowsClockwise size={size} weight="light" aria-hidden="true" {...props} />;
}

export function AlertIcon({ size = 18, filled = false, ...props }: IconProps) {
  return (
    <WarningCircle
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function SendIcon({ size = 18, filled = false, ...props }: IconProps) {
  return (
    <PaperPlaneRight
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function PlusIcon({ size = 18, ...props }: IconProps) {
  return <Plus size={size} weight="light" aria-hidden="true" {...props} />;
}

export function TrashIcon({ size = 18, filled = false, ...props }: IconProps) {
  return (
    <Trash
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function ArrowLeftIcon({ size = 18, ...props }: IconProps) {
  return <ArrowLeft size={size} weight="light" aria-hidden="true" {...props} />;
}

export function ArrowRightIcon({ size = 18, ...props }: IconProps) {
  return <ArrowRight size={size} weight="light" aria-hidden="true" {...props} />;
}

export function DeviceIcon({ size = 16, filled = false, ...props }: IconProps) {
  return (
    <Desktop
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function CloudIcon({ size = 16, filled = false, ...props }: IconProps) {
  return (
    <Cloud
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function ArrowUpIcon({ size = 16, ...props }: IconProps) {
  return <ArrowUp size={size} weight="bold" aria-hidden="true" {...props} />;
}

export function StopIcon({ size = 14, ...props }: IconProps) {
  return <Stop size={size} weight="fill" aria-hidden="true" {...props} />;
}

export function SidebarIcon({ size = 18, filled = false, ...props }: IconProps) {
  return (
    <SidebarSimple
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function SunIcon({ size = 16, filled = false, ...props }: IconProps) {
  return (
    <Sun
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function MoonIcon({ size = 16, filled = false, ...props }: IconProps) {
  return (
    <Moon
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function SearchIcon({ size = 16, ...props }: IconProps) {
  return <MagnifyingGlass size={size} weight="light" aria-hidden="true" {...props} />;
}

export function NewChatIcon({ size = 16, filled = false, ...props }: IconProps) {
  return (
    <NotePencil
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function ChatThreadIcon({ size = 14, filled = false, ...props }: IconProps) {
  return (
    <ChatTeardropText
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function PaperclipIcon({ size = 16, ...props }: IconProps) {
  return <Paperclip size={size} weight="light" aria-hidden="true" {...props} />;
}

export function ChevronDownIcon({ size = 13, ...props }: IconProps) {
  return <CaretDown size={size} weight="bold" aria-hidden="true" {...props} />;
}

export function ChevronRightIcon({ size = 13, ...props }: IconProps) {
  return <CaretRight size={size} weight="bold" aria-hidden="true" {...props} />;
}

export function BuildingIcon({ size = 16, filled = false, ...props }: IconProps) {
  return (
    <Buildings
      size={size}
      weight={filled ? 'regular' : 'light'}
      aria-hidden="true"
      {...props}
    />
  );
}

export function ShuffleIcon({ size = 15, ...props }: IconProps) {
  return <Shuffle size={size} weight="light" aria-hidden="true" {...props} />;
}

export function AtIcon({ size = 15, ...props }: IconProps) {
  return <At size={size} weight="light" aria-hidden="true" {...props} />;
}

export function ConnectorIcon({
  glyph,
  size = 18,
  filled = false,
}: {
  glyph: ConnectorGlyph;
  size?: number;
  filled?: boolean;
}) {
  switch (glyph) {
    case 'table':
      return <TableIcon size={size} filled={filled} />;
    case 'folder':
      return <FolderIcon size={size} filled={filled} />;
    case 'envelope':
      return <EnvelopeIcon size={size} filled={filled} />;
    case 'globe':
      return <GlobeIcon size={size} filled={filled} />;
    case 'plug':
      return <PlugIcon size={size} filled={filled} />;
    default:
      return <FileIcon size={size} filled={filled} />;
  }
}
