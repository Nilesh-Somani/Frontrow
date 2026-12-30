import { useState, useEffect, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
    SearchOutlineIcon,
    LocationIcon,
    BookingsIcon,
    ArrowRightIcon,
    CheckIcon,
    AlertWarningIcon,
} from "../components/Icon";
import { getCategoryIcon, getCustomCategoryIconUrl } from "../utils/categoryIcons";
import {
    filterPublicCategories,
    selectBestCategories,
    getHomeCategoryColumnCount,
} from "../utils/categoryUtils";
import EventGridCard from "../components/events/EventGridCard";
import { fetchFeaturedEvents, fetchUpcomingEvents, fetchPlatformStats } from "../store/events/eventsSlice";
import { fetchCategories } from "../store/category/categorySlice";
import { setAuthUser } from "../store/auth/authSlice";
import { fetchSavedEvents } from "../store/user/userSlice";
import axios from "../api/axios";
import { Form, Input, Select, DatePicker, Tooltip, SkeletonCard } from "../ui";
import { buildEventUrl } from "../utils/routeUtils";
import { usePageTitle } from "../hooks/usePageTitle";

export default function Home() {
    usePageTitle("Home", { fallback: "Frontrow - Online Event Booking" });
    const navigate = useNavigate();
    const dispatch = useDispatch();

    const authUser = useSelector((state) => state.auth?.user);
    const { featuredEvents = [], upcomingEvents = [], platformStats } = useSelector((state) => state.events);
    const {
        categories = [],
        loading: categoriesLoading = false,
        error: categoriesError = null,
    } = useSelector((state) => state.categories || {});

    const [searchKeyword, setSearchKeyword] = useState("");
    const [searchLocation, setSearchLocation] = useState("");
    const [searchDate, setSearchDate] = useState("");
    const [searchCategory, setSearchCategory] = useState("");
    const [upcomingCategory, setUpcomingCategory] = useState("all");
    const [homeCategoryCount, setHomeCategoryCount] = useState(() =>
        typeof window !== "undefined" ? getHomeCategoryColumnCount(window.innerWidth) : 6
    );
    const [newsletterEmail, setNewsletterEmail] = useState(authUser?.email || "");

    // Keep Home page category row strictly single-line based on viewport width
    useEffect(() => {
        const handleResize = () => {
            setHomeCategoryCount(getHomeCategoryColumnCount(window.innerWidth));
        };
        handleResize();
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, []);

    // Globally approved public categories sorted by Best-Criteria ranking
    const publicCategories = useMemo(
        () => selectBestCategories(filterPublicCategories(categories)),
        [categories]
    );
    const bestHomeCategories = useMemo(
        () => publicCategories.slice(0, homeCategoryCount),
        [publicCategories, homeCategoryCount]
    );
    const [newsletterSubscribed, setNewsletterSubscribed] = useState(
        Boolean(authUser?.settings?.notifications?.email?.marketing)
    );
    const [newsletterLoading, setNewsletterLoading] = useState(false);
    const [newsletterError, setNewsletterError] = useState("");
    const [newsletterFeedback, setNewsletterFeedback] = useState("");
    const [featuredLoading, setFeaturedLoading] = useState(true);
    const [upcomingLoadedKey, setUpcomingLoadedKey] = useState(null);
    const upcomingLoading = upcomingLoadedKey !== upcomingCategory;

    const currentAuthEmail = authUser?.email || "";
    const currentMarketingOptIn = Boolean(authUser?.settings?.notifications?.email?.marketing);
    const [prevNewsletterSync, setPrevNewsletterSync] = useState({
        email: currentAuthEmail,
        marketing: currentMarketingOptIn,
    });
    if (
        prevNewsletterSync.email !== currentAuthEmail ||
        prevNewsletterSync.marketing !== currentMarketingOptIn
    ) {
        setPrevNewsletterSync({
            email: currentAuthEmail,
            marketing: currentMarketingOptIn,
        });
        if (currentAuthEmail) {
            if (!newsletterEmail) setNewsletterEmail(currentAuthEmail);
            if (currentMarketingOptIn) setNewsletterSubscribed(true);
        } else {
            setNewsletterSubscribed(false);
        }
    }

    // Check live newsletter subscription status for signed-in users
    useEffect(() => {
        if (!authUser?.email) return;
        let isMounted = true;
        axios
            .get("/notifications/newsletter/status")
            .then((res) => {
                if (!isMounted) return;
                const isSub = Boolean(res.data?.data?.isSubscribed);
                setNewsletterSubscribed(isSub);
            })
            .catch(() => {
                // Fallback to local authUser setting
            });
        return () => {
            isMounted = false;
        };
    }, [authUser?.email]);

    useEffect(() => {
        let isMounted = true;
        dispatch(fetchFeaturedEvents()).finally(() => {
            if (isMounted) setFeaturedLoading(false);
        });
        dispatch(fetchCategories());
        dispatch(fetchPlatformStats());
        return () => {
            isMounted = false;
        };
    }, [dispatch]);

    useEffect(() => {
        if (authUser?._id && !authUser?.isScannerAccount) {
            dispatch(fetchSavedEvents());
        }
    }, [dispatch, authUser?._id, authUser?.isScannerAccount]);

    useEffect(() => {
        let isMounted = true;
        dispatch(
            fetchUpcomingEvents({
                category: upcomingCategory !== "all" ? upcomingCategory : undefined,
                limit: 6,
            })
        ).finally(() => {
            if (isMounted) setUpcomingLoadedKey(upcomingCategory);
        });
        return () => {
            isMounted = false;
        };
    }, [dispatch, upcomingCategory]);

    const handleSearchSubmit = (e) => {
        if (e && e.preventDefault) e.preventDefault();
        const trimmedKeyword = searchKeyword.trim();
        const trimmedLocation = searchLocation.trim();
        const hasCategory = searchCategory && searchCategory !== "all";
        const hasDate = Boolean(searchDate);

        const targetUrl = buildEventUrl({
            search: trimmedKeyword || undefined,
            category: hasCategory ? searchCategory : undefined,
            location: trimmedLocation || undefined,
            dateFrom: hasDate ? searchDate : undefined,
        });

        navigate(targetUrl);
    };

    const handleCategoryClick = (categorySlug) => {
        navigate(buildEventUrl({ category: categorySlug }));
    };

    const categoryOptions = [
        { label: "All Categories", value: "" },
        ...publicCategories.map((c) => ({ label: c.name, value: c.slug || c.name })),
    ];

    const handleNewsletterSubmit = async (e) => {
        e?.preventDefault();
        const targetEmail = (newsletterEmail || authUser?.email || "").trim().toLowerCase();
        if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
            setNewsletterError("Please enter a valid email address to subscribe.");
            return;
        }
        setNewsletterError("");
        setNewsletterFeedback("");
        setNewsletterLoading(true);
        try {
            await axios.post("/notifications/newsletter/subscribe", {
                email: targetEmail,
                source: "home_page",
            });
            setNewsletterSubscribed(true);
            setNewsletterFeedback(
                `You are now subscribed to Frontrow updates at ${targetEmail}!`
            );
            if (!authUser) {
                setNewsletterEmail("");
                setTimeout(() => setNewsletterSubscribed(false), 6000);
            } else if (authUser.email?.toLowerCase() === targetEmail) {
                dispatch(
                    setAuthUser({
                        ...authUser,
                        settings: {
                            ...(authUser.settings || {}),
                            notifications: {
                                ...(authUser.settings?.notifications || {}),
                                email: {
                                    ...(authUser.settings?.notifications?.email || {}),
                                    marketing: true,
                                },
                            },
                        },
                    })
                );
            }
        } catch (err) {
            setNewsletterError(
                err.response?.data?.message ||
                    "Failed to save your subscription. Please try again."
            );
        } finally {
            setNewsletterLoading(false);
        }
    };

    const handleNewsletterUnsubscribe = async () => {
        const targetEmail = (authUser?.email || newsletterEmail || "").trim().toLowerCase();
        if (!targetEmail) return;
        setNewsletterError("");
        setNewsletterLoading(true);
        try {
            await axios.post("/notifications/newsletter/unsubscribe", {
                email: targetEmail,
            });
            setNewsletterSubscribed(false);
            setNewsletterFeedback("You have unsubscribed from promotional email updates.");
            if (authUser && authUser.email?.toLowerCase() === targetEmail) {
                dispatch(
                    setAuthUser({
                        ...authUser,
                        settings: {
                            ...(authUser.settings || {}),
                            notifications: {
                                ...(authUser.settings?.notifications || {}),
                                email: {
                                    ...(authUser.settings?.notifications?.email || {}),
                                    marketing: false,
                                },
                            },
                        },
                    })
                );
            }
        } catch (err) {
            setNewsletterError(
                err.response?.data?.message || "Failed to update subscription status."
            );
        } finally {
            setNewsletterLoading(false);
        }
    };

    return (
        <div className="flex-1 bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100 transition-colors">
            {/* HERO */}
            <section className="relative pb-16 overflow-hidden">
                <div className="absolute inset-0">
                    <img
                        alt="Hero Background"
                        className="w-full h-full object-cover object-top"
                        src="/hero-bg.jpg"
                    />
                    <div className="absolute inset-0 bg-linear-to-b from-gray-950/80 via-gray-950/65 to-gray-950/85"></div>
                </div>

                {/* Text */}
                <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
                    <div className="text-center text-white mb-12">
                        <h1 className="text-5xl md:text-6xl font-bold mb-6 tracking-tight drop-shadow-sm">
                            Discover Amazing
                            <span className="block text-purple-200 mt-2 drop-shadow-[0_2px_12px_rgba(0,0,0,0.75)]">
                                Events Near You
                            </span>
                        </h1>
                        <p className="text-lg md:text-xl text-gray-100 max-w-2xl mx-auto drop-shadow-xs">
                            Join thousands of attendees exploring live music, tech conferences, workshops, and sports tournaments.
                        </p>
                    </div>

                    {/* Search Bar */}
                    <Form
                        onSubmit={handleSearchSubmit}
                        className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 -mt-4 relative z-10 max-w-5xl mx-auto border border-gray-100 dark:border-gray-700"
                    >
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
                            <div>
                                <Tooltip
                                    content="Search events by title, description, keywords, or tags"
                                    placement="top"
                                    wrapperClassName="w-full block"
                                >
                                    <Input
                                        label="Search Event"
                                        placeholder="Keywords, artist, title..."
                                        value={searchKeyword}
                                        onChange={setSearchKeyword}
                                        icon={SearchOutlineIcon}
                                    />
                                </Tooltip>
                            </div>
                            <div>
                                <Tooltip
                                    content="Filter events by specific category or interest"
                                    placement="top"
                                    wrapperClassName="w-full block"
                                >
                                    <Select
                                        label="Category"
                                        placeholder="All Categories"
                                        value={searchCategory}
                                        onChange={setSearchCategory}
                                        options={categoryOptions}
                                        icon={BookingsIcon}
                                        variant="hero"
                                    />
                                </Tooltip>
                            </div>
                            <div>
                                <Tooltip
                                    content="Filter events by city, state, or venue name"
                                    placement="top"
                                    wrapperClassName="w-full block"
                                >
                                    <Input
                                        label="Location"
                                        placeholder="City, state, venue..."
                                        value={searchLocation}
                                        onChange={setSearchLocation}
                                        icon={LocationIcon}
                                    />
                                </Tooltip>
                            </div>
                            <div>
                                <Tooltip
                                    content="Filter events occurring on or after this date"
                                    placement="top"
                                    wrapperClassName="w-full block"
                                >
                                    <DatePicker
                                        label="Event Date"
                                        placeholder="Select date"
                                        value={searchDate}
                                        onChange={setSearchDate}
                                        variant="hero"
                                        showPresets={true}
                                    />
                                </Tooltip>
                            </div>
                        </div>

                        <div className="mt-4 flex justify-end">
                            <button
                                type="submit"
                                className="flex items-center justify-center gap-2 font-medium rounded-lg transition-all cursor-pointer bg-linear-to-r from-purple-600 to-pink-600 text-white hover:from-purple-700 hover:to-pink-700 shadow-md hover:shadow-lg px-8 py-2.5 text-sm w-full md:w-auto"
                            >
                                <SearchOutlineIcon size={18} /> Search Events
                            </button>
                        </div>
                    </Form>
                </div>
            </section>

            {/* ================= CATEGORIES ================= */}
            <section className="py-16 bg-white dark:bg-gray-850 border-b border-gray-100 dark:border-gray-800">
                <div className="max-w-7xl mx-auto px-6">
                    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
                        <div className="text-center sm:text-left">
                            <h2 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
                                Browse by Category
                            </h2>
                            <p className="text-gray-500 dark:text-gray-400 mt-2">
                                Explore top performing categories across popular interests
                            </p>
                        </div>

                        {publicCategories.length > bestHomeCategories.length && (
                            <Link
                                to="/categories"
                                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-purple-600 dark:border-purple-400 text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 font-medium text-xs sm:text-sm transition self-center sm:self-auto shrink-0"
                            >
                                All {publicCategories.length} Categories <ArrowRightIcon size={15} />
                            </Link>
                        )}
                    </div>

                    {/* Loading State */}
                    {categoriesLoading && (
                        <div className="text-center py-10">
                            <p className="text-gray-500 dark:text-gray-400 text-sm">Loading categories...</p>
                        </div>
                    )}

                    {/* Error State */}
                    {!categoriesLoading && categoriesError && (
                        <div className="text-center py-10">
                            <p className="text-red-500 dark:text-red-400 text-sm">{categoriesError}</p>
                        </div>
                    )}

                    {/* Empty State */}
                    {!categoriesLoading && !categoriesError && bestHomeCategories.length === 0 && (
                        <div className="text-center py-10">
                            <p className="text-gray-500 dark:text-gray-400 text-sm">No categories available.</p>
                        </div>
                    )}

                    {/* Top Best-Ranked Categories (Strictly Single-Row Based on Screen Size) */}
                    {!categoriesLoading && !categoriesError && bestHomeCategories.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-6 mt-10">
                            {bestHomeCategories.map((category) => {
                                const customIconUrl = getCustomCategoryIconUrl(category);
                                const IconComponent = getCategoryIcon(category);
                                const categorySlug = category.slug || category.name;
                                return (
                                    <button
                                        key={category._id || categorySlug}
                                        type="button"
                                        onClick={() => handleCategoryClick(categorySlug)}
                                        className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-2xl p-6 text-center shadow-xs hover:shadow-md hover:border-purple-200 dark:hover:border-purple-600/50 transition-all cursor-pointer group flex flex-col items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
                                    >
                                        <div className="w-12 h-12 mx-auto bg-purple-100 dark:bg-purple-900/50 group-hover:bg-purple-600 dark:group-hover:bg-purple-600 rounded-full mb-3 flex items-center justify-center transition-colors overflow-hidden">
                                            {customIconUrl ? (
                                                <img
                                                    src={customIconUrl}
                                                    alt={category.name}
                                                    className="w-8 h-8 object-contain rounded-full"
                                                />
                                            ) : (
                                                <IconComponent className="text-purple-600 dark:text-purple-300 group-hover:text-white dark:group-hover:text-white transition-colors" size={22} />
                                            )}
                                        </div>
                                        <h4 className="font-semibold text-gray-900 dark:text-gray-100 text-sm group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors line-clamp-1">
                                            {category.name}
                                        </h4>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                            {category.eventCount > 0 ? `${category.eventCount} Events` : "Explore"}
                                        </p>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            </section>

            {/* ================= FEATURED EVENTS ================= */}
            <section id="featured" data-section="featured" className="py-16 bg-gray-50 dark:bg-gray-900">
                <div className="max-w-7xl mx-auto px-6">
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-10 gap-4">
                        <div>
                            <h2 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
                                Featured Events
                            </h2>
                            <p className="text-gray-500 dark:text-gray-400 mt-1">
                                Don't miss these trending experiences
                            </p>
                        </div>

                        <Link
                            to="/events/section/all"
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-purple-600 dark:border-purple-400 text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 font-medium text-sm transition self-start sm:self-auto"
                        >
                            View All Events <ArrowRightIcon size={16} />
                        </Link>
                    </div>

                    {/* Unified Event Cards */}
                    {featuredLoading && featuredEvents.length === 0 ? (
                        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                            {[0, 1, 2].map((i) => (
                                <SkeletonCard key={i} />
                            ))}
                        </div>
                    ) : featuredEvents.length > 0 ? (
                        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                            {featuredEvents.slice(0, 3).map((event) => (
                                <EventGridCard key={event._id} event={event} />
                            ))}
                        </div>
                    ) : (
                        <div className="text-center py-12 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700">
                            <p className="text-gray-500 dark:text-gray-400 text-sm">No featured events available right now.</p>
                        </div>
                    )}
                </div>
            </section>

            {/* ================= UPCOMING EVENTS ================= */}
            <section id="upcoming" data-section="upcoming" className="py-16 bg-white dark:bg-gray-850 border-t border-gray-100 dark:border-gray-800">
                <div className="max-w-7xl mx-auto px-6">
                    <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-8 gap-4">
                        <div>
                            <h2 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
                                Upcoming Events
                            </h2>
                            <p className="text-gray-500 dark:text-gray-400 mt-1">
                                Discover what's happening next across your favorite interests
                            </p>
                        </div>

                        <Link
                            to="/events"
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-purple-600 dark:border-purple-400 text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 font-medium text-sm transition self-start sm:self-auto"
                        >
                            View All Upcoming Events <ArrowRightIcon size={16} />
                        </Link>
                    </div>

                    {/* Category Tabs for Discovery */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-7 border-b border-gray-100 dark:border-gray-800 no-scrollbar">
                        <button
                            type="button"
                            onClick={() => setUpcomingCategory("all")}
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer shrink-0 ${
                                upcomingCategory === "all"
                                    ? "bg-purple-600 text-white shadow-xs"
                                    : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white"
                            }`}
                        >
                            All Upcoming
                        </button>
                        {publicCategories.map((c) => {
                            const val = c.slug || c.name;
                            const isActive = upcomingCategory === val;
                            return (
                                <button
                                    key={c._id || val}
                                    type="button"
                                    onClick={() => setUpcomingCategory(val)}
                                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer shrink-0 ${
                                        isActive
                                            ? "bg-purple-600 text-white shadow-xs font-semibold"
                                            : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white"
                                    }`}
                                >
                                    {c.name}
                                </button>
                            );
                        })}
                    </div>

                    {/* Upcoming Grid */}
                    {upcomingLoading ? (
                        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                            {[0, 1, 2].map((i) => (
                                <SkeletonCard key={i} />
                            ))}
                        </div>
                    ) : upcomingEvents.length > 0 ? (
                        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                            {upcomingEvents.map((event) => (
                                <EventGridCard key={event._id} event={event} />
                            ))}
                        </div>
                    ) : (
                        <div className="text-center py-12 bg-gray-50 dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700">
                            <p className="text-gray-500 dark:text-gray-400 text-sm">No upcoming events found in this category.</p>
                            <Link
                                to="/events/section/all"
                                className="inline-block mt-3 text-xs font-semibold text-purple-600 dark:text-purple-400 hover:text-purple-700"
                            >
                                Browse all events →
                            </Link>
                        </div>
                    )}
                </div>
            </section>

            {/* STAY UPDATED */}
            <section className="bg-linear-to-r from-purple-700 via-purple-600 to-pink-600 py-16 text-center text-white">
                <div className="max-w-3xl mx-auto px-6">
                    <div className="bg-gray-950/25 backdrop-blur-xs border border-white/20 rounded-2xl p-6 sm:p-8 shadow-xl">
                        <h2 className="text-3xl font-bold text-white">Stay Updated</h2>
                        <p className="mt-2 text-white/90 text-sm sm:text-base">
                            Get the latest event announcements and exclusive tickets delivered to your inbox
                        </p>

                        {authUser && newsletterSubscribed ? (
                            <div className="mt-6 max-w-lg mx-auto bg-white/15 dark:bg-gray-900/60 backdrop-blur-xs border border-white/25 dark:border-purple-800/60 rounded-xl p-5 space-y-3 shadow-md">
                                <p className="text-sm font-semibold text-emerald-100 flex items-center justify-center gap-2">
                                    <CheckIcon size={16} className="shrink-0" />
                                    <span>
                                        Subscribed to Frontrow updates as{" "}
                                        <strong className="text-white underline decoration-white/40">
                                            {authUser.email}
                                        </strong>
                                    </span>
                                </p>
                                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                                    <Link
                                        to="/settings/section/notifications"
                                        className="px-4 py-1.5 rounded-lg bg-white text-purple-700 hover:bg-purple-50 text-xs font-semibold transition shadow-xs"
                                    >
                                        Manage Notification Preferences →
                                    </Link>
                                    <button
                                        type="button"
                                        disabled={newsletterLoading}
                                        onClick={handleNewsletterUnsubscribe}
                                        className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-medium transition cursor-pointer disabled:opacity-50 border border-white/20"
                                    >
                                        {newsletterLoading ? "Updating..." : "Unsubscribe"}
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <>
                                {authUser?.email && (
                                    <p className="mt-3 text-xs text-white/90">
                                        Signed in as <strong className="text-white">{authUser.email}</strong> — subscribe with one click or enter an alternate email below:
                                    </p>
                                )}
                                <Form onSubmit={handleNewsletterSubmit} className="mt-5 flex flex-col sm:flex-row justify-center gap-3 max-w-md mx-auto">
                                    <Tooltip
                                        content="Enter your email address to receive event announcements and updates"
                                        placement="top"
                                        wrapperClassName="flex-1 block"
                                    >
                                        <Input
                                            type="email"
                                            required
                                            aria-label="Email address for newsletter"
                                            value={newsletterEmail}
                                            onChange={(val) => {
                                                setNewsletterEmail(val);
                                                if (newsletterError) setNewsletterError("");
                                            }}
                                            inputClassName="bg-white/95 dark:bg-gray-900 border-white/30"
                                            placeholder="Enter your email"
                                        />
                                    </Tooltip>
                                    <button
                                        type="submit"
                                        disabled={newsletterLoading}
                                        className="px-6 py-2.5 rounded-lg bg-white text-purple-700 hover:bg-purple-50 dark:bg-purple-950 dark:text-white dark:hover:bg-purple-900 dark:border dark:border-purple-700/60 font-semibold text-sm shadow-sm transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
                                    >
                                        {newsletterLoading
                                            ? "Saving..."
                                            : authUser?.email &&
                                              newsletterEmail.trim().toLowerCase() ===
                                                  authUser.email.toLowerCase()
                                            ? "1-Click Subscribe"
                                            : "Subscribe"}
                                    </button>
                                </Form>
                            </>
                        )}

                        {newsletterError && (
                            <p role="alert" className="text-xs text-amber-100 mt-3 font-medium inline-flex items-center justify-center gap-1.5">
                                <AlertWarningIcon size={14} className="shrink-0" />
                                <span>{newsletterError}</span>
                            </p>
                        )}
                        {(newsletterSubscribed || newsletterFeedback) && !newsletterError && (
                            <p className="text-xs text-emerald-100 mt-3 font-medium inline-flex items-center justify-center gap-1.5">
                                <CheckIcon size={14} className="shrink-0" />
                                <span>{newsletterFeedback || "You have successfully subscribed to event updates!"}</span>
                            </p>
                        )}
                    </div>
                </div>
            </section>

            {/* ================= STATS ================= */}
            <section className="py-16 bg-white dark:bg-gray-850 border-t border-gray-100 dark:border-gray-800">
                <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8 text-center px-6">
                    {[
                        [platformStats?.eventsHosted, "Events Hosted"],
                        [platformStats?.happyAttendees, "Happy Attendees"],
                        [platformStats?.eventOrganizers, "Event Organizers"],
                        [platformStats?.citiesCovered, "Cities Covered"],
                    ].map(([rawVal, label]) => {
                        const displayVal =
                            rawVal === null || rawVal === undefined
                                ? "—"
                                : Number(rawVal) >= 1000
                                ? `${(Number(rawVal) / 1000).toFixed(1).replace(/\.0$/, "")}K+`
                                : String(rawVal);

                        return (
                            <div key={label}>
                                <h3 className="text-3xl font-bold text-purple-600 dark:text-purple-400">
                                    {displayVal}
                                </h3>
                                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{label}</p>
                            </div>
                        );
                    })}
                </div>
            </section>
        </div>
    );
}