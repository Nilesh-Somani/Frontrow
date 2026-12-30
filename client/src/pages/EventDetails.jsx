import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { CalendarOutlineIcon, TimeIcon, LocationIcon, BreadcrumbArrowIcon, MinusIcon, AddIcon, SuccessIcon, FacebookIcon, TwitterIcon, LinkIcon, ShareIcon, MailIcon, ImageIcon, DeleteIcon, BookmarkIcon, BookmarkFillIcon, StarIcon } from "../components/Icon";
import {
    fetchEventById,
    clearSelectedEvent,
    submitEventReview,
    moderateEventReview,
    inviteEventGuests,
    createEventEdition,
} from "../store/events/eventsSlice";
import { uploadImage } from "../store/upload/uploadSlice";
import { toggleSavedEvent, fetchSavedEvents } from "../store/user/userSlice";
import axios from "../api/axios";
import Dropdown from "../components/Dropdown";
import { formatMoney } from "../utils/currency";
import { formatEventSchedule } from "../utils/timezone";
import { usePreferences } from "../hooks/usePreferences";
import { buildUserProfileUrl, buildEventDetailUrl } from "../utils/routeUtils";
import { usePageTitle } from "../hooks/usePageTitle";
import { Button, DatePicker, FileUpload, Form, Input, Modal, Textarea, Tooltip } from "../ui";
import { hasPermission } from "../utils/permissions";
import { resolveMediaUrl } from "../utils/mediaUrl";
import { getScrollBehavior } from "../utils/scroll";

