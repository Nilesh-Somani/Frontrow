import { Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
    CalendarOutlineIcon,
    StarIcon,
    TimeIcon,
    LocationIcon,
    BookmarkIcon,
    BookmarkFillIcon,
    ArrowRightIcon,
    FlameIcon,
} from "../Icon";
import { buildEventUrl, buildEventDetailUrl } from "../../utils/routeUtils";
import { formatMoney } from "../../utils/currency";
import { formatEventSchedule } from "../../utils/timezone";
import {
    getEventLocationDisplay,
    getEventOrganizerName,
    getEventRatingMeta,
    isEventPast,
    getEventCoverImage,
} from "../../utils/eventDisplay";
import { usePreferences } from "../../hooks/usePreferences";
import { toggleSavedEvent } from "../../store/user/userSlice";
import { Tooltip } from "../../ui";

export default function EventGridCard({ event }) {
    const dispatch = useDispatch();
    const { currency, timezone, language, t } = usePreferences();
    const authUser = useSelector((state) => state.auth?.user);
    const savedEventIds = useSelector((state) => state.user?.savedEventIds || []);
    const isSaved =
        savedEventIds.includes(String(event._id)) ||
        (authUser?.savedEvents || []).some((id) => String(id?._id || id) === String(event._id));

    const minPrice =
        event.tickets && event.tickets.length > 0
            ? Math.min(...event.tickets.map((tk) => tk.price || 0))
            : 0;

    const eventCurrency =
        event.originalCurrency ||
        event.currency ||
        event.tickets?.[0]?.originalCurrency ||
        event.tickets?.[0]?.currency ||
        "INR";
    const lockedRates = event.currencyRateMode === "fixed" ? event.lockedExchangeRates : null;
    const formattedPrice =
        minPrice === 0
            ? t("events.free") || "Free"
            : formatMoney({
                  amount: minPrice,
                  fromCurrency: eventCurrency,
                  toCurrency: currency,
                  locale: language,
                  lockedRates,
              });

    const schedule = formatEventSchedule(event, timezone, language, false);
    const detailUrl = buildEventDetailUrl(event);
    const coverImg = getEventCoverImage(event);
    const locationDisplay = getEventLocationDisplay(event);
    const organizerName = getEventOrganizerName(event);
    const { formattedRating, reviewCount, hasReviews, rating } = getEventRatingMeta(event);
    const past = isEventPast(event);

    const normalizedCategories = (Array.isArray(event.categories) ? event.categories : [])
        .map((cat, idx) => {
            const name = typeof cat === "object" ? cat?.name : typeof cat === "string" ? cat : "";
            const slug = typeof cat === "object" ? cat?.slug || cat?.name?.toLowerCase() : cat;
            if (!name) return null;
            return { key: cat?._id || cat?.slug || idx, name, slug };
        })
        .filter(Boolean);
    const visibleCategories = normalizedCategories.slice(0, 2);
    const extraCategoriesCount = Math.max(0, normalizedCategories.length - 2);

    const ratingText = hasReviews
        ? `${formattedRating} (${reviewCount})`
        : rating > 0
        ? formattedRating
        : "New";

    return (
        <article className="group bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden hover:shadow-lg hover:border-purple-300 dark:hover:border-purple-600/60 transition-all flex flex-col h-full">
            <div className="relative h-48 bg-gray-100 dark:bg-gray-750 overflow-hidden">
                <Link to={detailUrl} className="block w-full h-full" aria-label={event.title}>
                    <img
                        src={coverImg}
                        alt={event.title}
                        className={`w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300 ${
                            past ? "grayscale-[25%] opacity-90" : ""
                        }`}
                    />
                </Link>

                <div className="absolute top-3 left-3 flex items-center gap-1.5 pointer-events-none">
                    <span className="bg-purple-600 text-white px-2.5 py-1 rounded-full text-xs font-semibold shadow-xs">
                        {formattedPrice}
                    </span>
                    {past && (
                        <span className="bg-gray-900/85 text-gray-100 px-2.5 py-1 rounded-full text-xs font-semibold border border-white/20 shadow-xs">
                            Past Event
                        </span>
                    )}
                </div>

                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                    {authUser && !authUser.isScannerAccount && (
                        <Tooltip content={isSaved ? "Remove from Saved Events" : "Save Event"} placement="top">
                            <button
                                type="button"
                                aria-label={isSaved ? "Unsave event" : "Save event"}
                                aria-pressed={isSaved}
                                onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    dispatch(toggleSavedEvent(event._id));
                                }}
                                className={`p-1.5 rounded-full bg-white/95 dark:bg-gray-900/95 border shadow-xs transition-all duration-150 active:scale-90 cursor-pointer ${
                                    isSaved
                                        ? "border-purple-300 dark:border-purple-600 text-purple-600 dark:text-purple-400"
                                        : "border-gray-200/70 dark:border-gray-700/70 text-gray-600 dark:text-gray-300 hover:text-purple-600"
                                }`}
                            >
                                {isSaved ? <BookmarkFillIcon size={15} /> : <BookmarkIcon size={15} />}
                            </button>
                        </Tooltip>
                    )}

                    <div
                        className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold bg-white/95 dark:bg-gray-900/95 border border-gray-200/70 dark:border-gray-700/70 shadow-xs pointer-events-none ${
                            rating > 0
                                ? "text-amber-700 dark:text-amber-300"
                                : "text-gray-700 dark:text-gray-200"
                        }`}
                    >
                        {rating > 0 && (
                            <StarIcon size={13} className="text-amber-500 dark:text-amber-300 shrink-0" />
                        )}
                        <span>{ratingText}</span>
                    </div>
                </div>

                {event.bookingsCount > 0 && (
                    <div className="absolute bottom-3 left-3 bg-black/75 text-white text-xs px-2.5 py-1 rounded-full pointer-events-none inline-flex items-center gap-1">
                        <FlameIcon size={13} className="text-amber-400 shrink-0" />
                        <span>{event.bookingsCount} {event.bookingsCount === 1 ? "booking" : "bookings"}</span>
                    </div>
                )}
            </div>

            <div className="p-5 flex flex-col flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-gray-400 mb-2">
                    <span className="inline-flex items-center gap-1">
                        <CalendarOutlineIcon size={14} className="shrink-0" />
                        <span>{schedule.dateStr}</span>
                    </span>
                    {schedule.timeStr && (
                        <span className="inline-flex items-center gap-1">
                            <TimeIcon size={14} className="shrink-0" />
                            <span>{schedule.timeStr}</span>
                        </span>
                    )}
                </div>

                <Link to={detailUrl} className="block mb-2">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100 group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors line-clamp-2 leading-snug">
                        {event.title}
                    </h3>
                </Link>

                <div className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300 mb-1.5 min-w-0">
                    <LocationIcon size={14} className="shrink-0 text-gray-400 dark:text-gray-500" />
                    <span className="truncate">{locationDisplay}</span>
                </div>

                {organizerName && (
                    <div className="text-xs text-gray-500 dark:text-gray-400 mb-4 truncate">
                        by {organizerName}
                    </div>
                )}

                <div className="mt-auto pt-3.5 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                        {visibleCategories.length > 0 ? (
                            <>
                                {visibleCategories.map((cat) => (
                                    <Link
                                        key={cat.key}
                                        to={buildEventUrl({ category: cat.slug })}
                                        className="px-2 py-0.5 text-xs font-medium rounded-md bg-purple-50 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/70 transition truncate max-w-[120px]"
                                    >
                                        {cat.name}
                                    </Link>
                                ))}
                                {extraCategoriesCount > 0 && (
                                    <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 shrink-0">
                                        +{extraCategoriesCount}
                                    </span>
                                )}
                            </>
                        ) : (
                            <span className="px-2 py-0.5 text-xs font-medium rounded-md bg-purple-50 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300">
                                General
                            </span>
                        )}
                    </div>

                    <Link
                        to={detailUrl}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300 transition-colors shrink-0 whitespace-nowrap"
                    >
                        <span>View Event</span>
                        <ArrowRightIcon size={14} />
                    </Link>
                </div>
            </div>
        </article>
    );
}
