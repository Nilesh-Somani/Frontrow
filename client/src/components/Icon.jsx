// src/components/Icon.jsx

/* =======================
   ICON IMPORTS
======================= */

import {
  RiCalendarEventLine,
  RiStarFill,
  RiFacebookFill,
  RiTwitterFill,
  RiInstagramLine,
  RiLinkedinFill,
  RiUser3Line,
  RiHome4Line,
  RiCalendar2Line,
  RiApps2Line,
  RiDashboardLine,
  RiAddCircleLine,
  RiGroupLine,
  RiBarChart2Line,
  RiShieldUserLine,
  RiUserCommunityLine,
  RiTicketLine,
  RiUserStarLine,
  RiSettings3Line,
  RiLogoutBoxRLine,
  RiMenuLine,
  RiCloseLine,
  RiUserLine,
  RiAdminLine,
  RiEditLine,
  RiDeleteBinLine,
  RiSearchLine,
  RiAddLine,
  RiMoneyDollarCircleLine,
  RiBarChartLine,
  RiDownloadLine,
  RiArrowUpLine,
  RiArrowDownLine,
  RiSubtractLine,
  RiBankCardLine,
  RiPaypalLine,
  RiAppleLine,
  RiCheckLine,
  RiShieldCheckLine,
  RiRefundLine,
  RiVerifiedBadgeLine,
  RiInformationLine,
  RiFileTextLine,
  RiImageLine,
  RiArrowLeftLine,
  RiArrowRightLine,
  RiMusic2Line,
  RiCpuLine,
  RiFootballLine,
  RiPaletteLine,
  RiRestaurantLine,
  RiBriefcaseLine,
  RiGraduationCapLine,
  RiHeartPulseLine,
  RiHomeLine,
  RiTimeLine,
  RiMapPinLine,
  RiArrowRightSLine,
  RiShareLine,
  RiLink,
  RiCalendarLine,
  RiGridLine,
  RiListCheck,
  RiMailLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiEyeLine,
  RiDownloadCloudLine,
  RiNotification3Line,
  RiBuildingLine,
  RiShieldLine,
  RiCommunityLine,
  RiGlobalLine,
  RiSunLine,
  RiMoonLine,
  RiComputerLine,
  RiFlaskLine,
  RiRunLine,
  RiMentalHealthLine,
  RiGobletLine,
  RiAncientGateLine,
  RiCompass3Line,
  RiPlantLine,
  RiGamepadLine,
  RiEmotionLaughLine,
  RiCameraLensLine,
  RiFilmLine,
  RiSparklingLine,
  RiTShirtLine,
  RiBookOpenLine,
  RiHandHeartLine,
  RiPenNibLine,
  RiRobot2Line,
  RiPlanetLine,
  RiMicLine,
  RiCodeSSlashLine,
  RiHammerLine,
  RiFundsLine,
  RiBankLine,
  RiUserVoiceLine,
  RiMovie2Line,
  RiCompassLine,
  RiQrCodeLine,
  RiQrScan2Line,
  RiCameraLine,
  RiFileCopyLine,
  RiKey2Line,
  RiBookmarkLine,
  RiBookmarkFill,
  RiSmartphoneLine,
  RiTabletLine,
  RiFireLine,
  RiPhoneLine,
  RiAlertLine,
  RiLockLine,
} from "react-icons/ri";

import {
  HiUsers,
  HiUserGroup,
  HiCalendarDays,
  HiCurrencyDollar,
} from "react-icons/hi2";

/* =======================
   BRAND / APP IDENTITY
======================= */

export const BrandIcon = ({ size = 18, className = "" }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Outer notched classic admission pass silhouette */}
    <path
      d="M3.5 7A2.5 2.5 0 0 1 6 4.5h12A2.5 2.5 0 0 1 20.5 7v2.4a2.6 2.6 0 0 0 0 5.2V17a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 17v-2.4a2.6 2.6 0 0 0 0-5.2V7Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Inner classic proscenium theater arch */}
    <path
      d="M8.25 16.25V11.5a3.75 3.75 0 0 1 7.5 0v4.75"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Front-row stage baseline */}
    <path
      d="M6.75 16.25h10.5"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
    />
    {/* Central 4-point premiere marquee star */}
    <path
      d="M12 9.65l.68 1.67 1.67.68-1.67.68L12 14.35l-.68-1.67-1.67-.68 1.67-.68L12 9.65Z"
      fill="currentColor"
    />
  </svg>
);