export default function EventDetail() {
    const { user } = useSelector((state) => state.auth);
    const canBookTickets = hasPermission(user, "bookings_create");
    const canModerateReviews = hasPermission(user, ["events_manage", "events_approve"]);
    const { currency, timezone, language, formatDate } = usePreferences();
    const { eventId } = useParams();
    const navigate = useNavigate();
    const dispatch = useDispatch();

    const { selectedEvent: event, loading, error } = useSelector((state) => state.events);
    usePageTitle(event?.title, { isDynamic: true, fallback: "Event Details" });
    const locationMode = event?.location?.mode || "physical";

    const physicalLocation = event?.location?.physical?.venueSnapshot;
    const onlineLocation = event?.location?.online;

    const displayLocationName =
        physicalLocation?.name ||
        (locationMode === "online" ? "Online Event" : "Venue");

    const schedule = formatEventSchedule(event, timezone, language, true);
    const eventCurrency = event?.originalCurrency || event?.currency || event?.tickets?.[0]?.originalCurrency || event?.tickets?.[0]?.currency || "INR";
    const lockedRates = event?.currencyRateMode === "fixed" ? event?.lockedExchangeRates : null;
    const savedEventIds = useSelector((state) => state.user?.savedEventIds || []);
    const isSaved = Boolean(event?._id && (savedEventIds.includes(String(event._id)) || (user?.savedEvents || []).some((id) => String(id?._id || id) === String(event._id))));
    const [translationState, setTranslationState] = useState(null);
    const [translating, setTranslating] = useState(false);
    const [expandedDescriptionEventId, setExpandedDescriptionEventId] = useState(null);
    const isDescriptionExpanded = Boolean(event?._id && expandedDescriptionEventId === event._id);

    useEffect(() => {
        if (user?._id && !user?.isScannerAccount) {
            dispatch(fetchSavedEvents());
        }
    }, [dispatch, user?._id, user?.isScannerAccount]);

    const translatedContent =
        translationState &&
        translationState.eventId === event?._id &&
        translationState.language === language
            ? translationState
            : null;

    const handleTranslateEvent = async () => {
        if (!event || language === "en") return;
        if (translatedContent) {
            setTranslationState(null);
            return;
        }
        setTranslating(true);
        try {
            const res = await axios.post("/translations/translate", {
                texts: [event.title || "", event.description || ""],
                targetLang: language,
                sourceLang: "en",
            });
            const [tTitle, tDesc] = res.data?.data?.translations || [];
            if (tTitle || tDesc) {
                setTranslationState({
                    eventId: event._id,
                    language,
                    title: tTitle || event.title,
                    description: tDesc || event.description,
                });
            }
        } catch {
            setToast("Live translation unavailable right now");
        } finally {
            setTranslating(false);
        }
    };

    const [activeTab, setActiveTab] = useState("about");
    const [selectedTicketName, setSelectedTicketName] = useState(null);
    const [qty, setQty] = useState(1);

    const mobileBookingRef = useRef(null);
    const reviewsSectionRef = useRef(null);

    const [viewerImage, setViewerImage] = useState(null);

    const shareUrl = `${window.location.origin}${buildEventDetailUrl(event || eventId)}`;
    const shareText = `Check out this event: ${event?.title}`;
    const [toast, setToast] = useState(null);

    // Reviews & Moderation State
    const [reviewEligibility, setReviewEligibility] = useState(null);
    const [reviewRating, setReviewRating] = useState(5);
    const [hoverRating, setHoverRating] = useState(0);
    const [reviewComment, setReviewComment] = useState("");
    const [reviewImages, setReviewImages] = useState([]);
    const [reviewUploading, setReviewUploading] = useState(false);
    const [reviewSubmitting, setReviewSubmitting] = useState(false);
    const [reviewFeedback, setReviewFeedback] = useState("");
    const [takedownTargetId, setTakedownTargetId] = useState(null);
    const [takedownReason, setTakedownReason] = useState("");

    // Email Invitation State (especially for Private Events)
    const [inviteModalOpen, setInviteModalOpen] = useState(false);
    const [inviteEmails, setInviteEmails] = useState("");
    const [inviteMessage, setInviteMessage] = useState("");
    const [inviteLoading, setInviteLoading] = useState(false);
    const [inviteResults, setInviteResults] = useState(null);
    const [inviteError, setInviteError] = useState("");

    // Recurring Edition Creation State
    const [editionModalOpen, setEditionModalOpen] = useState(false);
    const [editionDate, setEditionDate] = useState("");
    const [editionStartTime, setEditionStartTime] = useState("10:00 AM");
    const [editionLabel, setEditionLabel] = useState("");
    const [editionSubmitting, setEditionSubmitting] = useState(false);
    const [editionError, setEditionError] = useState("");

    const eventOrganizerId = event?.organizer?._id || event?.organizer;
    const isEventOwner = Boolean(
        user?._id && eventOrganizerId && String(user._id) === String(eventOrganizerId)
    );
    const canInvitePrivateGuests = isEventOwner || canModerateReviews;
    const canCreateNextEdition =
        (isEventOwner || hasPermission(user, "events_manage")) &&
        hasPermission(user, "events_create");

    const hasCoordinates =
        physicalLocation?.coordinates?.lat &&
        physicalLocation?.coordinates?.lng;

    const mapQuery = hasCoordinates
        ? `${physicalLocation.coordinates.lat},${physicalLocation.coordinates.lng}`
        : null;

    const handleFacebookShare = () => {
        const url = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
        window.open(url, "_blank", "noopener,noreferrer");
    };

    const handleTwitterShare = () => {
        const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
            shareText
        )}&url=${encodeURIComponent(shareUrl)}`;
        window.open(url, "_blank", "noopener,noreferrer");
    };

    const handleShareLink = async () => {
        try {
            if (navigator.share) {
                await navigator.share({
                    title: event.title,
                    url: shareUrl,
                });
                return;
            }
        } catch (err) {
            if (err?.name === "AbortError") return;
        }
        await handleCopyLink();
    };

    const handleCopyLink = async () => {
        try {
            await navigator.clipboard.writeText(shareUrl);
            setToast("Event link copied to clipboard");
        } catch {
            const textarea = document.createElement("textarea");
            textarea.value = shareUrl;
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand("copy");
            document.body.removeChild(textarea);
            setToast("Event link copied");
        }

        // Auto dismiss
        setTimeout(() => setToast(null), 2500);
    };

    // Derive ticket from selectedTicketName or default to first ticket
    const ticket = selectedTicketName
        ? event?.tickets?.find((t) => t.name === selectedTicketName)
        : event?.tickets?.[0];

    const ticketRemaining = ticket
        ? Math.max(0, Number(ticket.quantity || 0) - Number(ticket.sold || 0))
        : 0;
    const isTicketSoldOut = Boolean(ticket && ticketRemaining <= 0);
    const isFreeSelectedTicket = Boolean(ticket && Number(ticket.price || 0) === 0);

    const formattedTotalPrice = formatMoney({
        amount: (ticket?.price || 0) * qty,
        fromCurrency: ticket?.originalCurrency || eventCurrency,
        toCurrency: currency,
        locale: language,
        lockedRates,
        showOriginal: (ticket?.originalCurrency || eventCurrency) !== currency,
    });

    const visibleReviews = (event?.reviews || []).filter((r) => !r.isTakenDown);
    const verifiedReviewsCount = visibleReviews.filter((r) => r.booking).length;
    const computedRating = visibleReviews.length > 0
        ? Number(
              event?.rating ||
                  visibleReviews.reduce((acc, r) => acc + Number(r.rating || 0), 0) / visibleReviews.length
          )
        : Number(event?.rating || 0);
    const ratingBreakdown = [5, 4, 3, 2, 1].map((star) => {
        const count = visibleReviews.filter((r) => Math.round(Number(r.rating || 0)) === star).length;
        const pct = visibleReviews.length > 0 ? Math.round((count / visibleReviews.length) * 100) : 0;
        return { star, count, pct };
    });

    const openReviewsAndScroll = () => {
        setActiveTab("reviews");
        setTimeout(() => {
            reviewsSectionRef.current?.scrollIntoView({ behavior: getScrollBehavior("smooth"), block: "start" });
        }, 60);
    };

    const scrollToMobileBooking = () => {
        mobileBookingRef.current?.scrollIntoView({ behavior: getScrollBehavior("smooth"), block: "center" });
    };

    // Waitlist State (for sold-out tickets when event.allowWaitList is enabled)
    const [waitlistData, setWaitlistData] = useState(null);
    const [waitlistSubmitting, setWaitlistSubmitting] = useState(false);

    useEffect(() => {
        if (!event?._id) return;
        let active = true;
        axios
            .get(`/events/${event._id}/waitlist/status`)
            .then((res) => {
                if (active) setWaitlistData(res.data?.data || null);
            })
            .catch(() => {
                if (active) setWaitlistData(null);
            });
        return () => {
            active = false;
        };
    }, [event?._id, user?._id]);

    const currentWaitlistEntry = waitlistData?.myEntries?.find(
        (e) => e.ticketName === ticket?.name
    );
    const currentTicketWaitlistCount = ticket?.name
        ? waitlistData?.countsByTicket?.[ticket.name] || 0
        : 0;

    const handleJoinWaitlist = async () => {
        if (!event?._id || !ticket?.name) return;
        setWaitlistSubmitting(true);
        try {
            const res = await axios.post(`/events/${event._id}/waitlist`, {
                ticketName: ticket.name,
                quantity: Math.max(1, qty),
            });
            setToast(res.data?.message || "Added to event waitlist!");
            const statusRes = await axios.get(`/events/${event._id}/waitlist/status`);
            setWaitlistData(statusRes.data?.data || null);
        } catch (err) {
            setToast(err?.response?.data?.message || "Could not join waitlist");
        } finally {
            setWaitlistSubmitting(false);
            setTimeout(() => setToast(null), 3500);
        }
    };

    const handleLeaveWaitlist = async () => {
        if (!event?._id || !ticket?.name) return;
        setWaitlistSubmitting(true);
        try {
            await axios.delete(`/events/${event._id}/waitlist`, {
                data: { ticketName: ticket.name },
            });
            setToast(`Left waitlist for ${ticket.name}`);
            const statusRes = await axios.get(`/events/${event._id}/waitlist/status`);
            setWaitlistData(statusRes.data?.data || null);
        } catch (err) {
            setToast(err?.response?.data?.message || "Could not leave waitlist");
        } finally {
            setWaitlistSubmitting(false);
            setTimeout(() => setToast(null), 3500);
        }
    };

    const handleBookNow = () => {
        if (!event || !ticket) {
            console.warn("Booking blocked: missing event or ticket");
            return;
        }
        if (isEventOwner) {
            setToast("Organizers cannot book tickets for their own events.");
            setTimeout(() => setToast(null), 3500);
            return;
        }
        if (isTicketSoldOut) {
            setToast("This ticket tier is currently sold out.");
            return;
        }
        navigate(`/booking/${event._id}`, {
            state: { event, ticket, quantity: Math.min(qty, Math.max(1, ticketRemaining)) },
        });
    };

    // Fetch review eligibility when event / user changes
    useEffect(() => {
        if (!event?._id) return;
        let active = true;
        axios
            .get(`/events/${event._id}/reviews/eligibility`)
            .then((res) => {
                if (active) setReviewEligibility(res.data?.data || null);
            })
            .catch(() => {
                if (active) setReviewEligibility(null);
            });
        return () => {
            active = false;
        };
    }, [event?._id, user?._id]);

    const handleReviewImageChange = async (filesOrEvent) => {
        const files = Array.isArray(filesOrEvent)
            ? filesOrEvent
            : Array.from(filesOrEvent?.target?.files || []);
        if (filesOrEvent?.target) {
            filesOrEvent.target.value = "";
        }
        if (files.length === 0) return;
        const remainingSlots = Math.max(0, 4 - reviewImages.length);
        if (remainingSlots === 0) {
            setReviewFeedback("Maximum 4 images allowed per review.");
            return;
        }
        setReviewUploading(true);
        setReviewFeedback("");
        try {
            const uploaded = [];
            for (const file of files.slice(0, remainingSlots)) {
                const res = await dispatch(uploadImage({ file, folder: "reviews" })).unwrap();
                if (res?.url) {
                    uploaded.push({
                        url: res.url,
                        publicId: res.publicId || "",
                        alt: file.name || "Review photo",
                    });
                }
            }
            if (uploaded.length > 0) {
                setReviewImages((prev) => [...prev, ...uploaded]);
            }
        } catch (err) {
            setReviewFeedback(typeof err === "string" ? err : "Failed to upload review image.");
        } finally {
            setReviewUploading(false);
        }
    };

    const handleReviewSubmit = async (e) => {
        e.preventDefault();
        if (!event?._id) return;
        setReviewFeedback("");
        setReviewSubmitting(true);
        try {
            await dispatch(
                submitEventReview({
                    eventId: event._id,
                    rating: reviewRating,
                    comment: reviewComment,
                    images: reviewImages,
                })
            ).unwrap();
            setReviewComment("");
            setReviewRating(5);
            setReviewImages([]);
            setReviewEligibility((prev) =>
                prev
                    ? {
                          ...prev,
                          eligible: false,
                          alreadyReviewed: true,
                          reason: "You have already submitted a review for this event.",
                      }
                    : prev
            );
            setToast("Thank you! Your review has been published.");
            setTimeout(() => setToast(null), 3000);
        } catch (err) {
            setReviewFeedback(typeof err === "string" ? err : "Failed to submit review.");
        } finally {
            setReviewSubmitting(false);
        }
    };

    const handleReviewModeration = async (reviewId, action) => {
        if (!event?._id || !reviewId) return;
        try {
            await dispatch(
                moderateEventReview({
                    eventId: event._id,
                    reviewId,
                    action,
                    reason:
                        action === "takedown"
                            ? takedownReason.trim() || "Removed by administrator for policy violation."
                            : "",
                })
            ).unwrap();
            setTakedownTargetId(null);
            setTakedownReason("");
            setToast(action === "restore" ? "Review restored." : "Review taken down.");
            setTimeout(() => setToast(null), 2500);
        } catch (err) {
            setToast(typeof err === "string" ? err : "Moderation action failed");
        }
    };

    const handleSendInvitations = async (e) => {
        e.preventDefault();
        if (!event?._id) return;
        setInviteError("");
        setInviteResults(null);
        setInviteLoading(true);
        try {
            const data = await dispatch(
                inviteEventGuests({
                    eventId: event._id,
                    emails: inviteEmails,
                    message: inviteMessage,
                })
            ).unwrap();
            setInviteResults(data?.results || []);
            setInviteEmails("");
            setInviteMessage("");
            setToast(`Processed ${data?.totalInvited || 0} email invitation(s).`);
            setTimeout(() => setToast(null), 3000);
        } catch (err) {
            setInviteError(typeof err === "string" ? err : "Failed to send invitations");
        } finally {
            setInviteLoading(false);
        }
    };

    const formatOrdinalEdition = (num) => {
        const n = Number(num) || 1;
        const mod100 = n % 100;
        if (mod100 >= 11 && mod100 <= 13) return `${n}th Edition`;
        switch (n % 10) {
            case 1:
                return `${n}st Edition`;
            case 2:
                return `${n}nd Edition`;
            case 3:
                return `${n}rd Edition`;
            default:
                return `${n}th Edition`;
        }
    };

    const getDefaultNextEditionDate = (sourceDate) => {
        const todayStr = new Date().toISOString().split("T")[0];
        if (!sourceDate) return todayStr;
        const parsed = new Date(sourceDate);
        if (Number.isNaN(parsed.getTime())) return todayStr;
        parsed.setDate(parsed.getDate() + 7);
        const candidateStr = parsed.toISOString().split("T")[0];
        return candidateStr >= todayStr ? candidateStr : todayStr;
    };

    const handleCreateNextEdition = async (e) => {
        e.preventDefault();
        if (!event?._id || !editionDate) {
            setEditionError("Please select a date for the next edition.");
            return;
        }
        setEditionError("");
        setEditionSubmitting(true);
        try {
            const created = await dispatch(
                createEventEdition({
                    eventId: event._id,
                    payload: {
                        date: editionDate,
                        startTime: editionStartTime || event.startTime,
                        ...(editionLabel.trim() ? { editionLabel: editionLabel.trim() } : {}),
                    },
                })
            ).unwrap();
            setEditionModalOpen(false);
            setEditionDate("");
            setEditionLabel("");
            setToast("New edition created and sent for admin approval.");
            setTimeout(() => setToast(null), 3500);
            if (created?._id) {
                navigate(buildEventDetailUrl(created));
            } else {
                dispatch(fetchEventById(eventId));
            }
        } catch (err) {
            setEditionError(typeof err === "string" ? err : "Failed to create next edition.");
        } finally {
            setEditionSubmitting(false);
        }
    };

    useEffect(() => {
        if (error === "Event not found") {
            setTimeout(() => {
                navigate("/");
            }, 7000);
        }
    }, [error, navigate]);

    // Fetch event details on mount
    useEffect(() => {
        dispatch(fetchEventById(eventId));

        return () => {
            dispatch(clearSelectedEvent());
        };
    }, [dispatch, eventId]);

    useEffect(() => {
        if (!viewerImage) {
            document.body.style.overflow = "";
            return;
        }

        document.body.style.overflow = "hidden";
        const handleKeyDown = (e) => {
            if (e.key === "Escape") {
                setViewerImage(null);
            }
        };
        window.addEventListener("keydown", handleKeyDown);

        return () => {
            document.body.style.overflow = "";
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [viewerImage]);

    if (loading) {
        return (
            <div className="flex-1 flex items-center justify-center py-24 text-gray-600 dark:text-gray-300">
                Loading event details...
            </div>
        );
    }

    if (error || !event) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center py-24 text-center px-4">
                <h1 className="text-3xl font-bold text-gray-800 dark:text-gray-100 mb-4">404 – Event Not Available</h1>
                <p className="text-gray-600 dark:text-gray-400 mb-6">
                    This event may have been removed or is no longer accessible.
                </p>
                <Link
                    to="/"
                    className="inline-block bg-purple-600 hover:bg-purple-700 text-white px-6 py-3 rounded-lg"
                >
                    Go to Home
                </Link>
            </div>
        );
    }

    const renderBookingControls = ({ isMobile = false } = {}) => {
        const ticketSelectId = `ticket-type-${isMobile ? "mobile" : "desktop"}`;
        return (
        <>
            {isMobile ? (
                <div className="flex items-center justify-between gap-2 mb-4">
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Book Tickets</h3>
                    <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                        {isTicketSoldOut ? "Sold Out" : `${ticketRemaining} left`}
                    </span>
                </div>
            ) : (
                <>
                    <div className="text-xl font-bold mb-1">{schedule.dateStr} at {schedule.timeStr}</div>
                    <div className="text-xs text-purple-600 dark:text-purple-400 font-medium mb-1">Viewer Timezone: {timezone}</div>
                    {event.timezone && event.timezone !== timezone && (
                        <div className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                            Event Local: {schedule.fullDisplay}
                        </div>
                    )}
                    <div className="text-gray-600 dark:text-gray-300 text-sm mb-4 wrap-break-word">
                        {displayLocationName}
                    </div>
                </>
            )}

            <div className="mb-4">
                <label
                    htmlFor={ticketSelectId}
                    className="block text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wide mb-1.5"
                >
                    Ticket Type
                </label>
                <Dropdown
                    id={ticketSelectId}
                    value={ticket?.name || ""}
                    onChange={(val) => setSelectedTicketName(val)}
                    options={(event.tickets || []).map((t) => ({
                        label: `${t.name} – ${formatMoney({ amount: t.price, fromCurrency: t.originalCurrency || eventCurrency, toCurrency: currency, locale: language, lockedRates })}`,
                        value: t.name,
                    }))}
                    width="w-full"
                    variant="ticket"
                />
            </div>

            <div className={`flex items-center ${isMobile ? "justify-center space-x-4" : "justify-between"} mb-4`}>
                {!isMobile && (
                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wide">
                        Quantity
                    </span>
                )}
                <div className="flex items-center space-x-3">
                    <button
                        type="button"
                        aria-label="Decrease ticket quantity"
                        onClick={() => setQty(Math.max(1, qty - 1))}
                        className="w-9 h-9 border border-gray-300 dark:border-gray-600 rounded-full flex items-center justify-center cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 transition-colors"
                    >
                        <MinusIcon size={16} />
                    </button>
                    <span className="text-lg font-semibold w-6 text-center text-gray-900 dark:text-gray-100">{qty}</span>
                    <button
                        type="button"
                        aria-label="Increase ticket quantity"
                        onClick={() => setQty(isTicketSoldOut ? qty + 1 : Math.min(Math.max(1, ticketRemaining), qty + 1))}
                        className="w-9 h-9 border border-gray-300 dark:border-gray-600 rounded-full flex items-center justify-center cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 transition-colors"
                    >
                        <AddIcon size={16} />
                    </button>
                </div>
            </div>

            <div className="flex justify-between items-baseline font-bold mb-1 pt-3 border-t border-gray-100 dark:border-gray-700">
                <span className="text-gray-900 dark:text-gray-100">Total</span>
                <span className="text-lg text-purple-600 dark:text-purple-400">
                    {formattedTotalPrice}
                </span>
            </div>
            <div className="text-[11px] text-gray-500 dark:text-gray-400 mb-4 flex items-center justify-between">
                <span>Base Currency: {ticket?.originalCurrency || eventCurrency}</span>
                <span>
                    {isTicketSoldOut
                        ? "Sold Out"
                        : `${ticketRemaining} left • ${event?.currencyRateMode === "fixed" ? "Fixed Rate" : "Live Rate"}`}
                </span>
            </div>

            {user ? (
                isEventOwner ? (
                    <div className="w-full p-3.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/70 text-center space-y-2">
                        <p className="text-xs font-medium text-purple-900 dark:text-purple-200 leading-relaxed">
                            Organizers cannot book tickets for their own events.
                        </p>
                        <Link
                            to="/events/myEvents"
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 text-xs font-semibold text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/40 transition-colors"
                        >
                            Manage Events &rarr;
                        </Link>
                    </div>
                ) : isTicketSoldOut ? (
                    event?.allowWaitList ? (
                        currentWaitlistEntry ? (
                            <div className="space-y-2">
                                <div className="w-full py-2.5 px-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs text-center font-semibold">
                                    {currentWaitlistEntry.status === "notified"
                                        ? "Waitlist Spot Opened! Check notifications."
                                        : `On Waitlist • Queue #${currentWaitlistEntry.position}`}
                                </div>
                                <button
                                    type="button"
                                    disabled={waitlistSubmitting}
                                    onClick={handleLeaveWaitlist}
                                    className="w-full py-2.5 px-4 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 text-xs font-medium hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer disabled:opacity-50"
                                >
                                    {waitlistSubmitting ? "Updating..." : "Leave Waitlist"}
                                </button>
                            </div>
                        ) : canBookTickets ? (
                            <button
                                type="button"
                                disabled={waitlistSubmitting}
                                onClick={handleJoinWaitlist}
                                className="w-full bg-amber-600 hover:bg-amber-700 text-white py-3.5 rounded-lg font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                            >
                                {waitlistSubmitting
                                    ? "Joining Waitlist..."
                                    : `Join Waitlist (${currentTicketWaitlistCount} waiting)`}
                            </button>
                        ) : (
                            <div className="w-full py-3 px-4 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 text-xs text-center font-medium">
                                Sold Out — Waitlist disabled for your permissions.
                            </div>
                        )
                    ) : (
                        <button
                            type="button"
                            disabled
                            className="w-full bg-gray-300 dark:bg-gray-700 text-gray-600 dark:text-gray-300 py-3.5 rounded-lg font-medium cursor-not-allowed"
                        >
                            Sold Out
                        </button>
                    )
                ) : canBookTickets ? (
                    <button
                        type="button"
                        disabled={!ticket}
                        onClick={handleBookNow}
                        className="w-full bg-linear-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white py-3.5 rounded-lg font-semibold cursor-pointer shadow-sm hover:shadow-md transition-all disabled:opacity-50"
                    >
                        {isFreeSelectedTicket ? "Get Free Ticket" : "Book Now"}
                    </button>
                ) : (
                    <div className="w-full py-3 px-4 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 text-xs text-center font-medium">
                        Ticket booking is disabled for your account permissions.
                    </div>
                )
            ) : (
                <Link
                    to="/auth/signin"
                    className="block w-full text-center bg-linear-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white py-3.5 rounded-lg font-semibold transition-all"
                >
                    Sign in to Book
                </Link>
            )}
        </>
        );
    };

    return (
        <div className="flex-1 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 transition-colors pb-24 lg:pb-0">
            {/* HERO */}
            <section className="relative h-64 sm:h-72 lg:h-96">
                <div
                    className="absolute inset-0 bg-cover bg-center pointer-events-none bg-gray-900"
                    style={
                        event.images?.cover?.url
                            ? { backgroundImage: `url(${event.images.cover.url})` }
                            : undefined
                    }
                />
                <div className="absolute inset-0 bg-linear-to-t from-black/65 via-black/20 to-black/30 pointer-events-none" />

                <div className="absolute top-4 sm:top-6 inset-x-4 lg:inset-x-6 z-10 max-w-7xl mx-auto">
                    <nav className="flex items-center space-x-2 text-white/85 text-xs sm:text-sm min-w-0">
                        <Link to="/" className="shrink-0 hover:text-white transition-colors">Home</Link>
                        <BreadcrumbArrowIcon className="shrink-0" />
                        <Link to="/events" className="shrink-0 hover:text-white transition-colors">Events</Link>
                        <BreadcrumbArrowIcon className="shrink-0" />
                        <span className="truncate font-medium text-white">{event.title}</span>
                    </nav>
                </div>
            </section>

            {/* MAIN CONTENT */}
            <section className="py-8 sm:py-12 lg:py-14">
                <div className="max-w-7xl mx-auto px-4 lg:px-6 grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-12">
                    {/* LEFT */}
                    <div className="lg:col-span-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-3">
                            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                {event.editionLabel || "1st Edition"}
                            </span>
                            {event.eventType === "private" && (
                                <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                    Private Event • Invite Only
                                </span>
                            )}
                            {canCreateNextEdition && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const nextNum = (event.editions?.length || event.editionNumber || 1) + 1;
                                        setEditionError("");
                                        setEditionLabel(formatOrdinalEdition(nextNum));
                                        setEditionDate(getDefaultNextEditionDate(event.date));
                                        setEditionStartTime(event.startTime || "10:00 AM");
                                        setEditionModalOpen(true);
                                    }}
                                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition cursor-pointer"
                                >
                                    <AddIcon size={13} />
                                    Create Next Edition
                                </button>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                            <h1 className="text-3xl lg:text-4xl font-bold wrap-break-word text-gray-900 dark:text-gray-100">
                                {translatedContent?.title || event.title}
                            </h1>
                            <div className="flex items-center gap-2">
                                {language !== "en" && (
                                    <button
                                        type="button"
                                        onClick={handleTranslateEvent}
                                        disabled={translating}
                                        className="px-3 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 text-xs font-semibold text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-950/40 cursor-pointer"
                                    >
                                        {translating ? "Translating..." : translatedContent ? "Show Original" : "Translate"}
                                    </button>
                                )}
                                {user && !user.isScannerAccount && (
                                    <Tooltip content={isSaved ? "Remove from Saved Events" : "Save Event"} placement="top">
                                        <button
                                            type="button"
                                            aria-pressed={isSaved}
                                            onClick={() => dispatch(toggleSavedEvent(event._id))}
                                            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all duration-150 active:scale-95 ${
                                                isSaved
                                                    ? "border-purple-600 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300"
                                                    : "border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:border-purple-400"
                                            }`}
                                        >
                                            {isSaved ? <BookmarkFillIcon size={15} /> : <BookmarkIcon size={15} />}
                                            {isSaved ? "Saved" : "Save"}
                                        </button>
                                    </Tooltip>
                                )}
                            </div>
                        </div>

                        {/* RECURRING EDITIONS SWITCHER */}
                        {Array.isArray(event.editions) && event.editions.length > 1 && (
                            <div className="mb-6 p-3.5 rounded-xl bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700">
                                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
                                    Event Series Editions ({event.editions.length})
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {event.editions.map((ed) => {
                                        const isCurrent = String(ed._id) === String(event._id);
                                        return (
                                            <button
                                                key={ed._id}
                                                type="button"
                                                onClick={() => navigate(buildEventDetailUrl(ed))}
                                                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                                                    isCurrent
                                                        ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                                                        : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700 hover:border-purple-400"
                                                }`}
                                            >
                                                <span>{ed.editionLabel || `Edition ${ed.editionNumber || 1}`}</span>
                                                {ed.date && (
                                                    <span className="ml-1.5 opacity-80">
                                                        • {formatDate(ed.date)}
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* EVENT META */}
                        <div className="flex flex-wrap items-center gap-4 text-gray-600 dark:text-gray-300 mb-6">
                            <span className="flex justify-center items-center gap-1">
                                <CalendarOutlineIcon /> {schedule.dateStr}
                            </span>
                            <span className="flex justify-center items-center gap-1">
                                <TimeIcon /> {schedule.timeStr} <span className="text-xs text-purple-600 dark:text-purple-400 font-medium">({timezone})</span>
                            </span>
                            {event.timezone && event.timezone !== timezone && (
                                <span className="text-xs bg-purple-50 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 px-2.5 py-1 rounded-full font-medium">
                                    Event Local: {schedule.fullDisplay}
                                </span>
                            )}
                            <span className="flex items-center gap-1">
                                <LocationIcon className="shrink-0" />
                                <span className="break-all min-w-0">{displayLocationName}</span>
                            </span>
                            {visibleReviews.length > 0 && (
                                <button
                                    type="button"
                                    onClick={openReviewsAndScroll}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors cursor-pointer"
                                >
                                    <StarIcon size={13} className="text-amber-500" />
                                    <span>{computedRating.toFixed(1)}</span>
                                    <span className="text-amber-700/80 dark:text-amber-300/80 font-normal">
                                        ({visibleReviews.length} {visibleReviews.length === 1 ? "review" : "reviews"})
                                    </span>
                                </button>
                            )}
                        </div>

                        {/* POST-EVENT ATTENDEE REVIEW PROMPT */}
                        {user && reviewEligibility?.eligible && activeTab !== "reviews" && (
                            <div className="mb-6 p-4 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-purple-950 dark:text-purple-100">
                                        Attended this event? Share your verified review
                                    </p>
                                    <p className="text-xs text-purple-700 dark:text-purple-300 mt-0.5">
                                        Rate the event and help future attendees know what to expect.
                                    </p>
                                </div>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={openReviewsAndScroll}
                                    className="shrink-0"
                                >
                                    Write a Review
                                </Button>
                            </div>
                        )}

                        {/* TABS */}
                        <div className="border-b border-gray-200 dark:border-gray-700 mb-8">
                            <nav className="flex space-x-6 overflow-x-auto">
                                {["about", "gallery", "schedule", "location", "reviews"].map((tab) => (
                                    <button
                                        key={tab}
                                        onClick={() => setActiveTab(tab)}
                                        className={`py-4 border-b-2 whitespace-nowrap cursor-pointer transition-colors flex items-center gap-1.5 ${activeTab === tab
                                            ? "border-purple-500 text-purple-600 dark:text-purple-400 font-semibold"
                                            : "border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                                            }`}
                                    >
                                        <span>{tab.toUpperCase()}</span>
                                        {tab === "reviews" && visibleReviews.length > 0 && (
                                            <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-semibold">
                                                {visibleReviews.length}
                                            </span>
                                        )}
                                    </button>
                                ))}
                            </nav>
                        </div>

                        {/* TAB CONTENT */}
                        {activeTab === "about" && (() => {
                            const fullDescription = String(translatedContent?.description || event.description || "").trim();
                            const descriptionParagraphs = fullDescription.split("\n").filter(Boolean);
                            const isLongDescription = fullDescription.length > 260 || descriptionParagraphs.length > 2;

                            return (
                                <>
                                    <div className={isLongDescription && !isDescriptionExpanded ? "line-clamp-4 overflow-hidden" : ""}>
                                        {descriptionParagraphs.map((p, i) => (
                                            <p key={i} className="text-gray-600 dark:text-gray-300 mb-4 wrap-break-word">{p}</p>
                                        ))}
                                    </div>
                                    {isLongDescription && (
                                        <button
                                            type="button"
                                            aria-expanded={isDescriptionExpanded}
                                            onClick={() =>
                                                setExpandedDescriptionEventId((prev) =>
                                                    prev === event?._id ? null : event?._id || null
                                                )
                                            }
                                            className="text-sm font-semibold text-purple-600 dark:text-purple-400 hover:underline mb-4 inline-flex items-center gap-1 cursor-pointer"
                                        >
                                            {isDescriptionExpanded ? "Show less" : "Show more"}
                                        </button>
                                    )}
                                    <h3 className="text-xl font-semibold mt-6 mb-4 text-gray-900 dark:text-gray-100">Highlights</h3>
                                    <ul className="space-y-3">
                                        {event.highlights?.map((h, i) => (
                                            <li key={i} className="flex items-center text-gray-700 dark:text-gray-300">
                                                <SuccessIcon className="text-green-500 mr-3 shrink-0" />
                                                <span className="break-all">
                                                    {h}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                </>
                            );
                        })()}

                        {activeTab === "gallery" && (
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                                {event.images?.gallery?.length > 0 ? (
                                    event.images.gallery.map((img, i) => (
                                        <button
                                            key={i}
                                            type="button"
                                            onClick={() => setViewerImage(img)}
                                            aria-label={`View gallery image ${i + 1}`}
                                            className="rounded-lg overflow-hidden cursor-pointer hover:opacity-90 transition-opacity focus:outline-none focus:ring-2 focus:ring-purple-500"
                                        >
                                            <img
                                                src={img.url}
                                                alt={img.alt || `Gallery ${i + 1}`}
                                                className="object-cover w-full h-48"
                                            />
                                        </button>
                                    ))
                                ) : (
                                    <p className="text-gray-500 dark:text-gray-400">No gallery images available.</p>
                                )}
                            </div>
                        )}

                        <Modal
                            isOpen={Boolean(viewerImage)}
                            onClose={() => setViewerImage(null)}
                            title={viewerImage?.alt || "Image preview"}
                            maxWidth="max-w-4xl"
                            bodyClassName="flex items-center justify-center p-3 sm:p-4 bg-black/90"
                        >
                            {viewerImage && (
                                <img
                                    src={viewerImage.url}
                                    alt={viewerImage.alt || "Event image preview"}
                                    className="max-h-[calc(100dvh-10rem)] max-w-full w-auto rounded-lg object-contain mx-auto"
                                />
                            )}
                        </Modal>

                        {activeTab === "schedule" && (
                            <div className="space-y-4">
                                {event.schedule?.map((item, i) => (
                                    <div key={i} className="flex justify-between border-b border-gray-200 dark:border-gray-700 pb-3">
                                        <span className="font-medium text-gray-900 dark:text-gray-100">{item.time}</span>
                                        <span className="text-gray-600 dark:text-gray-300">{item.title}</span>
                                    </div>
                                ))}
                            </div>
                        )}

                        {activeTab === "location" && (
                            <div className="space-y-6">

                                {/* PHYSICAL LOCATION */}
                                {(locationMode === "physical" || locationMode === "hybrid") && physicalLocation && (
                                    <div className="space-y-3">
                                        <h3 className="text-lg font-semibold wrap-break-word text-gray-900 dark:text-gray-100">{physicalLocation.name}</h3>
                                        <p className="text-gray-600 dark:text-gray-300 wrap-break-word">{physicalLocation.address}</p>
                                        <p className="text-gray-500 dark:text-gray-400 text-sm wrap-break-word">
                                            {[physicalLocation.city, physicalLocation.state, physicalLocation.country]
                                                .filter(Boolean)
                                                .join(", ")}
                                        </p>

                                        {physicalLocation.parking && (
                                            <p className="text-gray-600 dark:text-gray-300 wrap-break-word">
                                                Parking: {physicalLocation.parking}
                                            </p>
                                        )}

                                        {physicalLocation.entryNotes && (
                                            <p className="text-gray-600 dark:text-gray-300 wrap-break-word">
                                                Entry: {physicalLocation.entryNotes}
                                            </p>
                                        )}

                                        {hasCoordinates && (
                                            <div className="mt-4 rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700">
                                                <iframe
                                                    title="map"
                                                    className="w-full h-64"
                                                    src={`https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&output=embed`}
                                                    loading="lazy"
                                                />
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* ONLINE LOCATION */}
                                {(locationMode === "online" || locationMode === "hybrid") && onlineLocation && (
                                    <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 bg-gray-50 dark:bg-gray-800/60">
                                        <h3 className="text-lg font-semibold mb-2 text-gray-900 dark:text-gray-100">Online Event</h3>

                                        {onlineLocation.platform && (
                                            <p className="text-gray-600 dark:text-gray-300 wrap-break-word">
                                                Platform: {onlineLocation.platform}
                                            </p>
                                        )}

                                        {onlineLocation.accessNotes && (
                                            <p className="text-gray-600 dark:text-gray-300 mt-1 wrap-break-word">
                                                Access Notes: {onlineLocation.accessNotes}
                                            </p>
                                        )}

                                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-3">
                                            Access details will be shared after booking.
                                        </p>
                                    </div>
                                )}

                            </div>
                        )}

                        {activeTab === "reviews" && (
                            <div ref={reviewsSectionRef} className="space-y-6">
                                {/* Overall Rating Header */}
                                <div className="p-5 rounded-xl bg-gray-50 dark:bg-gray-800/70 border border-gray-200 dark:border-gray-700">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
                                        <div>
                                            <div className="flex items-baseline gap-2.5">
                                                <span className="text-3xl font-bold text-gray-900 dark:text-gray-100">
                                                    {computedRating.toFixed(1)}
                                                </span>
                                                <div className="flex items-center gap-0.5" aria-label={`Rated ${computedRating.toFixed(1)} out of 5`}>
                                                    {[1, 2, 3, 4, 5].map((star) => (
                                                        <StarIcon
                                                            key={star}
                                                            size={16}
                                                            className={
                                                                star <= Math.round(computedRating)
                                                                    ? "text-amber-400"
                                                                    : "text-gray-300 dark:text-gray-600"
                                                            }
                                                        />
                                                    ))}
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2 mt-1.5">
                                                <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                                                    {visibleReviews.length} {visibleReviews.length === 1 ? "review" : "reviews"}
                                                </span>
                                                {verifiedReviewsCount > 0 && (
                                                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
                                                        {verifiedReviewsCount} verified attendee{verifiedReviewsCount === 1 ? "" : "s"}
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5">
                                                Reviews are verified against confirmed attendee ticket purchases.
                                            </p>
                                        </div>

                                        {visibleReviews.length > 0 && (
                                            <div className="space-y-1.5">
                                                {ratingBreakdown.map(({ star, count, pct }) => (
                                                    <div key={star} className="flex items-center gap-2 text-xs">
                                                        <span className="w-7 text-gray-600 dark:text-gray-300 font-medium shrink-0">
                                                            {star}★
                                                        </span>
                                                        <div className="flex-1 h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                                                            <div
                                                                className="h-full rounded-full bg-amber-400 transition-all"
                                                                style={{ width: `${pct}%` }}
                                                            />
                                                        </div>
                                                        <span className="w-6 text-right text-gray-500 dark:text-gray-400 shrink-0">
                                                            {count}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Submit Review Card */}
                                {user ? (
                                    reviewEligibility?.eligible ? (
                                        <Form
                                            onSubmit={handleReviewSubmit}
                                            className="p-5 rounded-xl bg-white dark:bg-gray-800 border border-purple-200 dark:border-purple-800/60 shadow-xs space-y-4"
                                        >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                                    Share Your Experience
                                                </h3>
                                                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
                                                    Verified Ticket Holder
                                                </span>
                                            </div>

                                            <div>
                                                <label
                                                    htmlFor="review-rating-group"
                                                    className="block text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400 mb-1.5"
                                                >
                                                    Your Rating
                                                </label>
                                                <div
                                                    id="review-rating-group"
                                                    role="group"
                                                    aria-label="Your Rating"
                                                    className="flex items-center gap-1.5"
                                                    onMouseLeave={() => setHoverRating(0)}
                                                >
                                                    {[1, 2, 3, 4, 5].map((star) => {
                                                        const activeStar = hoverRating || reviewRating;
                                                        return (
                                                            <button
                                                                key={star}
                                                                type="button"
                                                                aria-label={`Rate ${star} stars`}
                                                                onMouseEnter={() => setHoverRating(star)}
                                                                onClick={() => setReviewRating(star)}
                                                                className={`text-2xl transition cursor-pointer ${
                                                                    star <= activeStar
                                                                        ? "text-amber-400 scale-105"
                                                                        : "text-gray-300 dark:text-gray-600"
                                                                }`}
                                                            >
                                                                ★
                                                            </button>
                                                        );
                                                    })}
                                                    <span className="ml-2 text-xs font-medium text-gray-600 dark:text-gray-300">
                                                        {reviewRating} / 5 • {["Poor", "Fair", "Good", "Very Good", "Excellent"][reviewRating - 1]}
                                                    </span>
                                                </div>
                                            </div>

                                            <Textarea
                                                label="Review Comment"
                                                required
                                                rows={3}
                                                value={reviewComment}
                                                onChange={(val) => setReviewComment(val)}
                                                placeholder="What did you enjoy about this event? Mention organization, speakers, venue, or value..."
                                            />

                                            {/* Review Photo Uploader */}
                                            <div>
                                                <FileUpload
                                                    id="review-photo-upload"
                                                    label="Attach Event Photos (Optional, up to 4)"
                                                    accept="image/*"
                                                    multiple
                                                    maxFiles={4}
                                                    showPreviews={false}
                                                    icon={ImageIcon}
                                                    disabled={reviewUploading || reviewImages.length >= 4}
                                                    buttonLabel={reviewUploading ? "Uploading..." : "Add Photos"}
                                                    placeholder="Select up to 4 event photos"
                                                    onChange={(files) => handleReviewImageChange(files)}
                                                />

                                                {reviewImages.length > 0 && (
                                                    <div className="flex flex-wrap gap-2 mt-2">
                                                        {reviewImages.map((img, idx) => (
                                                            <div
                                                                key={`${img.url}-${idx}`}
                                                                className="relative w-20 h-20 rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700"
                                                            >
                                                                <img
                                                                    src={resolveMediaUrl(img.url)}
                                                                    alt={img.alt || "Review upload"}
                                                                    className="w-full h-full object-cover"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    aria-label="Remove review image"
                                                                    onClick={() =>
                                                                        setReviewImages((prev) =>
                                                                            prev.filter((_, i) => i !== idx)
                                                                        )
                                                                    }
                                                                    className="absolute top-1 right-1 bg-black/70 text-white rounded-full p-0.5 hover:bg-red-600 cursor-pointer"
                                                                >
                                                                    <DeleteIcon size={12} />
                                                                </button>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>

                                            {reviewFeedback && (
                                                <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                                                    {reviewFeedback}
                                                </p>
                                            )}

                                            <div className="flex justify-end">
                                                <Button
                                                    type="submit"
                                                    loading={reviewSubmitting}
                                                    loadingText="Submitting..."
                                                    disabled={reviewUploading || reviewComment.trim().length < 3}
                                                >
                                                    Submit Review
                                                </Button>
                                            </div>
                                        </Form>
                                    ) : reviewEligibility?.alreadyReviewed ? (
                                        <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 font-medium flex items-center gap-2">
                                            <SuccessIcon size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                                            <span>{reviewEligibility?.reason || "You have already submitted a review for this event."}</span>
                                        </div>
                                    ) : (
                                        <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 text-xs text-gray-600 dark:text-gray-300">
                                            {reviewEligibility?.reason ||
                                                "Only verified attendees with a confirmed ticket purchase for this event can leave a review."}
                                        </div>
                                    )
                                ) : (
                                    <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 text-xs text-gray-600 dark:text-gray-300 flex items-center justify-between gap-3">
                                        <span>Purchased a ticket? Sign in to share your verified review and photos.</span>
                                        <Link
                                            to="/auth/signin"
                                            className="text-purple-600 dark:text-purple-400 font-semibold hover:underline shrink-0"
                                        >
                                            Sign In
                                        </Link>
                                    </div>
                                )}

                                {/* Reviews List */}
                                {event.reviews?.length > 0 ? (
                                    event.reviews.map((r, idx) => {
                                        const reviewKey = r._id || `legacy_${idx}`;
                                        return (
                                            <div
                                                key={reviewKey}
                                                className={`border rounded-xl p-4 transition ${
                                                    r.isTakenDown
                                                        ? "border-red-300 dark:border-red-800 bg-red-50/40 dark:bg-red-950/20"
                                                        : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/40"
                                                }`}
                                            >
                                                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                                                    <div className="flex items-center gap-2">
                                                        <h4 className="font-semibold wrap-break-word text-gray-900 dark:text-gray-100">
                                                            {r.name}
                                                        </h4>
                                                        {r.booking && (
                                                            <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
                                                                Verified Attendee
                                                            </span>
                                                        )}
                                                        {r.isTakenDown && (
                                                            <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300">
                                                                Taken Down
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        {r.createdAt && (
                                                            <span className="text-xs text-gray-400">
                                                                {formatDate(r.createdAt)}
                                                            </span>
                                                        )}
                                                        <span className="text-yellow-500">
                                                            {"★".repeat(r.rating || 5)}
                                                        </span>
                                                    </div>
                                                </div>

                                                <p className="text-gray-600 dark:text-gray-300 text-sm wrap-break-word">
                                                    {r.comment}
                                                </p>

                                                {Array.isArray(r.images) && r.images.length > 0 && (
                                                    <div className="flex flex-wrap gap-2 mt-3">
                                                        {r.images.map((img, i) => (
                                                            <button
                                                                key={`${img.url}-${i}`}
                                                                type="button"
                                                                aria-label={`View review image ${i + 1}`}
                                                                onClick={() =>
                                                                    setViewerImage({
                                                                        url: resolveMediaUrl(img.url),
                                                                        alt: img.alt || `Review image ${i + 1}`,
                                                                    })
                                                                }
                                                                className="w-20 h-20 rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 cursor-pointer hover:opacity-85 transition-opacity focus:outline-none focus:ring-2 focus:ring-purple-500"
                                                            >
                                                                <img
                                                                    src={resolveMediaUrl(img.url)}
                                                                    alt={img.alt || `Review image ${i + 1}`}
                                                                    className="w-full h-full object-cover"
                                                                />
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}

                                                {r.isTakenDown && r.takedownReason && (
                                                    <p className="mt-2 text-xs text-red-700 dark:text-red-300">
                                                        Moderation reason: {r.takedownReason}
                                                    </p>
                                                )}

                                                {canModerateReviews && (
                                                    <div className="mt-3 pt-2 border-t border-gray-100 dark:border-gray-700/60 flex flex-wrap items-center justify-end gap-2">
                                                        {r.isTakenDown ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleReviewModeration(reviewKey, "restore")}
                                                                className="text-xs font-semibold px-3 py-1 rounded-md border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                                                            >
                                                                Restore Review
                                                            </button>
                                                        ) : takedownTargetId === reviewKey ? (
                                                            <div className="flex flex-wrap items-center gap-2 w-full">
                                                                <Input
                                                                    size="sm"
                                                                    placeholder="Reason for taking down review..."
                                                                    value={takedownReason}
                                                                    onChange={setTakedownReason}
                                                                    className="flex-1 min-w-[200px]"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleReviewModeration(reviewKey, "takedown")}
                                                                    className="px-3 py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                                                                >
                                                                    Confirm Takedown
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setTakedownTargetId(null);
                                                                        setTakedownReason("");
                                                                    }}
                                                                    className="px-3 py-1.5 rounded-md border border-gray-300 dark:border-gray-600 text-xs font-medium cursor-pointer"
                                                                >
                                                                    Cancel
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => setTakedownTargetId(reviewKey)}
                                                                className="text-xs font-semibold px-3 py-1 rounded-md border border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                                                            >
                                                                Take Down Review
                                                            </button>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })
                                ) : (
                                    <div className="text-center py-12">
                                        <p className="text-gray-500 dark:text-gray-400">
                                            No reviews yet. Verified ticket holders can be the first to review!
                                        </p>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* ORGANIZER */}
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6 mt-12 shadow-xs">
                            <h3 className="text-xl font-semibold mb-4 text-gray-900 dark:text-gray-100">Meet the Organizer</h3>
                            <div className="flex items-center gap-4 mb-3">
                                {event.organizer ? (
                                    <Tooltip content="View organizer profile" variant="event" placement="top">
                                        <Link
                                            to={buildUserProfileUrl(event.organizer)}
                                            className="shrink-0 group"
                                            aria-label="View organizer profile"
                                        >
                                            {event.organizer.profile?.avatar ? (
                                                <img
                                                    src={event.organizer.profile.avatar}
                                                    alt={event.organizerSnapshot?.name || "Organizer"}
                                                    className="w-12 h-12 rounded-full object-cover border border-gray-200 dark:border-gray-700 group-hover:opacity-85 transition-opacity"
                                                />
                                            ) : (
                                                <div className="w-12 h-12 rounded-full bg-teal-100 dark:bg-teal-900/50 text-teal-800 dark:text-teal-200 flex items-center justify-center font-bold text-base border border-teal-200 dark:border-teal-700 group-hover:bg-teal-200 dark:group-hover:bg-teal-800 transition-colors">
                                                    {(event.organizerSnapshot?.name || "O").charAt(0).toUpperCase()}
                                                </div>
                                            )}
                                        </Link>
                                    </Tooltip>
                                ) : (
                                    <div className="w-12 h-12 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 flex items-center justify-center font-bold text-base border border-gray-200 dark:border-gray-600">
                                        {(event.organizerSnapshot?.name || "O").charAt(0).toUpperCase()}
                                    </div>
                                )}
                                <div>
                                    {event.organizer ? (
                                        <Tooltip content="View organizer profile" variant="event" placement="top">
                                            <Link
                                                to={buildUserProfileUrl(event.organizer)}
                                                className="font-semibold text-gray-900 dark:text-gray-100 hover:text-teal-600 dark:hover:text-teal-400 transition-colors wrap-break-word block"
                                            >
                                                {event.organizerSnapshot?.name || `${event.organizer.profile?.firstName || ""} ${event.organizer.profile?.lastName || ""}`.trim() || "Organizer"}
                                            </Link>
                                        </Tooltip>
                                    ) : (
                                        <h4 className="font-semibold wrap-break-word text-gray-900 dark:text-gray-100">{event.organizerSnapshot?.name}</h4>
                                    )}
                                </div>
                            </div>
                            <p className="text-gray-600 dark:text-gray-300 mt-2 wrap-break-word">{event.organizerSnapshot?.bio}</p>
                            {event.organizerSnapshot?.website && (
                                <a
                                    href={event.organizerSnapshot.website}
                                    className="text-teal-600 dark:text-teal-400 hover:text-teal-700 dark:hover:text-teal-300 mt-2 inline-block font-medium text-sm"
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    Visit Website
                                </a>
                            )}
                        </div>

                        {/* POLICIES */}
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6 mt-6 shadow-xs">
                            <h3 className="text-xl font-semibold mb-4 text-gray-900 dark:text-gray-100">Event Policies</h3>
                            <ul className="text-gray-600 dark:text-gray-300 space-y-2 list-disc list-inside wrap-break-word">
                                <li>Refund: {event.policies?.refund}</li>
                                <li>Age Limit: {event.policies?.ageLimit}</li>
                                <li>Entry: {event.policies?.entry}</li>
                            </ul>
                        </div>

                        {/* MOBILE BOOKING SECTION */}
                        <div
                            ref={mobileBookingRef}
                            id="mobile-booking-section"
                            className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 sm:p-6 mt-6 lg:hidden shadow-xs"
                        >
                            {renderBookingControls({ isMobile: true })}
                        </div>
                    </div>

                    {/* RIGHT SIDEBAR */}
                    <div className="lg:col-span-1 lg:sticky lg:top-24 space-y-5 self-start z-30">
                        {/* DESKTOP STICKY BOOKING CARD */}
                        <div className="hidden lg:block bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 w-full p-6 shadow-lg text-gray-900 dark:text-gray-100">
                            {renderBookingControls({ isMobile: false })}
                        </div>

                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-4 rounded-xl text-center shadow-xs">
                            <p className="text-sm text-gray-600 dark:text-gray-300">
                                Secure payment • Verified organizer
                            </p>
                        </div>

                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-4 rounded-xl shadow-xs">
                            <h4 className="font-semibold mb-3 text-sm text-gray-900 dark:text-gray-100">
                                {event.eventType === "private" ? "Share Private Event" : "Share Event"}
                            </h4>

                            {user && (event.eventType === "public" || canInvitePrivateGuests) && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setInviteResults(null);
                                        setInviteError("");
                                        setInviteModalOpen(true);
                                    }}
                                    className="w-full bg-purple-600 hover:bg-purple-700 text-white py-2.5 px-4 rounded-lg mb-3 flex items-center justify-center gap-2 text-sm cursor-pointer transition-colors font-medium"
                                >
                                    <MailIcon size={17} />
                                    <span>
                                        {event.eventType === "private"
                                            ? "Invite Guests via Email"
                                            : "Share via Email"}
                                    </span>
                                </button>
                            )}

                            <div className="flex items-center gap-2">
                                {event.eventType !== "private" && (
                                    <div className="flex items-center gap-2 shrink-0">
                                        <Tooltip content="Share on Facebook" placement="top">
                                            <button
                                                type="button"
                                                aria-label="Share on Facebook"
                                                onClick={handleFacebookShare}
                                                className="w-9 h-9 rounded-full border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/60 hover:bg-blue-50 dark:hover:bg-blue-950/40 hover:border-blue-300 dark:hover:border-blue-700 text-gray-700 dark:text-gray-200 hover:text-blue-600 dark:hover:text-blue-400 flex items-center justify-center cursor-pointer transition-colors"
                                            >
                                                <FacebookIcon size={16} />
                                            </button>
                                        </Tooltip>
                                        <Tooltip content="Share on Twitter" placement="top">
                                            <button
                                                type="button"
                                                aria-label="Share on Twitter"
                                                onClick={handleTwitterShare}
                                                className="w-9 h-9 rounded-full border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/60 hover:bg-sky-50 dark:hover:bg-sky-950/40 hover:border-sky-300 dark:hover:border-sky-700 text-gray-700 dark:text-gray-200 hover:text-sky-600 dark:hover:text-sky-400 flex items-center justify-center cursor-pointer transition-colors"
                                            >
                                                <TwitterIcon size={16} />
                                            </button>
                                        </Tooltip>
                                        <Tooltip content="Share Link" placement="top">
                                            <button
                                                type="button"
                                                aria-label="Share Link"
                                                onClick={handleShareLink}
                                                className="w-9 h-9 rounded-full border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:border-emerald-300 dark:hover:border-emerald-700 text-gray-700 dark:text-gray-200 hover:text-emerald-600 dark:hover:text-emerald-400 flex items-center justify-center cursor-pointer transition-colors"
                                            >
                                                <ShareIcon size={16} />
                                            </button>
                                        </Tooltip>
                                    </div>
                                )}

                                <button
                                    type="button"
                                    onClick={handleCopyLink}
                                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-xs font-semibold cursor-pointer transition-colors"
                                >
                                    <LinkIcon size={15} />
                                    <span>Copy Link</span>
                                </button>
                            </div>

                            {canInvitePrivateGuests &&
                                Array.isArray(event.invitations) &&
                                event.invitations.length > 0 && (
                                    <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-700">
                                        <p className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-2">
                                            Invited Guests ({event.invitations.length})
                                        </p>
                                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                                            {event.invitations.map((inv, i) => (
                                                <div
                                                    key={inv._id || inv.email || i}
                                                    className="flex items-center justify-between text-xs gap-2"
                                                >
                                                    <span className="truncate text-gray-600 dark:text-gray-300">
                                                        {inv.email}
                                                    </span>
                                                    <span
                                                        className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                                            inv.status === "accepted"
                                                                ? "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300"
                                                                : "bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300"
                                                        }`}
                                                    >
                                                        {inv.status === "accepted" ? "Notified" : "Invite Sent"}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                        </div>
                    </div>
                </div>
            </section>

            {/* STICKY MOBILE BOTTOM CTA BAR */}
            <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-t border-gray-200 dark:border-gray-800 px-4 py-3 shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
                <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
                    <button
                        type="button"
                        onClick={scrollToMobileBooking}
                        className="min-w-0 text-left cursor-pointer group"
                    >
                        <div className="text-base font-bold text-gray-900 dark:text-gray-100 truncate">
                            {isFreeSelectedTicket ? "Free" : formattedTotalPrice}
                        </div>
                        <div className="text-xs text-gray-500 dark:text-gray-400 truncate group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">
                            {ticket ? `${ticket.name}${qty > 1 ? ` × ${qty}` : ""} • Change` : "Select tickets"}
                        </div>
                    </button>

                    {user ? (
                        isEventOwner ? (
                            <Link
                                to="/events/myEvents"
                                className="shrink-0 px-4 py-2 rounded-lg bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 text-xs font-semibold"
                            >
                                Manage Events
                            </Link>
                        ) : isTicketSoldOut ? (
                            event?.allowWaitList ? (
                                currentWaitlistEntry ? (
                                    <button
                                        type="button"
                                        onClick={scrollToMobileBooking}
                                        className="shrink-0 px-4 py-2.5 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-xs font-semibold cursor-pointer"
                                    >
                                        {currentWaitlistEntry.status === "notified"
                                            ? "Spot Opened"
                                            : `Waitlist #${currentWaitlistEntry.position}`}
                                    </button>
                                ) : canBookTickets ? (
                                    <button
                                        type="button"
                                        disabled={waitlistSubmitting}
                                        onClick={handleJoinWaitlist}
                                        className="shrink-0 bg-amber-600 hover:bg-amber-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-50"
                                    >
                                        {waitlistSubmitting ? "Joining..." : "Join Waitlist"}
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        disabled
                                        className="shrink-0 bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400 px-4 py-2.5 rounded-lg text-xs font-semibold cursor-not-allowed"
                                    >
                                        Sold Out
                                    </button>
                                )
                            ) : (
                                <button
                                    type="button"
                                    disabled
                                    className="shrink-0 bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400 px-5 py-2.5 rounded-lg text-sm font-semibold cursor-not-allowed"
                                >
                                    Sold Out
                                </button>
                            )
                        ) : canBookTickets ? (
                            <button
                                type="button"
                                disabled={!ticket}
                                onClick={handleBookNow}
                                className="shrink-0 bg-linear-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white px-6 py-2.5 rounded-lg text-sm font-semibold shadow-sm cursor-pointer disabled:opacity-50"
                            >
                                Book Now
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={scrollToMobileBooking}
                                className="shrink-0 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 px-4 py-2.5 rounded-lg text-xs font-medium"
                            >
                                Booking Disabled
                            </button>
                        )
                    ) : (
                        <Link
                            to="/auth/signin"
                            className="shrink-0 bg-linear-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold shadow-sm"
                        >
                            Sign in to Book
                        </Link>
                    )}
                </div>
            </div>

            {/* Email Invitation Modal */}
            <Modal
                isOpen={inviteModalOpen}
                onClose={() => setInviteModalOpen(false)}
                title={event.eventType === "private" ? "Invite Guests to Private Event" : "Share Event via Email"}
                maxWidth="max-w-md"
            >
                <Form onSubmit={handleSendInvitations} className="space-y-4">
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                        Registered Frontrow users will receive an in-app notification + email with direct access. Non-registered recipients will receive an email invitation to sign up and join.
                    </p>

                    <Textarea
                        label="Recipient Email Addresses *"
                        rows={3}
                        required
                        value={inviteEmails}
                        onChange={setInviteEmails}
                        placeholder="alice@example.com, bob@company.com"
                        helperText="Separate multiple emails with commas, spaces, or new lines."
                    />

                    <Input
                        label="Personal Note (Optional)"
                        value={inviteMessage}
                        onChange={setInviteMessage}
                        placeholder="Looking forward to seeing you there!"
                    />

                    {inviteError && (
                        <p className="text-xs text-red-600 dark:text-red-400 font-medium">{inviteError}</p>
                    )}

                    {Array.isArray(inviteResults) && inviteResults.length > 0 && (
                        <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 space-y-1.5">
                            <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                                Invitation Summary
                            </p>
                            {inviteResults.map((r) => (
                                <div key={r.email} className="text-xs flex items-center justify-between gap-2">
                                    <span className="font-medium text-gray-700 dark:text-gray-300 truncate">{r.email}</span>
                                    <span className={r.inDatabase ? "text-emerald-600 dark:text-emerald-400" : "text-purple-600 dark:text-purple-400"}>
                                        {r.inDatabase
                                            ? "In-app notification + email queued"
                                            : "Signup invite email queued"}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}

                    <div className="flex justify-end gap-2 pt-2">
                        <Button type="button" variant="outline" onClick={() => setInviteModalOpen(false)}>
                            Close
                        </Button>
                        <Button
                            type="submit"
                            loading={inviteLoading}
                            loadingText="Sending..."
                            disabled={!inviteEmails.trim()}
                        >
                            Send Invitations
                        </Button>
                    </div>
                </Form>
            </Modal>

            {/* Create Next Edition Modal */}
            <Modal
                isOpen={editionModalOpen}
                onClose={() => setEditionModalOpen(false)}
                title={`Create Next Edition of "${event.title}"`}
                maxWidth="max-w-md"
            >
                <Form onSubmit={handleCreateNextEdition} className="space-y-4">
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                        Launch the next recurring version of this event series. Venues, tickets, descriptions, and images are carried over cleanly, with fresh ticket inventory and pending admin approval.
                    </p>

                    <Input
                        label="Edition Label"
                        value={editionLabel}
                        onChange={setEditionLabel}
                        placeholder="e.g. 2nd Edition, Winter Edition"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <DatePicker
                            label="New Edition Date *"
                            required
                            value={editionDate}
                            onChange={setEditionDate}
                            min={new Date().toISOString().split("T")[0]}
                        />
                        <Input
                            label="Start Time"
                            value={editionStartTime}
                            onChange={setEditionStartTime}
                            placeholder="10:00 AM"
                        />
                    </div>

                    {editionError && (
                        <p className="text-xs text-red-600 dark:text-red-400 font-medium">{editionError}</p>
                    )}

                    <div className="flex justify-end gap-2 pt-2">
                        <Button type="button" variant="outline" onClick={() => setEditionModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" loading={editionSubmitting} loadingText="Creating Edition...">
                            Create Edition
                        </Button>
                    </div>
                </Form>
            </Modal>

            {toast && (
                <div className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-100">
                    <div className="bg-gray-900 text-white px-5 py-3 rounded-lg shadow-xl text-sm flex items-center gap-2 whitespace-nowrap">
                        <SuccessIcon className="text-green-400" />
                        {toast}
                    </div>
                </div>
            )}
        </div>
    );
}