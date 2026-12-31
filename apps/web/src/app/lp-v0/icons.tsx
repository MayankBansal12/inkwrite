import { SketchIcon } from "sketchicon";
import ArrowUpIcon from "@sketchicon/hugeicons/icons/arrow-up-02";
import CheckIcon from "@sketchicon/hugeicons/icons/check";
import CheckCheckIcon from "@sketchicon/hugeicons/icons/check-check";
import ChevronDownIcon from "@sketchicon/hugeicons/icons/arrow-down-01";
import ChevronLeftIcon from "@sketchicon/hugeicons/icons/arrow-left-01";
import ChevronRightIcon from "@sketchicon/hugeicons/icons/arrow-right-01";
import ChevronUpIcon from "@sketchicon/hugeicons/icons/arrow-up-01";
import CodeXmlIcon from "@sketchicon/hugeicons/icons/code-xml";
import EyeIcon from "@sketchicon/hugeicons/icons/view";
import GlobeIcon from "@sketchicon/hugeicons/icons/globe-02";
import HistoryIcon from "@sketchicon/hugeicons/icons/history";
import Link2Icon from "@sketchicon/hugeicons/icons/link-01";
import LockKeyholeIcon from "@sketchicon/hugeicons/icons/lock";
import MaximizeIcon from "@sketchicon/hugeicons/icons/full-screen";
import MessageSquareIcon from "@sketchicon/hugeicons/icons/message-01";
import MinimizeIcon from "@sketchicon/hugeicons/icons/minimize-screen";
import MousePointer2Icon from "@sketchicon/hugeicons/icons/cursor-01";
import PauseIcon from "@sketchicon/hugeicons/icons/pause";
import PenToolIcon from "@sketchicon/hugeicons/icons/pen-tool-02";
import PencilIcon from "@sketchicon/hugeicons/icons/pencil-edit-02";
import PlayIcon from "@sketchicon/hugeicons/icons/play";
import Redo2Icon from "@sketchicon/hugeicons/icons/redo-03";
import BackwardIcon from "@sketchicon/hugeicons/icons/backward-02";
import RotateCcwIcon from "@sketchicon/hugeicons/icons/undo";
import SigmaIcon from "@sketchicon/hugeicons/icons/summation-01";
import SkipForwardIcon from "@sketchicon/hugeicons/icons/next";
import Table2Icon from "@sketchicon/hugeicons/icons/table-01";
import TypeIcon from "@sketchicon/hugeicons/icons/text";
import Undo2Icon from "@sketchicon/hugeicons/icons/undo-03";
import XIcon from "@sketchicon/hugeicons/icons/cancel-01";

// Keep fine strokes legible at toolbar sizes. SketchIcon hides decorative
// icons from screen readers and the buttons supply the accessible names.
function sketch(icon: typeof PlayIcon) {
  return function Icon({ size, fill }: { size: number; fill?: string }) {
    return <SketchIcon icon={icon} size={size} strokeWidth={1.9} roughness={1.2} fill={fill ?? "none"} />;
  };
}

export const ArrowUp = sketch(ArrowUpIcon);
export const Check = sketch(CheckIcon);
export const CheckCheck = sketch(CheckCheckIcon);
export const ChevronDown = sketch(ChevronDownIcon);
export const ChevronLeft = sketch(ChevronLeftIcon);
export const ChevronRight = sketch(ChevronRightIcon);
export const ChevronUp = sketch(ChevronUpIcon);
export const CodeXml = sketch(CodeXmlIcon);
export const Eye = sketch(EyeIcon);
export const Globe = sketch(GlobeIcon);
export const History = sketch(HistoryIcon);
export const Link2 = sketch(Link2Icon);
export const LockKeyhole = sketch(LockKeyholeIcon);
export const Maximize = sketch(MaximizeIcon);
export const MessageSquare = sketch(MessageSquareIcon);
export const Minimize = sketch(MinimizeIcon);
export const MousePointer2 = sketch(MousePointer2Icon);
export const Pause = sketch(PauseIcon);
export const PenTool = sketch(PenToolIcon);
export const Pencil = sketch(PencilIcon);
export const Play = sketch(PlayIcon);
export const Redo2 = sketch(Redo2Icon);
export const RewindIcon = sketch(BackwardIcon);
export const RotateCcw = sketch(RotateCcwIcon);
export const Sigma = sketch(SigmaIcon);
export const SkipForward = sketch(SkipForwardIcon);
export const Table2 = sketch(Table2Icon);
export const Type = sketch(TypeIcon);
export const Undo2 = sketch(Undo2Icon);
export const X = sketch(XIcon);

export const choiceIcons = { Check, ChevronDown };
export const rewindIcons = { ChevronLeft, ChevronRight, RewindIcon, SkipForward };
export const reviewIcons = { Check, CheckCheck, ChevronDown, ChevronUp, Eye, MessageSquare, Undo2, X };
