// Lucide ikonları (https://lucide.dev/icons/) — uygulama ikonları tek kaynaktan.
// Eski adlar korunur; bileşenler className/strokeWidth gibi SVG özniteliklerini geçirir.
import type { ComponentType, SVGProps } from 'react';
import {
  Cable,
  CircleAlert,
  Cpu,
  Download,
  Eraser,
  FolderOpen,
  Hand,
  Monitor,
  Moon,
  Play,
  Redo2,
  RefreshCw,
  Scissors,
  Settings,
  Square,
  Sun,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  X,
  BookOpen,
  Zap,
} from 'lucide-react';
import type { LucideProps } from 'lucide-react';

type IconProps = SVGProps<SVGSVGElement>;

function wrap(Icon: ComponentType<LucideProps>): ComponentType<IconProps> {
  return function Wrapped(props: IconProps) {
    const { width, height, ...rest } = props;
    return (
      <Icon
        {...(rest as LucideProps)}
        aria-hidden="true"
        focusable="false"
        {...(width !== undefined ? { width } : {})}
        {...(height !== undefined ? { height } : {})}
      />
    );
  };
}

export const IconWire = wrap(Cable);
export const IconPan = wrap(Hand);
export const IconCut = wrap(Scissors);
export const IconUndo = wrap(Undo2);
export const IconRedo = wrap(Redo2);
export const IconTrash = wrap(Trash2);
export const IconSidebar = wrap(Square);
export const IconSun = wrap(Sun);
export const IconMoon = wrap(Moon);
export const IconMonitor = wrap(Monitor);
export const IconCpu = wrap(Cpu);
export const IconBook = wrap(BookOpen);
export const IconFolder = wrap(FolderOpen);
export const IconSettings = wrap(Settings);
export const IconSpeaker = wrap(Volume2);
export const IconAlert = wrap(CircleAlert);
export const IconRefresh = wrap(RefreshCw);
export const IconDownload = wrap(Download);
export const IconUpload = wrap(Upload);
export const IconPlay = wrap(Play);
export const IconClose = wrap(X);
export const IconClear = wrap(Eraser);
export const IconBolt = wrap(Zap);