/* =======================
   COMMON UI ICONS
======================= */

export const StarIcon = ({ size = 14, className = "text-yellow-400" }) => (
  <RiStarFill size={size} className={className} />
);

export const MenuIcon = ({ size = 24, className = "" }) => (
  <RiMenuLine size={size} className={className} />
);

export const CloseIcon = ({ size = 24, className = "" }) => (
  <RiCloseLine size={size} className={className} />
);

export const CalendarOutlineIcon = ({ size = 16, className = "" }) => (
  <RiCalendarLine size={size} className={className} />
);

export const TimeIcon = ({ size = 16, className = "" }) => (
  <RiTimeLine size={size} className={className} />
);

export const LocationIcon = ({ size = 16, className = "" }) => (
  <RiMapPinLine size={size} className={className} />
);

/* =======================
   SOCIAL (Footer.jsx)
======================= */

export const FacebookIcon = ({ size = 20, className = "" }) => (
  <RiFacebookFill size={size} className={className} />
);

export const TwitterIcon = ({ size = 20, className = "" }) => (
  <RiTwitterFill size={size} className={className} />
);

export const InstagramIcon = ({ size = 20, className = "" }) => (
  <RiInstagramLine size={size} className={className} />
);

export const LinkedinIcon = ({ size = 20, className = "" }) => (
  <RiLinkedinFill size={size} className={className} />
);

/* =======================
   NAVIGATION (Navbar.jsx)
======================= */

export const HomeIcon = ({ size = 16, className = "" }) => (
  <RiHome4Line size={size} className={className} />
);

export const EventsIcon = ({ size = 16, className = "" }) => (
  <RiCalendar2Line size={size} className={className} />
);

export const CategoriesIcon = ({ size = 16, className = "" }) => (
  <RiApps2Line size={size} className={className} />
);

export const DashboardIcon = ({ size = 16, className = "" }) => (
  <RiDashboardLine size={size} className={className} />
);

export const CreateEventIcon = ({ size = 16, className = "" }) => (
  <RiAddCircleLine size={size} className={className} />
);

export const AttendeesIcon = ({ size = 16, className = "" }) => (
  <RiGroupLine size={size} className={className} />
);

export const AnalyticsIcon = ({ size = 16, className = "" }) => (
  <RiBarChart2Line size={size} className={className} />
);

export const BookingsIcon = ({ size = 16, className = "" }) => (
  <RiTicketLine size={size} className={className} />
);

/* =======================
   AUTH / ROLE ICONS (Auth.jsx, Navbar.jsx)
======================= */

export const AuthUserIcon = ({ size = 20, className = "" }) => (
  <RiUserLine size={size} className={className} />
);

export const AuthAdminIcon = ({ size = 20, className = "" }) => (
  <RiAdminLine size={size} className={className} />
);

export const OrganizerIcon = ({ size = 20, className = "" }) => (
  <RiCalendarEventLine size={size} className={className} />
);

export const BecomeOrganizerIcon = ({ size = 16, className = "" }) => (
  <RiUserStarLine size={size} className={className} />
);

export const ProfileIcon = ({ size = 18, className = "" }) => (
  <RiUser3Line size={size} className={className} />
);

/* =======================
   SETTINGS / SESSION
======================= */

export const SettingsIcon = ({ size = 16, className = "" }) => (
  <RiSettings3Line size={size} className={className} />
);

export const LogoutIcon = ({ size = 16, className = "" }) => (
  <RiLogoutBoxRLine size={size} className={className} />
);

/* =======================
   ADMIN / DASHBOARD STATS
======================= */

export const UsersIcon = ({ size = 20, className = "" }) => (
  <HiUsers size={size} className={className} />
);

export const UserGroupIcon = ({ size = 20, className = "" }) => (
  <HiUserGroup size={size} className={className} />
);

export const TotalEventsIcon = ({ size = 20, className = "" }) => (
  <HiCalendarDays size={size} className={className} />
);

export const RevenueIcon = ({ size = 20, className = "" }) => (
  <HiCurrencyDollar size={size} className={className} />
);

