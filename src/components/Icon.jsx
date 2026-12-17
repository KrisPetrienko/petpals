/* Lucide icons by kebab-case name, e.g. <Icon name="paw-print" size="sm" />.
   size: xs | sm | lg → adds the matching .icon--{size} class from main.css. */
import {
  PanelRightClose, PanelRightOpen, List, History, MousePointerClick, CircleParking, Accessibility, CircleCheck, Image as ImageIcon, Moon, StickyNote, AlertCircle, Archive, ArchiveRestore, Circle, AlertTriangle, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, BadgeCheck, BedDouble, Bell, BellRing, Bike, Briefcase,
  Building2, Cake, Calendar, CalendarCheck, CalendarDays, CalendarPlus, CalendarX, Camera, Car, Check, CheckCheck,
  ChevronDown, ChevronUp, ClipboardList, Clock, Clock4, Coffee, CreditCard, Dna, Download, Eye, EyeOff, Footprints, Globe,
  GraduationCap, HandHeart, Headset, Heart, HeartPulse, Home, ImagePlus, Images, KeyRound, Languages,
  Droplet, LayoutDashboard, LayoutGrid, Loader2, LocateFixed, Lock, LogOut, Mail, MailCheck, Map, MapPin, Megaphone, Menu,
  MessageCircle, MessageSquareText, MessagesSquare, Minus, Navigation, NotebookPen, Package, Paperclip, PartyPopper,
  PawPrint, Pencil, PenLine, Phone, Pill, Plus, PlusCircle, Ruler, Scissors, Search, SearchX, Send, SendHorizontal,
  ShieldCheck, ShoppingBag, Siren, SlidersHorizontal, Sparkles, Star, Stethoscope, Store, Syringe, Timer, Trash2,
  Truck, User, UserPlus, UserRound, UserX, Users, Utensils, Wallet, Weight, X, XCircle, Zap,
  Sun, Inbox, Banknote, TrendingDown, TrendingUp, ClipboardCheck, Play, Square, ChevronLeft, ChevronRight, RotateCcw, Reply, Landmark, LogIn, Hourglass, Smartphone, Flame,
  Tags, House, ExternalLink, IdCard, Route, Info, Ellipsis, Repeat, Target, Flag, Kanban, FileSignature, ShieldPlus, Percent, Move, Scan, Receipt, RefreshCw,
  Radar, CalendarRange, CalendarClock, ListChecks, DoorOpen, Brush, Ear, Flower2, ShowerHead, Smile, Baby,
} from 'lucide-react';

const ICONS = {
  list: List, history: History, moon: Moon, 'sticky-note': StickyNote, baby: Baby, brush: Brush, ear: Ear, 'flower-2': Flower2, 'shower-head': ShowerHead, smile: Smile,
  radar: Radar, 'calendar-range': CalendarRange, 'calendar-clock': CalendarClock, 'list-checks': ListChecks, 'door-open': DoorOpen,
  target: Target, flag: Flag, kanban: Kanban, 'file-signature': FileSignature, 'shield-plus': ShieldPlus, percent: Percent, move: Move, scan: Scan, receipt: Receipt, 'refresh-cw': RefreshCw,
  'alert-circle': AlertCircle, archive: Archive, 'archive-restore': ArchiveRestore, circle: Circle, 'alert-triangle': AlertTriangle, 'arrow-left': ArrowLeft, 'arrow-right': ArrowRight, 'arrow-up': ArrowUp, 'arrow-up-right': ArrowUpRight,
  'badge-check': BadgeCheck, 'bed-double': BedDouble, bell: Bell, 'bell-ring': BellRing, bike: Bike, briefcase: Briefcase,
  'building-2': Building2, cake: Cake, calendar: Calendar, 'calendar-check': CalendarCheck, 'calendar-days': CalendarDays,
  'calendar-plus': CalendarPlus, 'calendar-x': CalendarX, camera: Camera, car: Car, check: Check, 'check-check': CheckCheck,
  'chevron-down': ChevronDown, 'chevron-up': ChevronUp, 'clipboard-list': ClipboardList, clock: Clock, coffee: Coffee, 'clock-4': Clock4, 'credit-card': CreditCard,
  dna: Dna, download: Download, eye: Eye, 'eye-off': EyeOff, footprints: Footprints, globe: Globe,
  'graduation-cap': GraduationCap, 'hand-heart': HandHeart, headset: Headset, heart: Heart, 'heart-pulse': HeartPulse,
  home: Home, 'image-plus': ImagePlus, images: Images, 'key-round': KeyRound, languages: Languages,
  'layout-dashboard': LayoutDashboard, 'layout-grid': LayoutGrid, 'loader-2': Loader2, 'locate-fixed': LocateFixed,
  lock: Lock, droplet: Droplet, 'log-out': LogOut, mail: Mail, 'mail-check': MailCheck, map: Map, 'map-pin': MapPin, megaphone: Megaphone,
  menu: Menu, 'message-circle': MessageCircle, 'message-square-text': MessageSquareText, 'messages-square': MessagesSquare,
  minus: Minus, navigation: Navigation, 'notebook-pen': NotebookPen, package: Package, paperclip: Paperclip,
  'party-popper': PartyPopper, 'paw-print': PawPrint, 'mouse-pointer-click': MousePointerClick, pencil: Pencil, 'pen-line': PenLine, phone: Phone, pill: Pill,
  plus: Plus, 'plus-circle': PlusCircle, 'circle-plus': PlusCircle, 'circle-parking': CircleParking, accessibility: Accessibility, 'check-circle-2': CircleCheck, image: ImageIcon, ruler: Ruler, scissors: Scissors, search: Search, 'search-x': SearchX,
  send: Send, 'send-horizontal': SendHorizontal, 'shield-check': ShieldCheck, 'shopping-bag': ShoppingBag, siren: Siren,
  'sliders-horizontal': SlidersHorizontal, sparkles: Sparkles, star: Star, stethoscope: Stethoscope, store: Store,
  syringe: Syringe, timer: Timer, 'trash-2': Trash2, truck: Truck, user: User, 'user-plus': UserPlus,
  'user-round': UserRound, 'user-x': UserX, users: Users, utensils: Utensils, wallet: Wallet,
  weight: Weight, x: X, 'x-circle': XCircle, zap: Zap,
  sun: Sun, inbox: Inbox, banknote: Banknote, 'trending-down': TrendingDown, 'trending-up': TrendingUp, 'clipboard-check': ClipboardCheck, play: Play, square: Square,
  'chevron-left': ChevronLeft, 'chevron-right': ChevronRight, 'rotate-ccw': RotateCcw, reply: Reply, landmark: Landmark, 'log-in': LogIn, hourglass: Hourglass, smartphone: Smartphone, flame: Flame,
  tags: Tags, house: House, 'external-link': ExternalLink, 'id-card': IdCard, 'panel-right-close': PanelRightClose, 'panel-right-open': PanelRightOpen,
  route: Route, info: Info, ellipsis: Ellipsis, repeat: Repeat,
};

export default function Icon({ name, size, className = '', ...rest }) {
  const Cmp = ICONS[name];
  if (!Cmp) {
    if (import.meta.env.DEV) console.warn(`Icon "${name}" is not registered in Icon.jsx`);
    return null;
  }
  const cls = ['icon', size && `icon--${size}`, className].filter(Boolean).join(' ');
  return <Cmp className={cls} aria-hidden={rest['aria-label'] ? undefined : true} {...rest} />;
}