/* =======================
   ACTION ICONS
======================= */

export const AddIcon = ({ size = 18, className = "" }) => (
  <RiAddLine size={size} className={className} />
);

export const EditIcon = ({ size = 18, className = "" }) => (
  <RiEditLine size={size} className={className} />
);

export const DeleteIcon = ({ size = 18, className = "" }) => (
  <RiDeleteBinLine size={size} className={className} />
);

export const SearchIcon = ({ size = 18, className = "" }) => (
  <RiSearchLine size={size} className={className} />
);

export const DownloadIcon = ({ size = 18, className = "" }) => (
  <RiDownloadLine size={size} className={className} />
);

export const MinusIcon = ({ size = 18, className = "" }) => (
  <RiSubtractLine size={size} className={className} />
);

/* =======================
   ANALYTICS METRICS
======================= */

export const ArrowUpIcon = ({ size = 16, className = "" }) => (
  <RiArrowUpLine size={size} className={className} />
);

export const ArrowDownIcon = ({ size = 16, className = "" }) => (
  <RiArrowDownLine size={size} className={className} />
);

export const TotalBookingsIcon = ({ size = 20, className = "" }) => (
  <RiTicketLine size={size} className={className} />
);

export const MoneyIcon = ({ size = 20, className = "" }) => (
  <RiMoneyDollarCircleLine size={size} className={className} />
);

export const ChartIcon = ({ size = 20, className = "" }) => (
  <RiBarChartLine size={size} className={className} />
);

/* =======================
   PAYMENT ICONS
======================= */

export const CardIcon = ({ size = 20, className = "" }) => (
  <RiBankCardLine size={size} className={className} />
);

export const PaypalIcon = ({ size = 20, className = "" }) => (
  <RiPaypalLine size={size} className={className} />
);

export const ApplePayIcon = ({ size = 20, className = "" }) => (
  <RiAppleLine size={size} className={className} />
);

/* =======================
    STATUS / SUCCESS ICONS
======================= */

export const SuccessIcon = ({ size = 24, className = "" }) => (
  <RiCheckLine size={size} className={className} />
);

export const CheckIcon = ({ size = 18, className = "" }) => (
  <RiCheckLine size={size} className={className} />
);

export const GlobeIcon = ({ size = 18, className = "" }) => (
  <RiGlobalLine size={size} className={className} />
);

export const SecureIcon = ({ size = 16, className = "" }) => (
  <RiShieldCheckLine size={size} className={className} />
);

export const RefundIcon = ({ size = 16, className = "" }) => (
  <RiRefundLine size={size} className={className} />
);

export const VerifiedIcon = ({ size = 16, className = "" }) => (
  <RiVerifiedBadgeLine size={size} className={className} />
);

// STEPPER / FORM ICONS
export const InfoIcon = ({ size = 18, className = "" }) => (
  <RiInformationLine size={size} className={className} />
);

export const FileIcon = ({ size = 18, className = "" }) => (
  <RiFileTextLine size={size} className={className} />
);

export const ImageIcon = ({ size = 24, className = "" }) => (
  <RiImageLine size={size} className={className} />
);

// NAVIGATION ARROWS
export const ArrowLeftIcon = ({ size = 18, className = "" }) => (
  <RiArrowLeftLine size={size} className={className} />
);

export const ArrowRightIcon = ({ size = 18, className = "" }) => (
  <RiArrowRightLine size={size} className={className} />
);

/* =======================
   CATEGORY ICONS
======================= */

export const MusicIcon = ({ size = 20, className = "" }) => (
  <RiMusic2Line size={size} className={className} />
);

export const TechnologyIcon = ({ size = 20, className = "" }) => (
  <RiCpuLine size={size} className={className} />
);

export const SportsIcon = ({ size = 20, className = "" }) => (
  <RiFootballLine size={size} className={className} />
);

export const ArtsIcon = ({ size = 20, className = "" }) => (
  <RiPaletteLine size={size} className={className} />
);

export const FoodIcon = ({ size = 20, className = "" }) => (
  <RiRestaurantLine size={size} className={className} />
);

export const BusinessIcon = ({ size = 20, className = "" }) => (
  <RiBriefcaseLine size={size} className={className} />
);

export const EducationIcon = ({ size = 20, className = "" }) => (
  <RiGraduationCapLine size={size} className={className} />
);

export const HealthIcon = ({ size = 20, className = "" }) => (
  <RiHeartPulseLine size={size} className={className} />
);

export const HomeOutlineIcon = ({ size = 18, className = "" }) => (
  <RiHomeLine size={size} className={className} />
);

// NAV / BREADCRUMB ICONS
export const BreadcrumbArrowIcon = ({ size = 16, className = "" }) => (
  <RiArrowRightSLine size={size} className={className} />
);

// SEARCH ICON (replace lucide / hi)
export const SearchOutlineIcon = ({ size = 18, className = "" }) => (
  <RiSearchLine size={size} className={className} />
);

// SHARE / LINK ICONS
export const ShareIcon = ({ size = 18, className = "" }) => (
  <RiShareLine size={size} className={className} />
);

export const LinkIcon = ({ size = 18, className = "" }) => (
  <RiLink size={size} className={className} />
);

/* =======================
   UNIDENTIFIED / FUTURE USE
   (keep here till more files)
======================= */

export const GridIcon = ({ size = 20, className = "" }) => (
  <RiGridLine size={size} className={className} />
);

export const ListIcon = ({ size = 20, className = "" }) => (
  <RiListCheck size={size} className={className} />
);

// ACTION / STATUS ICONS
export const MailIcon = ({ size = 20, className = "" }) => (
  <RiMailLine size={size} className={className} />
);

export const ConfirmedIcon = ({ size = 20, className = "" }) => (
  <RiCheckboxCircleLine size={size} className={className} />
);

export const PendingIcon = ({ size = 20, className = "" }) => (
  <RiTimeLine size={size} className={className} />
);

export const CancelledIcon = ({ size = 20, className = "" }) => (
  <RiCloseCircleLine size={size} className={className} />
);

export const ViewIcon = ({ size = 20, className = "" }) => (
  <RiEyeLine size={size} className={className} />
);

export const ExportIcon = ({ size = 20, className = "" }) => (
  <RiDownloadCloudLine size={size} className={className} />
);

export const NotificationIcon = ({ size = 20, className = "" }) => (
  <RiNotification3Line size={size} className={className} />
);

export const OrganizationIcon = ({ size = 18, className = "" }) => (
  <RiBuildingLine size={size} className={className} />
);

export const SecurityIcon = ({ size = 18, className = "" }) => (
  <RiShieldLine size={size} className={className} />
);

// RiUserCommunityLine (previous UserIcon)
// RiShieldUserLine (old AdminIcon)

export const ScienceIcon = ({ size = 20, className = "" }) => (
  <RiFlaskLine size={size} className={className} />
);

export const FitnessIcon = ({ size = 20, className = "" }) => (
  <RiRunLine size={size} className={className} />
);

export const WellnessIcon = ({ size = 20, className = "" }) => (
  <RiMentalHealthLine size={size} className={className} />
);

export const CultureIcon = ({ size = 20, className = "" }) => (
  <RiAncientGateLine size={size} className={className} />
);

export const DrinkIcon = ({ size = 20, className = "" }) => (
  <RiGobletLine size={size} className={className} />
);

export const ComedyIcon = ({ size = 20, className = "" }) => (
  <RiEmotionLaughLine size={size} className={className} />
);

export const GamingIcon = ({ size = 20, className = "" }) => (
  <RiGamepadLine size={size} className={className} />
);

export const OutdoorIcon = ({ size = 20, className = "" }) => (
  <RiPlantLine size={size} className={className} />
);

export const PhotographyIcon = ({ size = 20, className = "" }) => (
  <RiCameraLensLine size={size} className={className} />
);

export const FilmIcon = ({ size = 20, className = "" }) => (
  <RiFilmLine size={size} className={className} />
);

export const TheaterIcon = ({ size = 20, className = "" }) => (
  <RiMovie2Line size={size} className={className} />
);

export const DanceIcon = ({ size = 20, className = "" }) => (
  <RiSparklingLine size={size} className={className} />
);

export const FashionIcon = ({ size = 20, className = "" }) => (
  <RiTShirtLine size={size} className={className} />
);

export const LiteratureIcon = ({ size = 20, className = "" }) => (
  <RiBookOpenLine size={size} className={className} />
);

export const NetworkingIcon = ({ size = 20, className = "" }) => (
  <RiUserVoiceLine size={size} className={className} />
);

export const CharityIcon = ({ size = 20, className = "" }) => (
  <RiHandHeartLine size={size} className={className} />
);

export const DesignIcon = ({ size = 20, className = "" }) => (
  <RiPenNibLine size={size} className={className} />
);

export const FinanceIcon = ({ size = 20, className = "" }) => (
  <RiFundsLine size={size} className={className} />
);

export const RoboticsIcon = ({ size = 20, className = "" }) => (
  <RiRobot2Line size={size} className={className} />
);

export const AstronomyIcon = ({ size = 20, className = "" }) => (
  <RiPlanetLine size={size} className={className} />
);

export const SpeakingIcon = ({ size = 20, className = "" }) => (
  <RiMicLine size={size} className={className} />
);

export const CodingIcon = ({ size = 20, className = "" }) => (
  <RiCodeSSlashLine size={size} className={className} />
);

export const WorkshopIcon = ({ size = 20, className = "" }) => (
  <RiHammerLine size={size} className={className} />
);

export const BankingIcon = ({ size = 20, className = "" }) => (
  <RiBankLine size={size} className={className} />
);

export const ExploreIcon = ({ size = 20, className = "" }) => (
  <RiCompassLine size={size} className={className} />
);

export const CommunityIcon = ({ size = 20, className = "" }) => (
  <RiCommunityLine size={size} className={className} />
);

export const DefaultCategoryIcon = ({ size = 20, className = "" }) => (
  <RiGridLine size={size} className={className} />
);

export const TravelIcon = ({ size = 20, className = "" }) => (
  <RiCompass3Line size={size} className={className} />
);

export const ErrorLogsIcon = ({ size = 18, className = "" }) => (
  <RiCloseCircleLine size={size} className={className} />
);

export const AuditLogsIcon = ({ size = 18, className = "" }) => (
  <RiFileTextLine size={size} className={className} />
);

export const SunIcon = ({ size = 18, className = "" }) => (
  <RiSunLine size={size} className={className} />
);

export const MoonIcon = ({ size = 18, className = "" }) => (
  <RiMoonLine size={size} className={className} />
);

export const SystemThemeIcon = ({ size = 18, className = "" }) => (
  <RiComputerLine size={size} className={className} />
);

export const ThemeIcon = ({ size = 18, className = "" }) => (
  <RiSunLine size={size} className={className} />
);

export const QrCodeIcon = ({ size = 18, className = "" }) => (
  <RiQrCodeLine size={size} className={className} />
);

export const QrScanIcon = ({ size = 18, className = "" }) => (
  <RiQrScan2Line size={size} className={className} />
);

export const CameraIcon = ({ size = 18, className = "" }) => (
  <RiCameraLine size={size} className={className} />
);

export const CopyIcon = ({ size = 16, className = "" }) => (
  <RiFileCopyLine size={size} className={className} />
);

export const KeyIcon = ({ size = 18, className = "" }) => (
  <RiKey2Line size={size} className={className} />
);

export const BookmarkIcon = ({ size = 18, className = "" }) => (
  <RiBookmarkLine size={size} className={className} />
);

export const BookmarkFillIcon = ({ size = 18, className = "" }) => (
  <RiBookmarkFill size={size} className={className} />
);

export const SmartphoneIcon = ({ size = 18, className = "" }) => (
  <RiSmartphoneLine size={size} className={className} aria-hidden="true" />
);

export const TabletIcon = ({ size = 18, className = "" }) => (
  <RiTabletLine size={size} className={className} aria-hidden="true" />
);

export const FlameIcon = ({ size = 16, className = "" }) => (
  <RiFireLine size={size} className={className} aria-hidden="true" />
);

export const PhoneIcon = ({ size = 16, className = "" }) => (
  <RiPhoneLine size={size} className={className} aria-hidden="true" />
);

export const AlertWarningIcon = ({ size = 16, className = "" }) => (
  <RiAlertLine size={size} className={className} aria-hidden="true" />
);

export const LockIcon = ({ size = 18, className = "" }) => (
  <RiLockLine size={size} className={className} aria-hidden="true" />
);

export const GoogleIcon = ({ size = 18, className = "" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

